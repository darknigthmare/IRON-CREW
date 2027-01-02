import { roadLimit, chassisOf, motiveEffort } from './mobility.js'
import { stepAccess, accessLocked } from './access.js'
import { cabinDriver } from './cabin.js'
import { brakeEffort } from './hangar-trial.js'
// Simulation partagée entre le joueur solo et le serveur. Mètres, secondes,
// angles en radians. Les valeurs sont des règles de jeu fictives.
import { hullBlocked, sweptPerson } from './hulls.js'
import { followPlatoon, stopForPerson } from './driver-traffic.js'
import { crewBriefing, crewReport, priorityCall } from './crew-briefing.js'
import { fieldBlocked, interventionState, pullTow } from './interventions.js'
import { halfGauge } from './suspension.js'
import { advanceConvoy, truckContact, convoyState } from './convoy.js'
import { requestStop } from './free-drive.js'
import { isMapId, terrainFor } from './terrain.js'
import { groundWater } from './sky-cycle.js'

import {
  OPERATIONS,
  VEILLE,
  INTERVENTION_MINUTES,
  LIVERIES,
  DEFAULT_CUSTOM,
  getRoute,
  makeTargets,
  animateTargets,
  validateCustom,
  customMinutes,
} from './missions.js'
import { say, updateMission, objective, breakdown } from './mission-flow.js'
import { rolesFor } from './crew-roles.js'
import { giveUp, roadOrders, roadState, roadTarget, stow, treeHit, updateRoad } from './road-events.js'
import { updateWatch } from './watch-posts.js'
import {
  bendSpeed,
  crewOrders,
  crewOutside,
  followRoad,
  guideDriver,
  pace,
  prepareRound,
  routeX,
  switchRoad,
  syncCrew,
  tracking,
  watchHatch,
} from './crew-ai.js'
export { hint } from './mission-flow.js'
export { ROLES, rolesFor } from './crew-roles.js'

export const TURN_RATE = 0.56
export const LIFT_RATE = 0.22
export const MISSION_SECONDS = OPERATIONS[0].minutes * 60

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const approach = (a, b, step) => a + clamp(b - a, -step, step)
const has = (input, key) => input?.actions?.includes(key)
const isFree = (s) => s.mode === 'training'
const parked = (s) => Math.abs(s.speed) < 0.5
const steeringRate = (speed) => 0.95 - Math.abs(speed) * 0.031

export function intercom(s, role, message) {
  if (!rolesFor(s.vehicle).includes(role) || typeof message !== 'string' || s.phase !== 'playing') return
  const clean = message.replace(/\s+/gu, ' ').trim().slice(0, 100)
  if (clean) say(s, role, clean)
}

export function createSim(mode = 'mission', weather = 'clear', options = {}) {
  const { mapId = 'orne', branch = false } = options
  if (!isMapId(mapId)) throw new RangeError('Carte invalide.')
  if (typeof branch !== 'boolean') throw new RangeError('Itinéraire invalide.')
  const { garage, height, trainingGoal, trainingTargets } = terrainFor(mapId)
  const free = mode === 'training'
  const operation = free ? 'iris' : (options.operation ?? 'iris')
  const spec =
    operation === 'veille' && mapId === 'cimes' ? VEILLE : OPERATIONS.find((item) => item.id === operation)
  const custom = operation === 'custom' ? validateCustom(options.custom ?? DEFAULT_CUSTOM, mapId) : null
  if (!spec && !custom) throw new RangeError('Mission invalide.')
  const vehicle = options.vehicle === undefined ? 'belier' : options.vehicle
  if (!rolesFor(vehicle).length) throw new RangeError('Véhicule invalide.')
  const livery = options.livery ?? 'olive'
  if (!LIVERIES.includes(livery)) throw new RangeError('Livrée invalide.')
  const interventions = operation === 'escorte' && options.interventions === true
  const stops = free ? [{ ...trainingGoal }] : getRoute(operation, custom, mapId, interventions)
  const minutes = interventions
    ? INTERVENTION_MINUTES
    : mapId === 'chaine' && operation === 'endurance'
      ? 135
      : custom
        ? customMinutes(custom, mapId, stops)
        : spec.minutes
  const course = free ? trainingTargets : makeTargets(operation, stops, mapId)
  const s = {
    mode,
    mapId,
    branch,
    branchActive: false,
    operation,
    vehicle,
    ...(vehicle === 'belierA' ? { nextRound: 'AP' } : {}),
    livery,
    custom,
    route: stops,
    deadline: free ? 0 : 60 * minutes,
    systems: { engine: 1, tracks: 1, radio: 1 },
    fault: null,
    repairs: 0,
    canBypass: false,
    decision: null,
    serviced: false,
    scan: 0,
    scanned: false,
    reports: 0,
    wave: 0,
    defenseEnd: 0,
    nextWave: 0,
    weather:
      weather === 'night'
        ? mapId === 'cimes'
          ? 'rain'
          : 'dusk'
        : ['clear', 'rain', 'dusk'].includes(weather)
          ? weather
          : 'clear',
    ...(weather === 'night' ? { night: true } : {}),
    ...(operation === 'veille' ? { night: true, weather: 'rain', lamps: 0, glints: 0 } : {}),
    time: 0,
    phase: 'playing',
    stage: 0,
    goal: stops[0],
    ...garage,
    y: height(garage.x, garage.z),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    distance: 0,
    trackLeft: 0,
    trackRight: 0,
    ...(operation === 'escorte' ? convoyState(terrainFor(mapId)) : {}),
    ...(roadState(mode, operation) ? { road: roadState(mode, operation) } : {}),
    ...(interventions ? interventionState(terrainFor(mapId), options.waitingTeam, options.flood) : {}),
    engine: false,
    hold: free,
    slow: false,
    holdFire: false,
    crewAI: {},
    steering: 0,
    brake: false,
    hatch: 0,
    hatchOpen: false,
    aiHatch: false,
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
    targets: course.map((t) => ({ active: true, ...t, y: height(t.x, t.z), down: false })),
    marked: -1,
    markTime: 0,
    arrived: false,
    atStop: 0,
    incident: false,
    repair: 0,
    repairer: null,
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
      : operation === 'iris'
        ? (vehicle === 'belierA' ? 'Bélier 04 A' : 'Bélier 04') +
          ', ici Iris. Équipage isolé. Première halte au nord, ' +
          s.goal.label +
          '.'
        : (spec?.title ?? 'Exercice libre') + ' • première halte au nord, ' + s.goal.label + '.',
  )
  if (interventions && s.priorityTeam)
    say(
      s,
      'radio',
      s.priorityTeam + ' attend depuis la dernière rotation. Cette fois, réservez-leur les deux places.',
    )
  syncCrew(s, {})
  return s
}

// Une relève peut avoir lieu derrière un bâtiment. L'IA vérifie le couloir
// devant les chenilles avant de lancer une recherche sur la grille locale.
function obstacleAhead(s, blocked) {
  const speed = Math.max(0, s.speed)
  const horizon = 4 + speed * 0.3 + speed ** 2 / (s.weather === 'rain' ? 7.5 : 10.4)
  const dx = Math.sin(s.yaw)
  const dz = -Math.cos(s.yaw)
  for (let d = 2; d <= horizon; d += 2) {
    if (blocked(s.x + dx * d, s.z + dz * d, 2.5)) return true
  }
  return false
}

function detour(s, terrain) {
  const { blocked } = terrain
  const z = s.z + clamp(s.goal.z - s.z, -62, 62)
  const target = { x: routeX(s, terrain, z), z }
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

function driveAI(s, terrain) {
  const road = roadOrders(s, terrain)
  if (road.halt) return { brake: !parked(s) }
  if (s.obstructed && distance(s, s.goal) < 6) s.obstructed = false
  if (s.hold || (s.arrived && !s.obstructed) || s.incident || s.time < 1.2) return { brake: !parked(s) }
  if (!s.engine) {
    s.engine = true
    say(s, 'driver', 'Moteur en marche. Direction ' + s.goal.label + '.')
  }
  if (!s.detour?.length && s.time >= (s.checkRoad ?? 0)) {
    s.checkRoad = s.time + 0.2
    s.bendSpeed = bendSpeed(s, terrain)
    if (obstacleAhead(s, terrain.blocked)) {
      s.detour = detour(s, terrain)
      if (s.detour.length) {
        say(s, 'driver', 'Passage encombré. Je contourne.')
        s.brake = !parked(s)
      }
    }
  }
  if (s.detour?.length && distance(s, s.detour.at(-1)) < 1.4) s.detour = s.detour.slice(0, -1)
  const via = s.detour?.at(-1)
  if (via) {
    const turn = angle(Math.atan2(via.x - s.x, s.z - via.z) - s.yaw)
    const drive = Math.min(7, pace(s), distance(s, via) * 1.2) / roadLimit(s)
    return { drive: drive * clamp(1 - Math.abs(turn) * 2, 0, 1), steer: clamp(turn * 3, -1, 1) }
  }
  const d = distance(s, s.goal)
  // Suivi par point de poursuite. Réduire l'avance en Z dans les lacets
  // pour conserver la même distance de visée sur les deux itinéraires.
  const speed = Math.abs(s.speed)
  const look = 8 + speed * 0.3
  const advance = clamp(s.goal.z - s.z, -look, look)
  const across = routeX(s, terrain, s.z + advance) - routeX(s, terrain, s.z)
  const z = s.z + (advance * look) / Math.max(look, Math.hypot(advance, across))
  const x = z === s.goal.z ? s.goal.x : routeX(s, terrain, z)
  const turn = angle(Math.atan2(x - s.x, s.z - z) - s.yaw)
  const radius = Math.max(4, Math.hypot(x - s.x, z - s.z))
  const gain = clamp((2 * speed) / (radius * steeringRate(speed)), 1.7, 5)
  const drive =
    d < 6
      ? 0
      : Math.min(road.slow ? 6 : 16, pace(s), s.bendSpeed ?? 16, Math.sqrt(Math.max(0, d - 5) * 7)) /
        roadLimit(s)
  return { drive: drive * clamp(1 - Math.abs(turn), 0, 1), steer: clamp(turn * gain, -1, 1) }
}

function moveHull(s, input, dt, terrain, command) {
  const { onRoad, blocked, height } = terrain
  const previousZ = s.z
  const previousYaw = s.yaw
  if (input) {
    s.detour = null
    s.checkRoad = 0
  }
  if (has(input, 'engine') && !s.incident) {
    s.engine = !s.engine
    say(s, 'driver', s.engine ? 'Moteur en marche.' : 'Moteur coupé.')
  }
  const ai = input ? null : driveAI(s, terrain)
  if (s.platoon || s.yielding || s.passage) followPlatoon(s, terrain, ai, command, say)
  let { drive = 0, steer = 0 } = input || ai
  const side =
    input?.caution || (drive < 0 || s.speed < 0 || steer ? sweptPerson(s, drive, steer) : undefined)
  if (side || s.clearance) stopForPerson(s, side, say)
  if (side) {
    drive = steer = s.steering = 0
  }
  s.brake = !!side || has(input, 'brake') || !!ai?.brake || (s.brake && !parked(s))
  const road = onRoad(s.x, s.z)
  // Aucune rotation sur place pendant qu'un équipier ou le câble se
  // trouve à l'extérieur. Le frein ne survit pas à la fin de la manœuvre.
  const secured =
    s.interventions && (s.truckFault || (s.hooked && !s.towing) || (s.evacOrder && !s.truckParked))
  if (secured) s.speed = s.steering = 0
  const power = s.engine && !s.incident && !s.brake && !secured
  const traction = Math.min(1, s.systems.tracks + 0.15)
  const powerRatio = Math.min(1, s.systems.engine + 0.1) * traction
  // Le tangage filtré des chenilles donne la pente longitudinale. Garder
  // le frein de stationnement à vitesse nulle, même dans une descente.
  const incline = Math.sin(s.pitch)
  const climb = clamp(1 - 2 * (Math.sign(drive) * incline - 0.12), 0, 1)
  // Remorque sur timon. Effort de traction limité en côte et davantage
  // d'inertie, y compris au freinage dans les descentes.
  const towing = s.towing && !s.recovered
  const load = towing ? 0.58 / (1 + 3 * Math.max(0, Math.sign(drive) * incline)) : 1
  const ch = chassisOf(s)
  const targetSpeed = power
    ? (drive * powerRatio * climb * load * (drive < 0 ? ch.reverse : road ? ch.road : ch.rough)) / 3.6
    : 0
  const braking = !targetSpeed || s.speed * targetSpeed < 0 || Math.abs(targetSpeed) < Math.abs(s.speed)
  // En montagne les précipitations sont des chutes de neige.
  // Ailleurs la pluie détrempe peu à peu le sol, surtout hors de la route empierrée.
  let grip =
    s.mapId === 'cimes'
      ? s.weather !== 'rain'
        ? 1
        : road
          ? 0.79
          : 0.64
      : 1 - (road ? 0.13 : 0.36) * groundWater(s)
  if (!road && s.groundReports) {
    for (const r of Object.values(s.groundReports)) if (distance(s, r.mud) < 7) grip *= r.grip ?? 1
  }
  // En relance, l'adhérence plafonne la force transmise sans réduire
  // une seconde fois la puissance lorsque le moteur est déjà à sa limite.
  const effort =
    (towing ? 0.66 : 1) * (braking ? grip * (s.brake ? brakeEffort(s) : 5.2) : motiveEffort(s, road, grip))
  const gravity = 9.81 * incline * (braking ? Math.sign(s.speed) : -Math.sign(drive))
  const acceleration = clamp(effort + clamp(gravity, -3, 3), 0.7, 10)
  s.speed = approach(s.speed, targetSpeed, acceleration * dt)
  s.steering = approach(s.steering, power ? steer : 0, dt * 5)
  let deltaYaw = s.steering * traction * steeringRate(s.speed) * dt
  s.yaw = angle(s.yaw + deltaYaw)
  const x = s.x + Math.sin(s.yaw) * s.speed * dt,
    z = s.z - Math.cos(s.yaw) * s.speed * dt
  if (hullBlocked(s, x, z)) {
    s.speed = 0
    s.yaw = previousYaw
    s.steering = deltaYaw = 0
  } else if (
    !blocked(x, z, 2.1) &&
    !truckContact(s, terrain, x, z, 3.6) &&
    !fieldBlocked(s, x, z, 2.1) &&
    (!towing || pullTow(s, x, z, terrain))
  ) {
    s.x = x
    s.z = z
    const meters = Math.abs(s.speed * dt)
    s.distance += meters
    // Au rythme des longues traversées, un parcours routier de 10 km
    // use les chenilles de 4,8 %. Le hors-piste exige un suivi plus régulier.
    const wear = road ? 0.0000048 : (0.00018 * (1 + 2 * Math.abs(incline))) / grip
    s.systems.tracks = Math.max(0.25, s.systems.tracks - meters * wear)
    s.systems.engine = Math.max(0.4, s.systems.engine - meters * (road ? 0.0000034 : 0.000017))
  } else {
    if (towing) {
      s.yaw = previousYaw
      s.steering = deltaYaw = 0
    }
    if (Math.abs(s.speed) > 9) breakdown(s, 'engine')
    else if (Math.abs(s.speed) > 2) say(s, 'driver', 'Obstacle. Il faut dégager les chenilles.')
    s.speed = 0
    if (!input && (!s.routeRetry || s.time >= s.routeRetry)) {
      s.detour = detour(s, terrain)
      s.routeRetry = s.time + 2
    }
  }
  const sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw)
  s.trackLeft += s.speed * dt + halfGauge * deltaYaw
  s.trackRight += s.speed * dt - halfGauge * deltaYaw
  followRoad(s, terrain, previousZ, input)
  s.y = height(s.x, s.z)
  // Two pairs of contact points approximate track suspension and side slope.
  const sample = (a, b) => height(s.x + a, s.z + b) - height(s.x - a, s.z - b)
  const pitch = Math.atan2(sample(2.6 * sin, -2.6 * cos), 5.2)
  const roll = Math.atan2(sample(1.5 * cos, 1.5 * sin), 3)
  const travel = Math.abs(s.speed) * (road ? 0.00055 : 0.002)
  const damping = 1 - Math.exp(-dt * 9)
  const run = s.distance - (s.trial?.odometer ?? 0)
  s.pitch += (pitch + travel * Math.sin(run * 0.68) - s.pitch) * damping
  s.roll += (roll + travel * Math.sin(run * 0.94) - s.roll) * damping
}

function loader(s, input, dt) {
  if (s.loading > 0) {
    s.loading = Math.min(1, s.loading + dt / (s.road?.loose ? 4.4 : 2.2))
    if (s.loading === 1) {
      s.round = s.carried
      s.carried = ''
      s.loading = 0
      say(s, 'loader', s.round + ' en place.')
    }
    return
  }
  const take = input ? (has(input, 'he') ? 'HE' : has(input, 'ap') ? 'AP' : '') : prepareRound(s)
  if (take && (s.carried || s.ammo)) {
    if (!s.carried && !isFree(s)) s.ammo--
    s.carried = take
  }
  const load = input ? has(input, 'load') : !s.incident && !s.recoil
  // Mains libres, la même touche arrime ou range la soute.
  if (load && !take && (!input || s.round || !s.ammo || s.road?.active?.kind === 'rut' || s.road?.loose))
    if (stow(s, !!input, say) && input) return
  // L'obus en place retourne dans la soute si le chargeur en tient un autre.
  if (
    load &&
    s.round &&
    s.carried &&
    s.carried !== s.round &&
    !s.recoil &&
    (input || roadTarget(s)?.marked)
  ) {
    say(s, 'loader', (s.round === 'AP' ? 'Perforant' : 'Explosif') + ' extrait. Je charge l’autre.')
    if (!isFree(s)) s.ammo++
    s.round = ''
  }
  if (s.carried && !s.round && load) s.loading = 0.001
  else if (has(input, 'load'))
    say(s, 'loader', s.round ? 'Culasse déjà chargée.' : 'Saisir une munition avant de charger.')
}

// Sur le 04 A, le sélecteur du tireur ne modifie ni l'obus en place
// ni celui déjà engagé dans l'automate. Le cycle survit à la relève.
function automaticLoader(s, input, dt) {
  const selected = has(input, 'he') ? 'HE' : has(input, 'ap') ? 'AP' : s.nextRound
  if (selected !== s.nextRound) {
    s.nextRound = selected
    say(s, 'gunner', 'Prochain cycle • ' + selected + '.')
  }
  if (s.round) return
  if (!s.loading) {
    if (!s.ammo) return
    if (!isFree(s)) s.ammo--
    s.carried = s.nextRound
  }
  s.loading += dt / 1.8
  if (s.loading < 1 - 1e-8) return
  s.round = s.carried
  s.carried = ''
  s.loading = 0
  say(s, 'gunner', 'Automate prêt • ' + s.round + '.')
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

const MISS = -1,
  TRUNK = -2
function fire(s, automatic = false) {
  if (!s.round || s.recoil) {
    say(s, 'gunner', 'En attente du chargement.')
    return
  }
  // Hits on the fictional range are intentionally forgiving. AP rewards
  // a direct hit while HE offers a wider proximity trigger.
  const { height, blocked } = terrainFor(s.mapId)
  const ray = shotDirection(s)
  const point = (d) => ({ x: s.x + ray.x * d, y: s.y + 2.23 + ray.y * d, z: s.z + ray.z * d })
  let range = 650,
    index = MISS
  for (const [i, t] of s.targets.entries()) {
    if (t.active === false || t.down || t.stage !== s.stage) continue
    const d = ray.x * (t.x - s.x) + ray.y * (t.y + 2 - s.y - 2.23) + ray.z * (t.z - s.z)
    if (d < 5 || d > range) continue
    const p = point(d)
    if (Math.hypot(p.x - t.x, p.y - t.y - 2, p.z - t.z) < (s.round === 'HE' ? 4.2 : 2.7)) {
      range = d
      index = i
    }
  }
  // Le tronc couché se vise comme un disque, sans compter dans l'exercice.
  const trunk = roadTarget(s)
  if (Number.isFinite(trunk?.x)) {
    const d = ray.x * (trunk.x - s.x) + ray.y * (trunk.y + 2 - s.y - 2.23) + ray.z * (trunk.z - s.z)
    const p = point(d)
    if (d > 5 && d < range && Math.hypot(p.x - trunk.x, p.y - trunk.y - 2, p.z - trunk.z) < 3) {
      range = d
      index = TRUNK
    }
  }
  for (let d = 5; d < range - 1; d += 1.5) {
    const p = point(d)
    if (p.y <= height(p.x, p.z) || blocked(p.x, p.z, 0)) {
      range = d
      index = MISS
      break
    }
  }
  // Un tir IA ne doit pas épuiser le stock contre un obstacle si le
  // conducteur a choisi une halte masquée par une tente ou un camion.
  if (automatic && index === MISS) {
    if (trunk) return giveUp(s, say)
    if (!s.obstructed) say(s, 'gunner', 'Vue masquée. Conducteur, recentrez le char sur la route.')
    s.obstructed = true
    s.retrySight = s.time + 0.5
    return
  }
  if (s.obstructed) s.obstructed = false
  const impact = point(range)
  s.shot = { id: ++s.shots, ...impact, hit: index !== MISS, round: s.round, time: s.time }
  s.round = ''
  s.recoil = 1
  if (index === TRUNK) treeHit(s, s.shot.round, say)
  else if (index >= 0) {
    s.targets[index].down = true
    if (s.marked === index) s.marked = -1
    s.hits++
    say(s, 'gunner', 'Cible validée.')
  } else say(s, 'gunner', 'Tir manqué.')
}

function aim(s, inputs, dt) {
  s.recoil = Math.max(0, s.recoil - dt * 1.8)
  const input = inputs.gunner
  if (input) {
    if (s.obstructed) s.obstructed = false
    s.turret = angle(s.turret + (input.turn || 0) * dt * TURN_RATE)
    s.elevation = clamp(s.elevation + (input.lift || 0) * dt * LIFT_RATE, -0.31, 0.48)
    if (has(input, 'fire')) fire(s)
  } else {
    if (s.incident || crewOutside(s, inputs)) return
    // Un disque ou un tronc à tirer passe avant la veille.
    const shooting = tracking(s)
    const target = shooting ?? (s.arrived ? undefined : s.road?.watch)
    const { turn, lift } = target ? aimAt(s, target) : { turn: -s.turret, lift: -s.elevation }
    s.turret = angle(s.turret + clamp(turn, -dt * TURN_RATE, dt * TURN_RATE))
    s.elevation = clamp(s.elevation + clamp(lift, -dt * LIFT_RATE, dt * LIFT_RATE), -0.31, 0.48)
    if (
      shooting &&
      !s.holdFire &&
      s.round &&
      !s.recoil &&
      s.time >= (s.retrySight ?? 0) &&
      s.time - s.markTime > 1.3 &&
      (s.crewAI?.gunner?.task === 'track' || s.crewAI?.gunner?.task === 'blocked') &&
      s.time - s.crewAI.gunner.since > 0.45 &&
      Math.hypot(turn, lift) < 0.006
    )
      fire(s, true)
  }
}

export function step(s, inputs, dt) {
  if (s.phase !== 'playing' || !(dt > 0)) return
  const automatic = s.vehicle === 'belierA'
  if (automatic && inputs.loader) {
    inputs = { ...inputs }
    delete inputs.loader
  }
  if (!s.time && inputs.commander && !inputs.driver) s.hold = true
  if (s.commanderPresent && !inputs.commander && !isFree(s)) s.hold = false
  s.commanderPresent = !!inputs.commander
  s.time += dt
  crewOrders(s, inputs, say)

  if (has(inputs.commander, 'hatch')) s.hatchOpen = !s.hatchOpen
  stepAccess(s, inputs, dt, say)
  crewBriefing(s, inputs, say)
  const command = (key) =>
    inputs.commander ? has(inputs.commander, key) : Object.values(inputs).some((input) => has(input, key))
  if (command('order') && (!s.hold || !s.departure?.blocked)) {
    s.hold = !s.hold
    say(s, 'commander', s.hold ? 'Conducteur, halte.' : 'Conducteur, en route pour ' + s.goal.label + '.')
    if (s.hold && !inputs.driver) priorityCall(s, say, 'driver', 'Halte reçue. Je freine.')
  }
  const terrain = terrainFor(s.mapId)
  if (isFree(s) && !s.floodExercise) requestStop(s, inputs, terrain, say)
  if (s.departure?.blocked) s.hold = true
  if (!s.floodExercise && command('branch')) switchRoad(s, terrain, say)
  const waiting = s.floodExercise && (!s.stage || s.time < s.releaseAt)
  const locked = accessLocked(s) || waiting
  if (locked) s.speed = s.steering = 0
  moveHull(s, locked ? { actions: ['brake'] } : cabinDriver(s, inputs.driver), dt, terrain, command)
  if (s.operation === 'escorte') advanceConvoy(s, terrain, dt, say)
  updateRoad(s, inputs, terrain, dt, say)
  updateWatch(s, inputs, terrain, aimAt, dt, say)
  guideDriver(s, inputs, say, terrain)
  if (!automatic) loader(s, inputs.loader, dt)
  if (s.operation !== 'iris') animateTargets(s)
  // Le tireur a quitté son poste. Laisser le centrage se terminer après
  // reprise d'une ancienne sauvegarde et l'automate finir son cycle.
  const stations = s.truckFault && s.inspectorTime > 0 ? {} : inputs
  aim(s, stations, dt)
  if (automatic) automaticLoader(s, stations.gunner, dt)
  updateMission(s, inputs, dt)
  watchHatch(s, inputs)
  syncCrew(s, inputs)
  crewReport(s, inputs, say, terrain)
  if (!s.floodExercise) s.objective = objective(s)
}
