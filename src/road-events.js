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
// Arbre en travers. Un gros explosif le dégage d'un coup, un perforant en deux.
const TREE_GAP = 1150
const TREE_HALT = 72
const TREE_NEAR = 30
const TREE_FAR = 125
const TREE_REACH = 3.5
const TREE_PATIENCE = 45
// Troupeau au retour. À l'arrêt ou au pas, il finit de traverser tranquillement.
const HERD_GAP = 1150
const HERD_MAX = 2
const HERD_APART = 2000
export const HERD_SECONDS = 9
export const HERD_MEADOW = 17
const HERD_HALT = 45
const HERD_PANIC = 32
const HERD_WALK = 3

const OPERATIONS = ['traversee', 'endurance']
const OUTCOMES = {
  rut: ['clean', 'worn', 'avoided'],
  cache: ['taken', 'passed'],
  knock: ['repaired', 'eased', 'worn'],
  tree: ['cleared', 'pushed', 'avoided', 'worn'],
  herd: ['waited', 'avoided', 'scattered'],
}
const outcomes = Object.values(OUTCOMES).flat()
export const MANAGED = ['clean', 'avoided', 'taken', 'repaired', 'eased', 'cleared', 'pushed', 'waited']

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
  const marked = [...sites, ...fallenTrees(terrain, sites, at, open)]
  return [...marked, ...herds(terrain, marked, at, open)]
}

// Le troupeau occupe au retour les intervalles où l'arbre est déjà ouvert.
// Il broute à l'ouest pendant l'aller, l'équipage a donc pu le remarquer.
function herds(terrain, marked, at, open) {
  const lasting = marked.filter((p) => p.kind !== 'tree')
  const marks = [...terrain.route.slice(3), ...lasting].sort((a, b) => b.z - a.z)
  const found = marks
    .slice(1)
    .map((to, i) => ({ from: marks[i].z, to: to.z, length: at(to.z) - at(marks[i].z) }))
    .filter((gap) => gap.length >= HERD_GAP)
    .sort((a, b) => b.length - a.length)
    .flatMap(({ from, to, length }) => {
      const middle = (from + to) / 2
      for (let d = 0; d < length / 3; d += 5) {
        const z = [middle + d, middle - d].find(
          (zz) =>
            open(zz) && marked.every((p) => Math.abs(at(p.z) - at(zz)) > NOTICE + 120) && meadow(terrain, zz),
        )
        if (z !== undefined) return [z]
      }
      return []
    })
    .reduce((kept, z) => (kept.every((k) => Math.abs(at(k) - at(z)) > HERD_APART) ? [...kept, z] : kept), [])
    .slice(0, HERD_MAX)
  return found.sort((a, b) => b - a).map((z, i) => ({ id: marked.length + i, z, kind: 'herd' }))
}

// Deux prés secs et dégagés, un de chaque côté de la voie suivie.
function meadow(terrain, z) {
  return [false, true].every((alternate) =>
    [-HERD_MEADOW - 6, -HERD_MEADOW, -11, 11, HERD_MEADOW, HERD_MEADOW + 6].every((side) =>
      [-7, 0, 7].every((along) => {
        const p = roadside(terrain, { z }, alternate, along, side)
        return (
          !terrain.blocked(p.x, p.z, 1) &&
          !terrain.onRoad(p.x, p.z) &&
          (terrain.waterLevel === null || p.y > terrain.waterLevel + 0.3)
        )
      }),
    ),
  )
}

// Un arbre occupe le milieu des plus longs intervalles restants, jamais deux
// de suite. Les numéros des autres repères ne changent pas, une ancienne
// sauvegarde reste donc lisible.
function fallenTrees(terrain, sites, at, open) {
  const marks = [...terrain.route.slice(3), ...sites].sort((a, b) => b.z - a.z)
  const gaps = marks
    .slice(1)
    .map((to, i) => ({ i, from: marks[i].z, to: to.z, length: at(to.z) - at(marks[i].z) }))
    .filter((gap) => gap.length >= TREE_GAP)
    .sort((a, b) => b.length - a.length)
  const taken = new Set(),
    trees = []
  for (const { i, from, to, length } of gaps) {
    if (taken.has(i - 1) || taken.has(i + 1)) continue
    const middle = (from + to) / 2
    for (let d = 0; d < length / 5; d += 5) {
      const z = [middle - d, middle + d].find((zz) => open(zz) && openTree(terrain, zz))
      if (z === undefined) continue
      trees.push(z)
      taken.add(i)
      break
    }
  }
  return trees.sort((a, b) => b - a).map((z, i) => ({ id: sites.length + i, z, kind: 'tree' }))
}

// Le tireur doit voir le tronc depuis toute la zone d'arrêt, dans les deux
// sens et sur les deux voies. Le bas-côté garde la place du tronc et des panneaux.
function openTree(terrain, z) {
  const { height, blocked } = terrain
  return [false, true].every((alternate) => {
    const at = (along, side) => roadside(terrain, { z }, alternate, along, side)
    for (const [along, side] of [
      [0, 9],
      [0, -9],
      [120, 8.6],
      [-120, -8.6],
    ]) {
      const p = at(along, side)
      if (blocked(p.x, p.z, 1.5)) return false
    }
    const trunk = at(0, 0)
    return [1, -1].every((dir) =>
      [45, 55, 65, 75].every((metres) => {
        const eye = at(dir * metres, 0)
        for (let d = 5; d < metres - 2; d += 1.5) {
          const u = d / metres
          const x = eye.x + (trunk.x - eye.x) * u,
            zz = eye.z + (trunk.z - eye.z) * u
          const sight = eye.y + 2.23 + (trunk.y + 0.8 - eye.y - 2.23) * u
          if (sight < height(x, zz) + 0.15 || blocked(x, zz, 0)) return false
        }
        return true
      }),
    )
  })
}

// Un organe différent au retour.
const systemOf = (key) => (key.endsWith('n') ? 'tracks' : 'engine')
const stock = (s) => s.ammo + Number(!!s.round) + Number(!!s.carried)
// Sur la Chaîne, le ravitaillement regarnit les dépôts avant le retour.
function restocked(s) {
  if (s.mapId !== 'chaine') return false
  const zs = s.route.map((p) => p.z)
  return s.stage > zs.indexOf(Math.min(...zs))
}
export const emptied = (s, site) =>
  s.road?.seen[site.id + 's'] === 'taken' || (s.road?.seen[site.id + 'n'] === 'taken' && !restocked(s))
// L'arbre dégagé ou écrasé ne barre plus la route au retour.
export const opened = (s, site) =>
  ['n', 's'].some((d) => ['cleared', 'pushed', 'worn'].includes(s.road.seen[site.id + d]))
const spent = (s, site) =>
  (site.kind === 'cache' && emptied(s, site)) || (site.kind === 'tree' && opened(s, site))

// Un imprévu use sans immobiliser. Il n'améliore jamais un organe déjà bas.
function damage(s, system, amount) {
  const now = s.systems[system]
  s.systems[system] = Math.min(now, Math.max(0.4, now - amount))
}

// Obus disponibles au-delà des disques à valider avant le prochain atelier.
function spare(s) {
  const supply = s.route.findIndex((p, i) => i >= s.stage && p.task === 'supply')
  const need = s.targets.filter(
    (t) => !t.down && t.stage >= s.stage && (supply < 0 || t.stage < supply),
  ).length
  return stock(s) - need
}
// Même seuil que le tir sur un arbre : l'équipage se ravitaille avant de
// devoir pousser les troncs et d'user ses chenilles.
const SERVICE = 0.86
const short = (s) => spare(s) < 2

// Point visé par le tireur, au milieu du tronc. Les lignes de mire du jeu
// ajoutent deux mètres à la cible, comme pour les disques d'exercice.
export function roadTarget(s) {
  const a = s.road?.active
  return a?.kind === 'tree' ? a : undefined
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
  if (kind === 'herd') {
    Object.assign(a, { time: 0, panic: false })
    call(
      s,
      inputs,
      say,
      'Troupeau sur la route à 140 m. Je m’arrête, ou on contourne par le pré ?',
      'Troupeau sur la route à 140 m. Arrêtez-vous, laissez-le finir de traverser.',
    )
  } else if (kind === 'rut') {
    a.peak = 0
    a.crossed = false
    a.stowed = s.vehicle === 'belierA'
    call(
      s,
      inputs,
      say,
      'Ornières annoncées à 140 m. Je garde l’allure ou je ralentis ?',
      'Ornières à 140 m. Passez sous 25 km/h.',
    )
  } else if (kind === 'tree') {
    Object.assign(a, { peak: 0, crossed: false, hits: 0, wait: 0, marked: false, push: false })
    call(
      s,
      inputs,
      say,
      'Arbre en travers à 140 m. Arrêt pour le dégager au canon, ou je le pousse au pas ?',
      spare(s) > 1
        ? 'Arbre en travers à 140 m. Arrêtez-vous avant lui, le tireur va le dégager.'
        : 'Arbre en travers à 140 m. Gardons nos obus, poussez-le sous 25 km/h.',
    )
  } else if (kind === 'cache') {
    a.time = 0
    call(
      s,
      inputs,
      say,
      (s.road.seen[site.id + 'n'] === 'taken' ? 'Réserve regarnie' : 'Réserve') +
        ' au bord de la route. Six secondes d’arrêt pour deux obus. On s’arrête ?',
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
  if (!a.stowed) s.road.loose = true
  close(
    s,
    'worn',
    a.stowed ? 'driver' : 'loader',
    a.stowed
      ? 'Ça a tapé dans les ornières. Les chenilles ont souffert.'
      : 'Ça a tapé. Les obus ont bougé dans la soute, je chargerai deux fois moins vite.',
    say,
  )
}

// Le chargeur arrime avant les ornières, mains libres. Après un passage en
// force sans arrimage, il range la soute au premier arrêt.
export function stow(s, manual, say) {
  if (!s.road || s.carried || s.loading) return false
  const a = s.road.active
  if (s.road.loose) {
    if (Math.abs(s.speed) >= 0.5) return false
    s.road.loose = false
    say(s, 'loader', 'Soute rangée. Je charge à la cadence normale.')
    return true
  }
  if (a?.kind !== 'rut' || a.stowed || a.crossed) return false
  a.stowed = true
  if (manual) say(s, 'loader', 'Obus arrimés. On peut secouer.')
  return true
}

function herd(s, a, distance, terrain, dt, say) {
  const speed = Math.abs(s.speed)
  const aside =
    Math.abs(s.x - laneX(terrain, s.z, s.branchActive)) > 10 * terrain.roadScale(s.z, s.branchActive)
  const passing = a.time < HERD_SECONDS
  if (passing && !aside && !a.panic && distance > -4)
    if (distance < 8 || (distance < HERD_PANIC && speed > HERD_WALK)) {
      a.panic = true
      say(s, 'driver', 'Le troupeau s’affole, il se disperse !')
    }
  if (a.panic) a.time += 3 * dt
  else if (speed <= HERD_WALK) a.time += dt * (speed < 0.5 ? 1 : 0.6)
  if (!a.panic && a.time >= HERD_SECONDS)
    return close(s, 'waited', 'driver', 'Le troupeau est passé. La route est libre.', say)
  if (distance > -12) return
  if (a.panic) return close(s, 'scattered', 'radio', 'Un troupeau dispersé est signalé sur la route.', say)
  close(s, 'avoided', 'driver', 'Troupeau contourné par le pré.', say)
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

// Le chef décide, le chargeur choisit l'obus, le tireur dégage et le
// conducteur passe. Un arbre poussé au pas coûte un peu de chenille.
function tree(s, a, distance, terrain, inputs, dt, say) {
  if (!a.marked) {
    const p = roadside(terrain, { z: terrainZ(a, terrain) }, !!s.branchActive)
    Object.assign(a, { x: p.x, y: p.y - 1.2, z: p.z })
  }
  if (Math.abs(distance) <= TREE_REACH) {
    a.crossed ||=
      Math.abs(s.x - laneX(terrain, s.z, s.branchActive)) < 8 * terrain.roadScale(s.z, s.branchActive)
    if (a.crossed) {
      a.peak = Math.max(a.peak, Math.abs(s.speed))
      s.speed *= 1 - 0.9 * dt
      s.pitch += 0.9 * dt * Math.sin((distance / TREE_REACH) * Math.PI)
    }
  }
  if (distance < -TREE_REACH) {
    if (!a.crossed) return close(s, 'avoided', 'driver', 'Arbre contourné par le bas-côté.', say)
    const gentle = a.peak <= RUT_SPEED
    damage(s, 'tracks', gentle ? 0.04 : 0.14)
    return close(
      s,
      gentle ? 'pushed' : 'worn',
      'driver',
      gentle ? 'Tronc poussé. La route est ouverte.' : 'Choc dans le tronc. Les chenilles ont souffert.',
      say,
    )
  }
  const ready = Math.abs(s.speed) < 0.5 && distance > TREE_NEAR && distance < TREE_FAR && !s.incident
  if (!ready) {
    a.marked = false
    a.wait = 0
    return
  }
  a.wait += dt
  const chief = inputs.commander
  if (!a.marked && !a.push && (chief ? chief.actions?.includes('mark') : a.wait > 0.8 && spare(s) > 0)) {
    a.marked = true
    a.wait = 0
    s.markTime = s.time
    say(s, 'commander', 'Tireur, le tronc à ' + Math.round(distance) + ' m. Explosif de préférence.')
  }
  if (a.marked && !chief && a.wait > TREE_PATIENCE) giveUp(s, say)
}
const terrainZ = (a, terrain) => roadSites(terrain)[a.site].z

// Sans ligne de tir ou sans réponse du tireur, le chef IA fait avancer.
export function giveUp(s, say) {
  const a = s.road.active
  a.marked = false
  a.push = true
  say(s, 'commander', 'On ne tire pas. Conducteur, poussez le tronc au pas.')
}

export function treeHit(s, round, say) {
  const a = s.road.active
  a.hits += round === 'HE' ? 2 : 1
  s.road.fired = (s.road.fired ?? 0) + 1
  if (a.hits < 2) return say(s, 'gunner', 'Tronc fendu. Encore un coup.')
  close(s, 'cleared', 'gunner', 'Tronc dégagé. La voie est libre.', say)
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
      if (s.road.seen[key] || spent(s, site) || (site.kind === 'herd' && north)) continue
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
  else if (a.kind === 'herd') herd(s, a, distance, terrain, dt, say)
  else if (a.kind === 'tree') tree(s, a, distance, terrain, inputs, dt, say)
  else depot(s, a, distance, dt, say)
}

// Prochain imprévu à prévoir avant la halte. Un bruit mécanique ne se voit pas.
export function nextHazard(s, terrain) {
  const north = s.goal.z < s.z
  let next
  for (const site of roadSites(terrain)) {
    if (site.kind === 'knock' || (site.kind === 'herd' && north)) continue
    if (s.road.seen[site.id + (north ? 'n' : 's')] || spent(s, site)) continue
    const distance = ahead(s, terrain, site, north)
    if (distance < 0 || (s.goal.z - site.z) * (north ? 1 : -1) > 0) continue
    if (!next || distance < next.distance) next = { site, distance }
  }
  return next
}

// Composant que l'équipage IA révise sur place au lieu de le ménager. Une
// chenille trop usée ralentit tout le reste de la sortie.
export function roadService(s) {
  const a = s.road?.active
  if (a?.kind === 'knock' && !s.commanderPresent && s.crewAI?.driver && s.systems[a.system] < SERVICE)
    return a.system
}

// Initiatives du pilote IA en l'absence de chef humain. Un chef présent
// garde la décision et la transmet avec ses ordres habituels.
export function roadOrders(s, terrain) {
  const a = s.road?.active
  if (!a || s.commanderPresent) return {}
  if (a.kind === 'knock') return { slow: true, halt: !!roadService(s) }
  const distance = ahead(s, terrain, roadSites(terrain)[a.site], a.key.endsWith('n'))
  if (a.kind === 'rut') return { slow: distance < NOTICE - 20 }
  if (a.kind === 'herd')
    return {
      slow: distance < NOTICE - 20 && !a.panic,
      halt: !a.panic && distance > 8 && distance < HERD_HALT,
    }
  if (a.kind === 'tree') {
    const shoot = !a.push && (a.marked || a.hits > 0 || spare(s) > 1)
    return { slow: distance < NOTICE - 20, halt: shoot && distance > TREE_NEAR && distance < TREE_HALT }
  }
  const wanted = a.time > 0 || (stock(s) < STOCK && short(s))
  return { slow: wanted, halt: wanted && distance < 12 }
}

export function roadHint(s, role) {
  const a = s.road?.active
  if (role === 'loader') {
    if (a?.kind === 'rut' && !a.stowed && !a.crossed)
      return s.carried
        ? 'Ornières. Posez l’obus en culasse avant d’arrimer.'
        : 'Ornières. Espace pour arrimer les obus.'
    if (s.road?.loose && !s.round && !s.carried)
      return Math.abs(s.speed) < 0.5
        ? 'Espace pour ranger la soute.'
        : 'Obus en désordre. Rangez la soute au prochain arrêt.'
  }
  if (role === 'gunner' && s.road?.watch && a?.kind !== 'tree')
    return 'Fanion de veille. Gardez-le au centre de l’optique pour lire sa couleur.'
  if (!a || s.arrived) return
  if (a.kind === 'tree') return treeHint(s, a, role)
  const aiDriver = !!s.crewAI?.driver
  if (role !== 'driver' && !(role === 'commander' && aiDriver)) return
  const chief = role === 'commander'
  if (a.kind === 'herd')
    return chief
      ? 'Troupeau. O pour arrêter le char, puis O pour repartir une fois la route libre.'
      : 'Troupeau. Arrêtez-vous à 20 m au moins, ou contournez par le pré.'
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

function treeHint(s, a, role) {
  const still = Math.abs(s.speed) < 0.5
  if (role === 'commander')
    return a.marked
      ? 'Le tireur dégage le tronc. Gardez le char à l’arrêt.'
      : still
        ? 'Espace pour désigner le tronc au tireur, ou L puis O pour le pousser au pas.'
        : 'Arbre en travers. O entre 30 et 120 m pour le dégager au canon, ou L pour le pousser au pas.'
  if (role === 'driver')
    return a.marked
      ? 'Restez à l’arrêt, le tireur dégage le tronc.'
      : 'Arbre en travers. Arrêtez-vous entre 30 et 120 m, ou poussez-le sous 25 km/h.'
  if (role === 'loader')
    return s.round === 'HE'
      ? 'Explosif en place. Un seul coup suffira.'
      : s.carried === 'HE'
        ? s.round
          ? 'Chargez. Le perforant retournera dans la soute.'
          : 'Chargez l’explosif.'
        : 'Arbre en travers. Prenez un explosif, un seul coup suffira.'
  if (!still) return 'Arbre en travers. Attendez l’arrêt du char.'
  return s.round
    ? 'Visez le milieu du tronc. Un explosif suffit, ou deux perforants.'
    : 'Attendez le chargement.'
}

export function roadTally(s) {
  const results = Object.values(s.road?.seen ?? {})
  return { total: results.length, managed: results.filter((r) => MANAGED.includes(r)).length }
}

export function validRoad(road, terrain) {
  if (!road || typeof road !== 'object' || !road.seen || typeof road.seen !== 'object') return false
  if (![road.rounds, road.fired ?? 0].every((n) => Number.isInteger(n) && n >= 0)) return false
  const sites = roadSites(terrain)
  const site = (key) => (/^\d+[ns]$/.test(key) ? sites[parseInt(key, 10)] : undefined)
  for (const [key, outcome] of Object.entries(road.seen))
    if (!outcomes.includes(outcome) || !OUTCOMES[site(key)?.kind]?.includes(outcome)) return false
  if (road.loose !== undefined && typeof road.loose !== 'boolean') return false
  const a = road.active
  if (a === null) return true
  if (typeof a !== 'object' || typeof a.key !== 'string' || !site(a.key)) return false
  if (a.site !== site(a.key).id || a.kind !== site(a.key).kind) return false
  const number = (...keys) => keys.every((k) => Number.isFinite(a[k]) && a[k] >= 0)
  if (a.kind === 'rut')
    return number('peak') && typeof a.crossed === 'boolean' && [undefined, true, false].includes(a.stowed)
  if (a.kind === 'herd') return number('time') && typeof a.panic === 'boolean' && a.key.endsWith('s')
  if (a.kind === 'cache') return number('time')
  if (a.kind === 'tree')
    return (
      number('peak', 'hits', 'wait') &&
      ['crossed', 'marked', 'push'].every((k) => typeof a[k] === 'boolean') &&
      // Le point visé est recalculé au premier pas s'il n'était pas encore connu.
      ['x', 'y', 'z'].every((k) => a[k] === undefined || Number.isFinite(a[k])) &&
      (!a.marked || Number.isFinite(a.x))
    )
  return number('from', 'excess') && a.system === systemOf(a.key)
}
