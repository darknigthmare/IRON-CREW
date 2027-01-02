// Imprévus des longues liaisons. Chaque repère est un lieu de la carte, partagé
// par l'aller et le retour. Aucun tirage aléatoire ni nouvelle commande réseau.
import { mileage } from './missions.js'

// Une décision au moins tous les 1 700 m de chaussée, mesurée entre haltes.
const SPACING = 1300
const MIN_LEG = 1200
const CLEARANCE = 250
export const NOTICE = 140
export const RUT_HALF = 45
// 25 km/h affichés. L'ordre « Ralentir » fixe l'allure à 6 m/s.
export const RUT_SPEED = 25.5 / 3.6
export const CACHE_RADIUS = 25
export const CACHE_SECONDS = 6
const CACHE_ROUNDS = 2
const STOCK = 19
const KNOCK_METRES = 300

const OPERATIONS = ['traversee', 'endurance']
const OUTCOMES = {
  rut: ['clean', 'worn', 'avoided'],
  cache: ['taken', 'passed'],
  knock: ['repaired', 'eased', 'worn'],
}
const outcomes = Object.values(OUTCOMES).flat()
export const MANAGED = ['clean', 'avoided', 'taken', 'repaired', 'eased']

export const laneX = (terrain, z, alternate) => (alternate ? terrain.alternateX : terrain.roadX)(z)

// Point du décor, `along` mètres avant le repère (côté sud) et `side` mètres à
// l'est de l'axe. Le décalage suit la normale à la chaussée, même en lacet.
export function roadside(terrain, site, alternate, along = 0, side = 0) {
  const z = site.z + along / terrain.roadScale(site.z, alternate)
  const dx = (laneX(terrain, z + 1, alternate) - laneX(terrain, z - 1, alternate)) / 2
  const yaw = Math.atan(dx)
  const x = laneX(terrain, z, alternate) + side * Math.cos(yaw)
  const zz = z - side * Math.sin(yaw)
  return { x, y: terrain.height(x, zz), z: zz, yaw }
}

export const roadState = (mode, operation) =>
  mode === 'mission' && OPERATIONS.includes(operation) ? { seen: {}, active: null, rounds: 0 } : undefined

const cache = new WeakMap()
export function roadSites(terrain) {
  if (!cache.has(terrain)) cache.set(terrain, plan(terrain))
  return cache.get(terrain)
}

function plan(terrain) {
  const { route, branches, blocked } = terrain
  const fork = branches[3]
  const damaged = (fork.start + fork.end) / 2
  const at = (z) => mileage(terrain, z, false)
  // Dégager la halte, la chaussée effondrée, les panneaux de fourche et le bâti.
  const open = (z) =>
    route.every((p) => Math.abs(p.z - z) >= CLEARANCE) &&
    Math.abs(z - damaged) >= CLEARANCE &&
    branches.every((b) => Math.min(Math.abs(b.start - z), Math.abs(b.end - z)) >= 90) &&
    [false, true].every((alternate) => {
      for (let d = -RUT_HALF; d <= RUT_HALF; d += 15)
        if (blocked(laneX(terrain, z + d, alternate), z + d, 3)) return false
      return true
    })
  const sites = []
  // La réserve passe en premier pour ne pas précéder l'atelier de la Scierie.
  const kinds = ['cache', 'rut', 'knock']
  for (let i = 0; i < route.length - 1; i++) {
    const from = route[i].z,
      to = route[i + 1].z
    const start = at(from),
      length = at(to) - start
    if (length < MIN_LEG) continue
    const count = Math.max(1, Math.round(length / SPACING) - 1)
    for (let n = 1; n <= count; n++) {
      const goal = start + (length * n) / (count + 1)
      let z = from
      while (z > to && at(z) < goal) z--
      let found
      for (let d = 0; d < 400 && found === undefined; d += 5)
        found = [z - d, z + d].find((zz) => zz < from && zz > to && open(zz))
      if (found !== undefined) sites.push({ id: sites.length, z: found, kind: kinds[sites.length % 3] })
    }
  }
  return sites
}

// Un organe différent au retour. La réserve déjà vidée ne se remplit pas.
const systemOf = (key) => (key.endsWith('n') ? 'tracks' : 'engine')
const stock = (s) => s.ammo + Number(!!s.round) + Number(!!s.carried)
export const emptied = (s, site) => ['n', 's'].some((d) => s.road.seen[site.id + d] === 'taken')

// Un imprévu use sans immobiliser. Il n'améliore jamais un organe déjà bas.
function damage(s, system, amount) {
  const now = s.systems[system]
  s.systems[system] = Math.min(now, Math.max(0.4, now - amount))
}

function short(s) {
  const supply = s.route.findIndex((p, i) => i >= s.stage && p.task === 'supply')
  const need = s.targets.filter(
    (t) => !t.down && t.stage >= s.stage && (supply < 0 || t.stage < supply),
  ).length
  return stock(s) < need
}

// Distance signée le long de la voie suivie, positive avant le repère.
function ahead(s, terrain, site, north) {
  return (s.z - site.z) * terrain.roadScale(site.z, !!s.branchActive) * (north ? 1 : -1)
}

// Parler au poste qui peut agir. Deux humains lisent le panneau et se parlent.
function call(s, inputs, say, toChief, toDriver) {
  if (!inputs.commander) say(s, 'commander', toDriver)
  else if (!inputs.driver) say(s, 'driver', toChief)
}

function open(s, site, key, inputs, say) {
  const { kind } = site
  s.road.active = { key, site: site.id, kind }
  const a = s.road.active
  if (kind === 'rut') {
    a.peak = 0
    a.crossed = false
    call(
      s,
      inputs,
      say,
      'Ornières annoncées à 140 m. Je garde l’allure ou je ralentis ?',
      'Ornières à 140 m. Passez sous 25 km/h.',
    )
  } else if (kind === 'cache') {
    a.time = 0
    call(
      s,
      inputs,
      say,
      'Réserve au bord de la route. Six secondes d’arrêt pour deux obus. On s’arrête ?',
      short(s)
        ? 'Réserve à 140 m. Il nous faut ces obus, arrêtez-vous à sa hauteur.'
        : 'Réserve à 140 m. Notre stock suffit, à vous de voir.',
    )
  } else {
    const system = systemOf(key)
    a.system = system
    a.from = s.distance
    a.excess = 0
    damage(s, system, Math.max(0.06, s.systems[system] - 0.94))
    const noise = system === 'tracks' ? 'Ça claque dans la chenille gauche.' : 'Le moteur chauffe.'
    call(
      s,
      inputs,
      say,
      noise + ' Arrêt pour contrôle, ou allure réduite sur 300 m ?',
      noise + ' Ménagez l’allure sur 300 m, ou arrêt pour contrôle.',
    )
  }
}

function close(s, outcome, role, text, say) {
  const { key } = s.road.active
  s.road.seen = { ...s.road.seen, [key]: outcome }
  s.road.active = null
  if (text) say(s, role, text)
}

function rut(s, a, distance, terrain, say) {
  if (Math.abs(distance) <= RUT_HALF) {
    a.crossed ||=
      Math.abs(s.x - laneX(terrain, s.z, s.branchActive)) < 9 * terrain.roadScale(s.z, s.branchActive)
    if (a.crossed) a.peak = Math.max(a.peak, Math.abs(s.speed))
  }
  if (distance > -RUT_HALF) return
  if (!a.crossed) return close(s, 'avoided', 'driver', 'Ornières contournées par le bas-côté.', say)
  if (a.peak <= RUT_SPEED) return close(s, 'clean', 'driver', 'Ornières franchies sans casse.', say)
  damage(s, 'tracks', 0.12)
  close(s, 'worn', 'driver', 'Ça a tapé dans les ornières. Les chenilles ont souffert.', say)
}

function depot(s, a, distance, dt, say) {
  const parked = Math.abs(distance) < CACHE_RADIUS && Math.abs(s.speed) < 0.5
  a.time = parked && !s.incident ? a.time + dt : 0
  if (a.time >= CACHE_SECONDS) {
    const rounds = Math.min(CACHE_ROUNDS, STOCK - stock(s))
    s.ammo += rounds
    s.road.rounds += rounds
    const text = rounds
      ? 'Obus embarqués • ' + rounds + '. Réserve vidée.'
      : 'Soute déjà pleine. On laisse la caisse.'
    return close(s, rounds ? 'taken' : 'passed', s.vehicle === 'belierA' ? 'gunner' : 'loader', text, say)
  }
  if (distance < -CACHE_RADIUS) close(s, 'passed', null, '', say)
}

function knock(s, a, dt, say) {
  if (s.systems[a.system] > 0.99)
    return close(s, 'repaired', 'driver', 'Plus aucun bruit. On peut reprendre l’allure.', say)
  const metres = Math.abs(s.speed) * dt
  if (Math.abs(s.speed) > RUT_SPEED) {
    a.excess += metres
    damage(s, a.system, metres * 0.0004)
  }
  if (s.distance - a.from < KNOCK_METRES) return
  if (a.excess < KNOCK_METRES / 3)
    return close(s, 'eased', 'driver', 'Le bruit s’est calmé. Pensez à réviser à l’arrêt avec R.', say)
  close(
    s,
    'worn',
    'driver',
    'Le bruit empire. ' + (a.system === 'tracks' ? 'Chenilles' : 'Moteur') + ' à réviser.',
    say,
  )
}

export function updateRoad(s, inputs, terrain, dt, say) {
  if (!s.road || s.phase !== 'playing') return
  const sites = roadSites(terrain)
  const a = s.road.active
  if (!a) {
    if (s.arrived || s.incident) return
    const north = s.goal.z < s.z
    for (const site of sites) {
      const key = site.id + (north ? 'n' : 's')
      if (s.road.seen[key] || (site.kind === 'cache' && emptied(s, site))) continue
      const distance = ahead(s, terrain, site, north)
      // La halte en cours doit se trouver au-delà du repère.
      if (distance > NOTICE || distance < -CACHE_RADIUS || (s.goal.z - site.z) * (north ? 1 : -1) > 0)
        continue
      return open(s, site, key, inputs, say)
    }
    return
  }
  const distance = ahead(s, terrain, sites[a.site], a.key.endsWith('n'))
  if (a.kind === 'knock') return knock(s, a, dt, say)
  // Demi-tour avant le repère. Il sera annoncé de nouveau au prochain passage.
  if (distance > NOTICE + 60) {
    s.road.active = null
    return
  }
  if (a.kind === 'rut') rut(s, a, distance, terrain, say)
  else depot(s, a, distance, dt, say)
}

// Initiatives du pilote IA en l'absence de chef humain. Un chef présent
// garde la décision et la transmet avec ses ordres habituels.
export function roadOrders(s, terrain) {
  const a = s.road?.active
  if (!a || s.commanderPresent) return {}
  if (a.kind === 'knock') return { slow: true }
  const distance = ahead(s, terrain, roadSites(terrain)[a.site], a.key.endsWith('n'))
  if (a.kind === 'rut') return { slow: distance < NOTICE - 20 }
  const wanted = a.time > 0 || (stock(s) < STOCK && short(s))
  return { slow: wanted, halt: wanted && distance < 12 }
}

export function roadHint(s, role) {
  const a = s.road?.active
  if (!a || s.arrived) return
  const aiDriver = !!s.crewAI?.driver
  if (role !== 'driver' && !(role === 'commander' && aiDriver)) return
  const chief = role === 'commander'
  if (a.kind === 'rut')
    return chief ? 'Ornières. Faites ralentir le conducteur avec L.' : 'Ornières. Passez sous 25 km/h.'
  if (a.kind === 'cache')
    return chief
      ? 'Réserve. O devant la caisse, six secondes d’arrêt pour deux obus.'
      : 'Réserve. Six secondes d’arrêt devant la caisse pour deux obus.'
  return chief
    ? 'Bruit mécanique. L pour ménager l’allure, ou O puis R pour réparer.'
    : 'Bruit mécanique. Restez sous 25 km/h sur 300 m, ou arrêtez-vous et réparez avec R.'
}

export function roadTally(s) {
  const results = Object.values(s.road?.seen ?? {})
  return { total: results.length, managed: results.filter((r) => MANAGED.includes(r)).length }
}

export function validRoad(road, terrain) {
  if (!road || typeof road !== 'object' || !road.seen || typeof road.seen !== 'object') return false
  if (!Number.isInteger(road.rounds) || road.rounds < 0) return false
  const sites = roadSites(terrain)
  const site = (key) => (/^\d+[ns]$/.test(key) ? sites[parseInt(key, 10)] : undefined)
  for (const [key, outcome] of Object.entries(road.seen))
    if (!outcomes.includes(outcome) || !OUTCOMES[site(key)?.kind]?.includes(outcome)) return false
  const a = road.active
  if (a === null) return true
  if (typeof a !== 'object' || typeof a.key !== 'string' || !site(a.key)) return false
  if (a.site !== site(a.key).id || a.kind !== site(a.key).kind) return false
  const number = (...keys) => keys.every((k) => Number.isFinite(a[k]) && a[k] >= 0)
  if (a.kind === 'rut') return number('peak') && typeof a.crossed === 'boolean'
  if (a.kind === 'cache') return number('time')
  return number('from', 'excess') && a.system === systemOf(a.key)
}
