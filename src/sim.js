// Simulation partagée entre le joueur solo et le serveur. Mètres, secondes,
// angles en radians. Les valeurs sont des règles de jeu fictives.
import {
  garage,
  height,
  blocked,
  onRoad,
  roadX,
  route,
  targets,
  trainingGoal,
  trainingTargets,
} from './terrain.js'

export const ROLES = ['driver', 'gunner', 'loader', 'commander']
export const TURN_RATE = 0.56
export const LIFT_RATE = 0.22
export const MISSION_SECONDS = 12 * 60

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const approach = (a, b, step) => a + clamp(b - a, -step, step)
const has = (input, key) => input?.actions?.includes(key)
const isFree = (s) => s.mode === 'training'
const parked = (s) => Math.abs(s.speed) < 0.5
const liveTarget = (s) => s.targets.findIndex((t) => t.stage === s.stage && !t.down)

function say(s, role, text) {
  const last = s.radio.at(-1)
  if (last?.text === text && s.time - last.time < 3) return
  s.radio.push({ role, text, id: ++s.messageId, time: s.time })
  if (s.radio.length > 6) s.radio.shift()
}

export function intercom(s, role, message) {
  if (!ROLES.includes(role) || typeof message !== 'string' || s.phase !== 'playing') return
  const clean = message.replace(/\s+/gu, ' ').trim().slice(0, 100)
  if (clean) say(s, role, clean)
}

export function createSim(mode = 'mission', weather = 'clear') {
  const free = mode === 'training'
  const s = {
    mode,
    weather: ['clear', 'rain', 'dusk'].includes(weather) ? weather : 'clear',
    time: 0,
    phase: 'playing',
    stage: 0,
    goal: free ? trainingGoal : route[0],
    ...garage,
    y: height(garage.x, garage.z),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    distance: 0,
    engine: false,
    hold: free,
    steering: 0,
    brake: false,
    hatch: 0,
    hatchOpen: false,
    turret: 0,
    elevation: 0,
    recoil: 0,
    ammo: 18,
    round: 'AP',
    carried: '',
    loading: 0,
    shots: 0,
    hits: 0,
    shot: null,
    targets: (free ? trainingTargets : targets).map((t) => ({ ...t, y: height(t.x, t.z), down: false })),
    marked: -1,
    markTime: 0,
    arrived: false,
    atStop: 0,
    incident: false,
    repair: 0,
    rescued: false,
    radio: [],
    messageId: 0,
    objective: '',
    commanderPresent: false,
  }
  s.objective = objective(s)
  say(
    s,
    'radio',
    free
      ? 'Académie en ligne. Cibles réarmables, munitions illimitées.'
      : 'Bélier 04, ici Iris. Équipage isolé. Rejoignez le Belvédère, plein nord.',
  )
  return s
}

function objective(s) {
  if (s.phase !== 'playing') return s.outcome
  if (s.incident) return s.repair ? 'Remise en état en cours' : 'Réparer la transmission à l’arrêt'
  if (isFree(s))
    return liveTarget(s) < 0
      ? 'Série terminée. Réarmer les cibles ou explorer.'
      : 'Conduite libre et tir sur cibles'
  if (!s.arrived)
    return distance(s, s.goal) < 30 ? 'Immobiliser le char sur place' : 'Rejoindre le site et s’arrêter'
  if (s.stage === 0) return 'Confirmer la liaison radio avec Iris'
  if (s.stage === 3) return 'Débarquement des rescapés'
  if (liveTarget(s) < 0) return s.rescued ? 'Embarquement des rescapés' : 'Contacter l’équipage du convoi'
  const list = s.targets.filter((t) => t.stage === s.stage)
  return 'Valider les cibles • ' + list.filter((t) => t.down).length + ' / ' + list.length
}

// Optional guidance for the controls sheet and accessibility overlays.
export function hint(s, role) {
  if (s.phase !== 'playing') return s.outcome
  if (s.incident) return s.repair ? 'Maintenir le char immobile.' : 'Lancer la réparation de la transmission.'
  if (isFree(s) && liveTarget(s) < 0) return 'Réarmer les cibles pour une nouvelle série.'
  if (role === 'driver' && s.arrived) return 'Maintenir le char à l’arrêt.'
  if (role === 'driver' && !s.engine) return 'Démarrer le moteur.'
  if (s.hold && role !== 'driver' && !s.arrived) {
    return s.commanderPresent && role !== 'commander'
      ? 'Attendre l’ordre du chef de char.'
      : 'Donner l’ordre de départ au conducteur.'
  }
  if (role === 'loader') {
    if (s.loading) return 'Chargement en cours.'
    if (!s.carried && s.ammo) return 'Saisir une munition AP ou HE.'
    return s.round ? 'Attendre le tir avant de charger.' : 'Introduire la munition dans la culasse.'
  }
  if (role === 'driver') return 'Suivre la route et freiner au point de rendez-vous.'
  if (role === 'commander' && s.arrived && s.stage !== 3) {
    if (s.stage === 0 && !isFree(s)) return 'Confirmer le contact radio.'
    if (liveTarget(s) >= 0)
      return s.marked < 0
        ? 'Désigner la prochaine cible.'
        : 'Cible désignée. Attendre la confirmation du tir.'
    if (!isFree(s))
      return s.rescued ? 'Attendre la fin de l’embarquement.' : 'Confirmer le transfert de l’équipage.'
  }
  if (role === 'gunner' && (isFree(s) || s.arrived) && liveTarget(s) >= 0) {
    return s.round ? 'Viser le centre des disques et tirer.' : 'Attendre le chargeur.'
  }
  return role === 'commander'
    ? 'Observer les environs depuis l’écoutille.'
    : 'Attendre le prochain appel radio.'
}

// A human may leave the controls on the wrong side of a building, far
// from the road. Only search this small local grid after an actual block.
function detour(s) {
  const z = s.z + clamp(s.goal.z - s.z, -62, 62)
  const target = { x: roadX(z), z }
  const queue = [{ x: s.x, z: s.z, i: 0, j: 0 }]
  const seen = new Set([0])
  let best = queue[0]
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const node = queue[cursor]
    if (distance(node, target) < distance(best, target)) best = node
    if (distance(best, target) < 3) break
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const i = node.i + di,
        j = node.j + dj,
        key = i * 64 + j
      if (Math.max(Math.abs(i), Math.abs(j)) > 28 || seen.has(key)) continue
      seen.add(key)
      const x = s.x + 3 * i,
        z = s.z + 3 * j
      if (!blocked(x, z, 3.2)) queue.push({ x, z, i, j, prev: node })
    }
  }
  // Keep the turns only. Do not retain the search graph in the snapshot.
  const path = []
  for (let node = best; node.prev; node = node.prev) {
    const next = path.at(-1)
    if (!next || (next.x !== node.prev.x && next.z !== node.prev.z)) {
      path.push({ x: node.x, z: node.z })
    }
  }
  return path
}

function driveAI(s) {
  if (s.hold || s.arrived || s.incident || s.time < 1.2) return { drive: 0, steer: 0 }
  if (!s.engine) {
    s.engine = true
    say(s, 'driver', 'Moteur en marche. Direction ' + s.goal.label + '.')
  }
  if (s.detour?.length && distance(s, s.detour.at(-1)) < 1.4) s.detour.pop()
  const via = s.detour?.at(-1)
  if (via) {
    const turn = angle(Math.atan2(via.x - s.x, s.z - via.z) - s.yaw)
    const drive = Math.min(7, distance(s, via) * 1.2) / 17
    return { drive: drive * clamp(1 - Math.abs(turn) * 2, 0, 1), steer: clamp(turn * 3, -1, 1) }
  }
  const d = distance(s, s.goal)
  const look = Math.min(Math.abs(s.z - s.goal.z), 14 + Math.abs(s.speed) * 0.75)
  const z = s.z + Math.sign(s.goal.z - s.z) * look
  const x = z === s.goal.z ? s.goal.x : roadX(z)
  const turn = angle(Math.atan2(x - s.x, s.z - z) - s.yaw)
  const drive = d < 6 ? 0 : Math.min(0.94, Math.sqrt(Math.max(0, d - 5) * 7) / 17)
  return { drive: drive * clamp(1 - Math.abs(turn), 0, 1), steer: clamp(turn * 3, -1, 1) }
}

function moveHull(s, input, dt) {
  if (input) s.detour = null
  if (has(input, 'engine') && !s.incident) {
    s.engine = !s.engine
    say(s, 'driver', s.engine ? 'Moteur en marche.' : 'Moteur coupé.')
  }
  const { drive = 0, steer = 0 } = input || driveAI(s)
  s.brake = has(input, 'brake') || (s.brake && !parked(s))
  const road = onRoad(s.x, s.z)
  const power = s.engine && !s.incident && !s.brake
  const targetSpeed = power ? drive * (drive < 0 ? 6 : road ? 17 : 10) : 0
  const braking = !targetSpeed || s.speed * targetSpeed < 0 || Math.abs(targetSpeed) < Math.abs(s.speed)
  const grip = s.weather === 'rain' ? (road ? 0.87 : 0.73) : 1
  const acceleration = grip * (s.brake ? 10 : braking ? 5.2 : road ? 3.9 : 2.6)
  s.speed = approach(s.speed, targetSpeed, acceleration * dt)
  s.steering = approach(s.steering, power ? steer : 0, dt * 5)
  s.yaw = angle(s.yaw + s.steering * (0.95 - Math.abs(s.speed) * 0.031) * dt)
  const sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw)
  const x = s.x + sin * s.speed * dt,
    z = s.z - cos * s.speed * dt
  if (!blocked(x, z, 2.1)) {
    s.x = x
    s.z = z
    s.distance += Math.abs(s.speed * dt)
  } else {
    if (Math.abs(s.speed) > 2) say(s, 'driver', 'Obstacle. Il faut dégager les chenilles.')
    s.speed = 0
    if (!input && (!s.routeRetry || s.time >= s.routeRetry)) {
      s.detour = detour(s)
      s.routeRetry = s.time + 2
    }
  }
  s.y = height(s.x, s.z)
  // Two pairs of contact points approximate track suspension and side slope.
  const sample = (a, b) => height(s.x + a, s.z + b) - height(s.x - a, s.z - b)
  const pitch = Math.atan2(sample(2.6 * sin, -2.6 * cos), 5.2)
  const roll = Math.atan2(sample(1.5 * cos, 1.5 * sin), 3)
  const travel = Math.abs(s.speed) * (road ? 0.00055 : 0.002)
  const damping = 1 - Math.exp(-dt * 9)
  s.pitch += (pitch + travel * Math.sin(s.distance * 0.68) - s.pitch) * damping
  s.roll += (roll + travel * Math.sin(s.distance * 0.94) - s.roll) * damping
}

function loader(s, input, dt) {
  if (s.loading > 0) {
    s.loading = Math.min(1, s.loading + dt / 2.2)
    if (s.loading === 1) {
      s.round = s.carried
      s.carried = ''
      s.loading = 0
      say(s, 'loader', s.round + ' en place.')
    }
    return
  }
  const take = has(input, 'he') ? 'HE' : has(input, 'ap') || (!input && !s.round && !s.carried) ? 'AP' : ''
  if (take && (s.carried || s.ammo)) {
    if (!s.carried && !isFree(s)) s.ammo--
    s.carried = take
  }
  if (s.carried && !s.round && (!input || has(input, 'load'))) s.loading = 0.001
  else if (has(input, 'load'))
    say(s, 'loader', s.round ? 'Culasse déjà chargée.' : 'Saisir une munition avant de charger.')
}

// Inverse de la rotation YXZ de la caisse. Toutes les lignes de mire
// passent par le pivot de l’optique, y compris si le terrain est incliné.
export function aimAt(s, target) {
  const dx = target.x - s.x,
    dy = target.y + 2 - (s.y + 2.23),
    dz = target.z - s.z
  const x = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw)
  const z = dz * Math.cos(s.yaw) - dx * Math.sin(s.yaw)
  const y = dy * Math.cos(s.pitch) + z * Math.sin(s.pitch)
  const forward = dy * Math.sin(s.pitch) - z * Math.cos(s.pitch)
  const right = x * Math.cos(s.roll) + y * Math.sin(s.roll)
  const up = y * Math.cos(s.roll) - x * Math.sin(s.roll)
  return {
    turn: angle(Math.atan2(right, forward) - s.turret),
    lift: Math.atan2(up, Math.hypot(right, forward)) - s.elevation,
  }
}

function shotDirection(s) {
  const horizontal = Math.cos(s.elevation)
  const right = Math.sin(s.turret) * horizontal
  const up = Math.sin(s.elevation)
  const forward = Math.cos(s.turret) * horizontal
  const x = right * Math.cos(s.roll) - up * Math.sin(s.roll)
  const y = right * Math.sin(s.roll) + up * Math.cos(s.roll)
  const z = y * Math.sin(s.pitch) - forward * Math.cos(s.pitch)
  return {
    x: x * Math.cos(s.yaw) - z * Math.sin(s.yaw),
    y: y * Math.cos(s.pitch) + forward * Math.sin(s.pitch),
    z: x * Math.sin(s.yaw) + z * Math.cos(s.yaw),
  }
}

function fire(s) {
  if (!s.round || s.recoil) {
    say(s, 'gunner', 'En attente du chargement.')
    return
  }
  // Hits on the fictional range are intentionally forgiving. AP rewards
  // a direct hit while HE offers a wider proximity trigger.
  const ray = shotDirection(s)
  const point = (d) => ({ x: s.x + ray.x * d, y: s.y + 2.23 + ray.y * d, z: s.z + ray.z * d })
  let range = 650,
    index = -1
  for (const [i, t] of s.targets.entries()) {
    if (t.down || t.stage !== s.stage) continue
    const d = ray.x * (t.x - s.x) + ray.y * (t.y + 2 - s.y - 2.23) + ray.z * (t.z - s.z)
    if (d < 5 || d > range) continue
    const p = point(d)
    if (Math.hypot(p.x - t.x, p.y - t.y - 2, p.z - t.z) < (s.round === 'HE' ? 4.2 : 2.7)) {
      range = d
      index = i
    }
  }
  for (let d = 5; d < range - 1; d += 1.5) {
    const p = point(d)
    if (p.y <= height(p.x, p.z) || blocked(p.x, p.z, 0)) {
      range = d
      index = -1
      break
    }
  }
  const impact = point(range)
  s.shot = { id: ++s.shots, ...impact, hit: index >= 0, round: s.round, time: s.time }
  s.round = ''
  s.recoil = 1
  if (index >= 0) {
    s.targets[index].down = true
    if (s.marked === index) s.marked = -1
    s.hits++
    say(s, 'gunner', 'Cible validée.')
  } else say(s, 'gunner', 'Tir manqué.')
}

function aim(s, input, dt) {
  s.recoil = Math.max(0, s.recoil - dt * 1.8)
  if (input) {
    s.turret = angle(s.turret + (input.turn || 0) * dt * TURN_RATE)
    s.elevation = clamp(s.elevation + (input.lift || 0) * dt * LIFT_RATE, -0.31, 0.48)
    if (has(input, 'fire')) fire(s)
  } else {
    const target = s.targets[s.marked]
    const { turn, lift } = target ? aimAt(s, target) : { turn: -s.turret, lift: -s.elevation }
    s.turret = angle(s.turret + clamp(turn, -dt * TURN_RATE, dt * TURN_RATE))
    s.elevation = clamp(s.elevation + clamp(lift, -dt * LIFT_RATE, dt * LIFT_RATE), -0.31, 0.48)
    if (target && s.round && !s.recoil && s.time - s.markTime > 1.3 && Math.hypot(turn, lift) < 0.006) fire(s)
  }
}

function proceed(s, text) {
  s.goal = route[++s.stage]
  s.arrived = false
  s.atStop = 0
  s.marked = -1
  say(s, 'radio', text)
}

function finish(s, phase, text) {
  s.phase = phase
  s.outcome = text
  s.speed = 0
  s.engine = false
  say(s, 'radio', text)
}

function updateMission(s, inputs, dt) {
  const d = distance(s, s.goal)
  const wasThere = s.arrived
  s.arrived = d < 30 && parked(s)
  s.atStop = s.arrived ? s.atStop + dt : 0
  const mark = has(inputs.commander, 'mark')
  if (isFree(s) && Object.values(inputs).some((input) => has(input, 'reset'))) {
    for (const t of s.targets) t.down = false
    s.marked = -1
    s.atStop = 0
    say(s, 'radio', 'Cibles réarmées.')
    return
  }
  if (!isFree(s)) {
    if (s.time >= MISSION_SECONDS) return finish(s, 'lost', 'Délai dépassé. La liaison avec Iris est perdue.')
    if (s.time >= MISSION_SECONDS - 60 && s.time - dt < MISSION_SECONDS - 60)
      say(s, 'radio', 'Une minute avant la perte de liaison.')
    if (!s.ammo && !s.carried && !s.round && s.targets.some((t) => !t.down)) {
      return finish(s, 'lost', 'Réserve de munitions épuisée. Exercice interrompu.')
    }
  }
  if (!s.arrived) {
    s.marked = -1
    if (mark) say(s, 'commander', 'Rejoindre le point de rendez-vous et s’arrêter pour confirmer.')
    if (!s.warned && d < 63) {
      s.warned = true
      say(s, 'commander', s.goal.label + ' en vue. Ralentir puis immobiliser le char.')
    }
    return
  }
  s.warned = false
  const confirm = mark || (!inputs.commander && s.atStop > 2.5)
  if (!isFree(s) && s.stage === 0) {
    if (!wasThere) say(s, 'radio', 'Belvédère atteint. Chef de char, confirmez la liaison avec Iris.')
    if (confirm) proceed(s, 'Liaison établie. Continuez vers la Carrière. Deux cibles à valider.')
    return
  }
  if (s.stage === 3) {
    if (!wasThere) say(s, 'radio', 'Poste de secours atteint. Maintenez l’arrêt pour le transfert.')
    if (s.atStop >= 4) finish(s, 'won', 'Iris est à l’abri. Équipage au complet.')
    return
  }

  const next = liveTarget(s)
  if (next !== -1) {
    if (!wasThere) say(s, 'radio', s.goal.label + '. Chef, désignez les disques du parcours.')
    if (s.marked === -1 && confirm) {
      s.marked = next
      s.markTime = s.time
      const t = s.targets[next]
      const side = Math.round((angle(Math.atan2(t.x - s.x, s.z - t.z) - s.yaw) * 180) / Math.PI)
      const bearing = !side ? 'dans l’axe' : Math.abs(side) + '° à ' + (side < 0 ? 'gauche' : 'droite')
      say(s, 'commander', 'Disque ' + bearing + ', à ' + Math.round(distance(s, t)) + ' m.')
    }
    return
  }
  if (isFree(s)) return
  if (s.stage === 1) {
    proceed(s, 'Parcours validé. Ralliez le convoi Iris plus au nord.')
    return
  }
  if (!s.incident && !s.repair) {
    s.incident = true
    s.engine = false
    s.atStop = 0
    say(s, 'driver', 'Transmission bloquée. Lancez la réparation avant l’embarquement.')
  }
  if (s.incident) {
    const repair = Object.values(inputs).some((input) => has(input, 'repair'))
    if (s.repair === 0 && (repair || (s.atStop > 25 && ROLES.some((role) => !inputs[role])))) {
      s.repair = 0.001
      say(s, 'loader', 'Je m’occupe de la transmission.')
    }
    if (s.repair) s.repair = Math.min(1, s.repair + dt / 5)
    if (s.repair === 1) {
      s.incident = false
      s.atStop = 0
      say(s, 'radio', 'Transmission rétablie. Chef, confirmez la prise en charge d’Iris.')
    }
    return
  }
  if (!s.rescued && confirm) {
    s.rescued = true
    s.atStop = 0
    say(s, 'radio', 'Embarquement en cours. Maintenez l’arrêt.')
  }
  if (s.rescued && s.atStop > 4) proceed(s, 'Tout le monde à bord. Rejoignez le poste de secours.')
}

export function step(s, inputs, dt) {
  if (s.phase !== 'playing' || !(dt > 0)) return
  if (!s.time && inputs.commander && !inputs.driver) s.hold = true
  if (s.commanderPresent && !inputs.commander && !isFree(s)) s.hold = false
  s.commanderPresent = !!inputs.commander
  s.time += dt

  if (has(inputs.commander, 'hatch')) s.hatchOpen = !s.hatchOpen
  s.hatch = approach(s.hatch, s.hatchOpen ? 1 : 0, dt * 1.35)
  const order = inputs.commander
    ? has(inputs.commander, 'order')
    : Object.values(inputs).some((input) => has(input, 'order'))
  if (order) {
    s.hold = !s.hold
    say(s, 'commander', s.hold ? 'Conducteur, halte.' : 'Conducteur, en route pour ' + s.goal.label + '.')
  }
  moveHull(s, inputs.driver, dt)
  loader(s, inputs.loader, dt)
  aim(s, inputs.gunner, dt)
  updateMission(s, inputs, dt)
  s.objective = objective(s)
}
