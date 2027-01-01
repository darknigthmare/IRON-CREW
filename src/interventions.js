import { shareLamp, veilleBlocked } from './veille.js'
import {
  bridgeSite,
  floodState,
  floodTick,
  floodAction,
  floodBlocked,
  floodOrder,
  validFlood,
} from './relief.js'
import { trolleyBlocked, trolleyAction } from './trolley.js'
import { rearStep, railGrip, ramp, refugeSite, unloadTime, landingTime, pairedWalk } from './passengers.js'
import { avoidTraffic, advanceCart, serviceCart, cartContact } from './inspection-traffic.js'
// Exercice solo Aurore. Les décisions, positions extérieures et horloges
// font partie de la partie, indépendamment de la scène et du poste occupé.
import { convoyReady, truckPose } from './convoy.js'
import { terrainFor } from './terrain.js'
import { halfGauge } from './suspension.js'
import { walkingFeet } from './footwork.js'
import { seats } from './seats.js'
import { ladderBase, routes } from './access.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp = (x) => Math.max(0, Math.min(1, x))
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const parked = (s) => Math.abs(s.speed) < 0.3
const delay = { digue: 12, bac: 32 }
const teams = ['Iris', 'Atlas']

export function interventionState(terrain, waitingTeam, flood) {
  const site = terrain.route[3]
  return {
    interventions: true,
    ...(flood === true && terrain.id === 'delta' ? floodState() : {}),
    truckFault: false,
    truckDuty: null,
    inspectorTime: 0,
    inspectorActive: false,
    inspectorShift: 0,
    inspectorExtra: 0,
    inspectorSidestep: 0,
    inspectorBlocked: null,
    inspectorWork: 0,
    inspectorTurn: 0,
    recallAt: null,
    cartTime: 0,
    cartZ: null,
    inspection: null,
    repairStart: null,
    crossing: null,
    delay: 0,
    passedBridge: false,
    signal: null,
    truckOffset: 0,
    truckParked: false,
    parking: 0,
    boarding: 0,
    seating: 0,
    evacOrder: null,
    priorityTeam: teams.includes(waitingTeam) ? waitingTeam : null,
    evacuated: null,
    waitingTeam: null,
    towX: site.x + 7.5,
    towZ: site.z - 17,
    towYaw: Math.PI,
    towTrackLeft: 0,
    towTrackRight: 0,
    hooked: false,
    towing: false,
    recovered: false,
  }
}

function ready(s) {
  return (
    s.interventions &&
    s.phase === 'playing' &&
    !s.incident &&
    s.arrived &&
    parked(s) &&
    (convoyReady(s) || s.evacuated)
  )
}

export function interventionActions(s) {
  if (!ready(s)) return []
  const action = (id, label) => ({ id, label })
  switch (s.goal.task) {
    case 'truck':
      if (s.flood)
        return s.duty
          ? []
          : [
              action('beacons', 'Bélier au balisage · Aurore transporte le relais'),
              action('transport', 'Bélier chargé du relais · Aurore au balisage'),
            ]
      if (s.truckDuty === 'ai' && s.inspectorTime > 0 && s.repairStart === null && s.recallAt == null)
        return [action('recall', 'Rappeler Lina à son poste')]
      if (!s.truckFault || s.inspection !== null || s.inspectorTime) return []
      return [
        action('human', 'Inspecter le capot · tireur en surveillance'),
        action('ai', 'Envoyer le tireur · surveiller par la trappe'),
      ].filter((a) => a.id !== s.truckDuty)
    case 'crossing':
      if (s.crossing) return []
      if (s.flood)
        return s.stakes === 2 && s.transportReady
          ? [action('bac', 'Confirmer les deux feux et appeler le bac · 32 s')]
          : []
      return [
        action('digue', 'Reconnaître « ' + terrainFor(s.mapId).branches[0].name + ' » · 12 s'),
        action('bac', 'Appeler le bac · piste principale · 32 s'),
      ]
    case 'evacuation':
      if (s.evacOrder)
        return s.assistPassenger && !s.refugeDone
          ? [action('delegate', 'Confier la suite de l’accompagnement au chauffeur')]
          : []
      const choices = teams
        .filter((team) => !s.priorityTeam || team === s.priorityTeam)
        .map((team) =>
          action(
            team,
            team === 'Iris' ? 'Iris · deux mécaniciens isolés' : 'Atlas · deux secouristes coupés de la base',
          ),
        )
      if (!s.flood) return choices
      return choices.flatMap(({ id, label }) => [
        action('aid' + id, label + ' · accompagner à pied'),
        action(id, id + ' · accompagnement par les secouristes'),
      ])
    default:
      return []
  }
}

export function issueIntervention(s, id) {
  if (!interventionActions(s).some((a) => a.id === id)) return false
  if (s.goal.task === 'truck') {
    if (s.flood) s.duty = id
    else if (id === 'recall') {
      s.recallAt = s.inspectorTime
      s.inspectorTurn = s.inspectorTime <= accessEnd ? 1 : 0
      s.inspectorBlocked = null
      s.inspectorSidestep = 0
    } else {
      s.truckDuty = id
      if (id === 'ai' && s.truckZ - s.z > 12) s.cartZ ??= (s.z + s.truckZ) * 0.5
    }
  } else if (s.goal.task === 'crossing') {
    s.crossing = id
    s.branch = id === 'digue'
    s.branchActive = s.branch && !!terrainFor(s.mapId).branchAt(s.z)
  } else if (id === 'delegate') s.assistPassenger = false
  else {
    if (s.flood) s.assistPassenger = id.startsWith('aid')
    s.evacOrder = s.assistPassenger ? id.slice(3) : id
  }
  return true
}

export function hoodPoint(s) {
  const t = truckPose(s)
  return { x: t.x + 3.95 * Math.sin(t.yaw), z: t.z - 3.95 * Math.cos(t.yaw) }
}

export function ringPoint(s) {
  return { x: s.towX + 3.6 * Math.sin(s.towYaw), z: s.towZ - 3.6 * Math.cos(s.towYaw) }
}

function underRepair(s) {
  return s.goal.task === 'truck' && s.truckFault && s.truckDuty === 'human'
}

export function fieldHint(s, walker) {
  if (s.operation === 'veille') return shareLamp(s, walker, false)
  if (s.workshop) return trolleyAction(s, walker, false)
  if (!s.interventions || !walker || s.incident || s.phase !== 'playing') return null
  if (s.flood && s.goal.task === 'evacuation' && s.evacuated) return refugeAction(s, walker, false)
  if (s.flood && s.goal.task === 'crossing') return floodAction(s, walker, false)
  if (s.goal.task === 'truck' && s.truckFault && !s.truckDuty)
    return 'Chef · M pour répartir les tâches avant de descendre.'
  const to = (point, name, action) => {
    const d = distance(point, walker)
    return d > 1.65 ? name + ' · ' + Math.ceil(d) + ' m' : 'R · ' + action
  }
  if (underRepair(s)) {
    if (s.repairStart !== null) return 'Contrôle en cours. Remontez à bord.'
    return to(
      hoodPoint(s),
      'Capot avant d’Aurore',
      s.inspection === null ? 'inspecter le capot' : 'resserrer le collier de durite',
    )
  }
  if (s.goal.task === 'hitch') {
    if (s.hooked) return 'Remontez à bord pour tendre le câble.'
    return to(ringPoint(s), 'Anneau jaune du blindé en panne', 'accrocher le câble')
  }
  return null
}

function inspect(s, walker) {
  if (!(distance(hoodPoint(s), walker) <= 1.65)) return false
  if (s.inspection === null) s.inspection = s.time - (s.inspectorWork || 0)
  else if (s.time - s.inspection >= 2 && s.repairStart === null) s.repairStart = s.time
  s.inspectorWork = Math.min(2, s.time - s.inspection)
  return true
}

export function fieldAction(s, walker) {
  if (s.operation === 'veille') return shareLamp(s, walker, true)
  if (s.workshop) return trolleyAction(s, walker, true)
  if (s.flood && s.goal.task === 'evacuation' && s.evacuated && walker && ready(s))
    return refugeAction(s, walker, true)
  if (s.flood && s.goal.task === 'crossing' && ready(s)) return floodAction(s, walker, true)
  const hint = fieldHint(s, walker)
  if (!hint || !ready(s) || !(underRepair(s) || s.goal.task === 'hitch')) return hint
  if (underRepair(s)) {
    if (s.repairStart !== null || !inspect(s, walker)) return hint
    if (s.repairStart !== null) return 'Collier resserré. Contrôle de pression en cours.'
    return 'Durite desserrée. Après deux secondes, R pour resserrer le collier.'
  }
  if (s.hooked || !(distance(ringPoint(s), walker) <= 1.65)) return hint
  s.hooked = true
  return 'Anneau verrouillé. Remontez dans le Bélier pour actionner le treuil.'
}

// Repère de la caisse. X vers le flanc droit, Z vers l'arrière.
function beside(vehicle, x, z) {
  const c = Math.cos(vehicle.yaw),
    d = Math.sin(vehicle.yaw)
  return { x: vehicle.x + c * x - d * z, z: vehicle.z + d * x + c * z }
}

// L'horloge de chaque trajet suit sa longueur réelle, y compris au retour.
// La direction de regard anticipe les changements de cap sur un demi-pas.
function path(points) {
  let length = 0
  for (let i = 0; i < points.length; i++) {
    if (i) length += distance(points[i - 1], points[i])
    points[i].at = length
  }
  return points
}

function sample(points, at) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (at > b.at || b.at === a.at) continue
    const t = clamp((at - a.at) / (b.at - a.at))
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
  }
  return points.at(-1)
}

function walkingPose(points, fraction) {
  const stride = points.at(-1).at * clamp(fraction)
  const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
  let yaw = heading(points[0], points[1])
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1]
    const halfTurn = Math.min(0.7, (a.at - points[i - 1].at) / 2, (b.at - a.at) / 2)
    const t = clamp(0.5 + (stride - a.at) / (2 * halfTurn))
    yaw += angle(heading(a, b) - yaw) * t
    if (t < 1) break
  }
  return { ...sample(points, stride), stride, yaw, motion: 'walk' }
}

// Les semelles se rejoignent avant un changement d'appui. Le compteur
// repart du chemin réellement parcouru, même après pause ou rembobinage.
function walk(p, length, travelled = p.stride) {
  const t = clamp(Math.min(travelled, length - travelled) / 0.55)
  p.walkWeight = t * t * (3 - 2 * t)
  p.feet = walkingFeet(p.stride).map(({ offset, height, roll }) => ({
    offset: offset * p.walkWeight,
    height: height * p.walkWeight,
    roll: roll * p.walkWeight,
  }))
  return p
}

// Sortie aux poignées du tireur. Si le camion est du côté opposé,
// contourner les coins de la caisse avant de se présenter face au capot.
function inspectorPath(s) {
  const truck = truckPose(s)
  const approach = beside(truck, 0, -5.25)
  const dx = approach.x - s.x,
    dz = approach.z - s.z
  const side = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw)
  const rear = dz * Math.cos(s.yaw) - dx * Math.sin(s.yaw)
  const points = [beside(s, ladderBase * routes.gunner[0], routes.gunner[1])]
  if (side < 2.52) {
    const end = rear < 0 ? -4.24 : 4.24
    points.push(beside(s, 2.52, end))
    if (Math.abs(rear) < 4.24) points.push(beside(s, -2.52, end))
  }
  points.push(approach, hoodPoint(s))
  return path(points)
}

// Les trois premières unités de l'horloge servent à franchir la trappe.
// La séquence extérieure prend le relais au pied des prises du tireur.
const accessEnd = 3,
  firstStep = 3.35
export function inspectorAccess(s) {
  return s.truckFault && s.inspectorTime > 0 && s.inspectorTime <= accessEnd
    ? s.inspectorTime / accessEnd
    : null
}

export function inspectorPose(s) {
  const points = inspectorPath(s)
  const p = walkingPose(points, (s.inspectorTime - firstStep) / (9 - firstStep))
  const pressure = s.repairStart === null ? 0 : s.time - s.repairStart
  const recalled = s.recallAt != null
  const returning = pressure >= 4 || (recalled && s.inspectorTurn >= 1)
  const active = !s.incident && s.phase === 'playing' && (s.inspectorActive ?? s.hatch > 0.96)
  const travelling = active && s.inspectorTime > firstStep && s.inspectorTime < 9 && (!recalled || returning)
  p.walking = travelling && s.inspectorBlocked !== 'wait'
  if (!p.walking) p.motion = 'idle'
  const travelled = p.stride,
    length = points.at(-1).at
  const far = length * clamp(((s.recallAt ?? 9) - firstStep) / (9 - firstStep))
  if (returning) p.stride = 2 * far - p.stride
  p.x += s.inspectorShift || 0
  p.stride += s.inspectorExtra || 0
  p.yaw += Math.PI * (recalled ? clamp((s.inspectorTurn - 0.25) / 0.75) : clamp(pressure - 3))
  const pivot = clamp((s.inspectorTime - accessEnd) / (firstStep - accessEnd))
  const startYaw = -Math.PI / 2 - s.yaw
  p.yaw = startYaw + angle(p.yaw - startYaw) * pivot
  // À hauteur de radiateur, la clé reste en main seulement pendant le
  // serrage. La posture accroupie de réparation des chenilles est trop basse.
  if (
    active &&
    s.inspectorTime === 9 &&
    s.inspection !== null &&
    s.repairStart === null &&
    (!recalled || s.inspectorTurn < 0.25)
  ) {
    p.tool = 'wrench'
    p.reach = clamp((s.time - s.inspection) / 0.28) * (recalled ? 1 - 4 * s.inspectorTurn : 1)
    p.service = { target: { x: 0.165, y: 1.36, z: -0.64 }, support: { x: -0.22, y: 1.48, z: -0.64 } }
    p.lean = 0.1 * p.reach
  }
  walk(p, length, travelled)
  if (s.inspectorSidestep && p.walking) {
    for (const [i, f] of p.feet.entries()) {
      f.spread = (i ? 1 : -1) * s.inspectorSidestep * f.offset * 0.62
      f.offset = 0
    }
  }
  return p
}

// Les deux voyageurs se tiennent par l'avant-bras jusqu'à la porte.
// À pied, le joueur leur offre son aide puis règle leur allure. S’il
// s'éloigne, ils s'arrêtent ensemble. Aurore peut aussi assurer le relais.
export function refugePath(s, truck = truckPose(s), site = terrainFor(s.mapId).route[4]) {
  const door = refugeSite(site)
  const start = beside(truck, 0, ramp.start)
  const turn = beside(truck, 0, ramp.start + 1.48)
  const x = door.x + 4.18
  // L'approche varie avec le point de stationnement. Lorsque le camion est
  // déjà devant la porte, on évite deux coudes consécutifs sur quelques cm.
  return path([
    start,
    turn,
    ...(Math.abs(turn.z - door.z) > 1.3
      ? [
          { x, z: turn.z },
          { x, z: door.z },
        ]
      : []),
    { x: door.x + 0.79, z: door.z },
  ])
}

export function refugePoint(s) {
  const truck = truckPose(s)
  if (!truck || !s.truckParked || s.refugeDone) return
  if (s.gateTime == null) return beside(truck, 1.51, 3.8)
  const points = refugePath(s, truck)
  return sample(points, s.refugeDistance || 0)
}

function walkingPair(s, i, truck, site) {
  const points = refugePath(s, truck, site)
  const length = points.at(-1).at
  const side = (i < 2 ? -1 : 1) * (i % 2 ? -1 : 1)
  const p = walkingPose(points, (s.refugeDistance || 0) / length)
  p.x -= Math.cos(p.yaw) * side * ramp.side
  p.z += Math.sin(p.yaw) * side * ramp.side
  const effort = s.refugeWaiting ? 0 : Math.min(p.stride, length - p.stride)
  walk(p, length, effort)
  if (!p.walkWeight) p.motion = 'idle'
  p.crouch = 0.045
  p.lean = 0.12
  const pair = pairedWalk(side, 1.035, clamp((length - p.stride) / 0.85))
  // La main libre quitte la rampe en gagnant le chemin.
  const outer = pair.holds[side > 0 ? 1 : 0]
  outer.x *= 1 - 0.4 * clamp(p.stride)
  outer.y -= 0.29 * clamp(p.stride)
  return Object.assign(p, pair)
}

function refugeAction(s, walker, act) {
  if (s.refugeDone) return 'Les deux voyageurs sont au refuge. Remontez à bord.'
  if (!s.assistPassenger) return 'Les secouristes accompagnent les voyageurs au refuge.'
  if (!s.truckParked || s.truckSpeed || s.time - s.stopTime < 3)
    return 'Attendez le freinage complet et le lever des voyageurs.'
  const p = refugePoint(s)
  if (!p) return
  const near = walker && distance(walker, p) <= 1.67
  if (s.gateTime == null) {
    if (!near) return 'Rejoignez le verrou jaune à l’arrière droit d’Aurore.'
    if (!act) return 'R · abaisser le hayon'
    const truck = truckPose(s)
    if (
      Math.abs((walker.x - truck.x) * Math.cos(truck.yaw) + (walker.z - truck.z) * Math.sin(truck.yaw)) < 1.48
    )
      return 'Faites un pas sur le côté pour libérer la rampe.'
    s.gateTime = s.time
    return 'Hayon déverrouillé. Attendez les voyageurs au pied de la rampe.'
  }
  if (landingTime(s) < unloadTime) return 'Descente en cours. Laissez le passage libre.'
  if (!s.refugeJoined) {
    if (!near) return 'Rejoignez les deux voyageurs au pied de la rampe.'
    if (!act) return 'R · proposer le bras et accompagner le binôme'
    s.refugeJoined = true
    s.refugeDistance = 0
    return 'Restez à leur côté jusqu’à la porte du refuge.'
  }
  return s.refugeWaiting
    ? 'Le binôme attend. Rapprochez-vous pour repartir.'
    : 'Accompagnez les deux voyageurs au refuge.'
}

function unload(s, inputs, dt, say) {
  const walker = Object.values(inputs).find((input) => input?.outside)?.walker
  if (s.refugeDone) return !Object.values(inputs).some((input) => input?.outside)
  if (s.truckSpeed || s.time - s.stopTime < 3) return false
  if (s.gateTime == null) {
    if (s.assistPassenger) {
      if (!s.refugeCall) {
        say(s, 'radio', 'Ici Aurore. Rejoignez-moi à pied au verrou jaune du hayon.')
        s.refugeCall = true
      }
      return false
    }
    s.gateTime = s.time
  }
  if (landingTime(s) < unloadTime) return false
  if (!s.refugeJoined) {
    if (s.assistPassenger) return false
    s.refugeJoined = true
    s.refugeDistance = 0
  }
  const route = refugePath(s)
  const pathEnd = route.at(-1).at
  const p = sample(route, s.refugeDistance)
  const wait = !!s.assistPassenger && (!walker || distance(walker, p) > 3.15)
  if (wait && !s.refugeWaiting) say(s, 'radio', 'Attendez, on ne vous suit plus.')
  s.refugeWaiting = wait
  if (wait) return false
  s.refugeDistance = Math.min(pathEnd, s.refugeDistance + dt * 0.84)
  if (s.refugeDistance > pathEnd - 3.1) s.refugeDoor = clamp((s.refugeDistance - pathEnd + 3.1) / 1.26)
  if (s.refugeDistance === pathEnd) {
    s.refugeDone = true
    say(s, 'radio', 'Les deux voyageurs sont au chaud. Retour au Bélier.')
  }
  return false
}

function validUnloading(s) {
  const flags = ['assistPassenger', 'refugeCall', 'refugeJoined', 'refugeDone', 'refugeWaiting']
  if (flags.some((k) => s[k] !== undefined && typeof s[k] !== 'boolean')) return false
  if (s.assistPassenger && (!s.flood || !s.evacOrder)) return false
  if (
    s.gateTime != null &&
    (!Number.isFinite(s.gateTime) ||
      !s.flood ||
      !s.truckParked ||
      !s.dispatched ||
      s.truckSpeed !== 0 ||
      s.gateTime < s.stopTime ||
      s.gateTime > s.time)
  )
    return false
  if (s.refugeDoor != null && (!Number.isFinite(s.refugeDoor) || s.refugeDoor < 0 || s.refugeDoor > 1))
    return false
  if (!s.refugeJoined) return !(s.refugeDistance || s.refugeDone || s.refugeDoor)
  if (landingTime(s) < unloadTime || !Number.isFinite(s.refugeDistance) || s.refugeDistance < 0) return false
  const length = refugePath(s).at(-1).at
  return s.refugeDistance <= length && (!s.refugeDone || s.refugeDistance === length)
}

// Deux départs espacés de deux secondes. Les marchepieds et les appuis
// sont exprimés dans le même repère que le hayon.
export { rearStep }
export function evacueePose(s, i, truck = truckPose(s), site = terrainFor(s.mapId).route[4]) {
  const team = teams[Math.floor(i / 2)],
    k = i < 2 ? -1 : 1,
    slot = i % 2
  const selected = (s.evacuated ?? s.evacOrder) === team
  const elapsed = selected ? s.boarding * 12 - slot * 2 : 0
  if (selected && s.flood && truck) {
    if (s.refugeJoined) return walkingPair(s, i, truck, site)
    if (s.evacuated || s.boarding >= 0.6) return null
    const start = { x: site.x + k * (11 + slot * 1.35), z: site.z + 24 + slot * 1.15 }
    const approach = beside(truck, k * (slot ? 1 : -1) * ramp.side, ramp.start)
    // Le premier rejoint le côté opposé avant l'arrivée de l'aidant.
    const holding = beside(truck, k * (slot ? 1 : -1) * ramp.side, ramp.start + 1.2 + slot * 0.88)
    const points = path([
      start,
      beside(truck, k * (3.5 + slot * 1.35), ramp.start + 1.2 + slot * 0.88),
      holding,
      approach,
    ])
    const elapsed = 20 * s.boarding
    const segment = elapsed < 7.8 ? 0 : elapsed < 10.1 ? 1 : 2
    const times = [0, 7.8, 10.1, 11.7]
    const fraction = clamp((elapsed - times[segment]) / (times[segment + 1] - times[segment]))
    const stride = points[segment].at + (points[segment + 1].at - points[segment].at) * fraction
    const p = walkingPose(points, stride / points.at(-1).at)
    const turn = clamp((elapsed - 10.96) / 0.72)
    p.yaw += angle(Math.PI - truck.yaw - p.yaw) * turn
    p.lean = 0.12 * turn
    p.crouch = 0.045 * turn
    p.reach = turn
    const side = k * (slot ? -1 : 1)
    p.holds = [-1, 1].map((d) =>
      d === side
        ? { x: side * (ramp.side - 0.026), y: 1.045, z: -0.084 }
        : { x: d * 0.48, y: 1.05, z: -0.19 },
    )
    p.clasp = { side, point: p.holds[side > 0 ? 1 : 0], weight: turn }
    return walk(p, points.at(-1).at)
  }
  // Comparer les secondes entières de la rotation. Avec 1,17 - 0,17 le
  // deuxième passager pouvait rester indéfiniment accroché au pare-chocs.
  if (selected && (s.evacuated || s.boarding >= 1 || elapsed >= 10)) return null
  const start = { x: site.x + k * (11 + slot * 1.35), z: site.z + 24 + slot * 1.15 }
  if (elapsed <= 0 || !truck)
    return { ...start, yaw: (-k * Math.PI) / 2, motion: slot ? 'idle' : 'forward', stride: 0 }
  const { start: back, depth, height, count } = rearStep
  const approach = beside(truck, k * 0.52, back)
  const pathToTruck = path([start, beside(truck, k * 2.7, back), approach])
  const p = walkingPose(pathToTruck, elapsed / 8)
  const standingYaw = (-k * Math.PI) / 2
  p.yaw = standingYaw + angle(p.yaw - standingYaw) * clamp(elapsed / 0.4)
  const turn = clamp((elapsed - 7.57) / 0.43)
  p.yaw += angle(Math.PI - truck.yaw - p.yaw) * turn
  if (elapsed < 8) return walk(p, pathToTruck.at(-1).at)
  // Poser chaque pied sur son échelon avant de lever le suivant.
  const phase = ((elapsed - 8) * count) / 2,
    step = Math.floor(phase),
    u = phase - step
  const feet = [0, 1].map((foot) => {
    const support = step - ((step + foot) % 2)
    const a = Math.max(0, support),
      b = Math.min(count, support + 2)
    const t = support === step ? 0 : u * u * (3 - 2 * u)
    return { level: a + (b - a) * t, lift: 0.14 * Math.sin(Math.PI * t) }
  })
  const level = (feet[0].level + feet[1].level) / 2
  return {
    ...p,
    ...beside(truck, k * 0.52, back - depth * level),
    motion: 'idle',
    elevation: height * level,
    ...railGrip(k, level),
    lean: 0.17 * clamp(phase),
    crouch: 0.13 * Math.abs(feet[0].level - feet[1].level),
    feet: feet.map((f) => ({
      offset: (level - f.level) * depth,
      height: (f.level - level) * height + f.lift,
    })),
  }
}

export { bridgeSite }

export function fieldBlocked(s, x, z, radius = 0.35) {
  if (s.operation === 'veille') return veilleBlocked(s, x, z, radius)
  if (s.workshop) return trolleyBlocked(s, x, z, radius)
  if (!s.interventions) return false
  if (floodBlocked(s, x, z, radius)) return true
  if (s.flood) {
    if (s.gateTime != null && s.truckParked) {
      const t = truckPose(s)
      const dx = x - t.x,
        dz = z - t.z,
        sin = Math.sin(t.yaw),
        cos = Math.cos(t.yaw)
      const back = dz * cos - dx * sin
      if (
        back > ramp.end - radius &&
        back < ramp.start + radius &&
        Math.abs(dx * cos + dz * sin) < 1.055 + radius
      )
        return true
    }
    const refuge = refugeSite(terrainFor(s.mapId).route[4])
    if (Math.abs(x - refuge.x) < 2.06 + radius && Math.abs(z - refuge.z) < 3.9 + radius) return true
  }
  if (cartContact(serviceCart(s), x, z, radius)) return true
  if (!s.towing || radius < 1) {
    const dx = x - s.towX,
      dz = z - s.towZ
    const a = Math.sin(s.towYaw),
      b = Math.cos(s.towYaw)
    if (Math.abs(dx * b + dz * a) < 1.65 + radius && Math.abs(dz * b - dx * a) < 3.15 + radius) return true
  }
  const t = terrainFor(s.mapId)
  const b = t.branches[0]
  if (Math.abs(z - (b.start + b.end) / 2) > 13 + radius) return false
  for (const alternate of [false, true]) {
    if (s.crossing && s.delay >= delay[s.crossing] && alternate === (s.crossing === 'digue')) continue
    const p = bridgeSite(t, alternate)
    const a = Math.sin(p.yaw),
      c = Math.cos(p.yaw)
    const dx = x - p.x,
      dz = z - p.z
    if (Math.abs(dx * c + dz * a) < 7 + radius && Math.abs(dz * c - dx * a) < 2 + radius) return true
  }
  return false
}

const arm = 3.2,
  reach = 6.6
export function towPivot(x, z, yaw) {
  return { x: x - arm * Math.sin(yaw), z: z + arm * Math.cos(yaw) }
}

// Contrainte de timon, avec pivot arrière. L'angle de la remorque dépend
// de la trajectoire, et non de la seule orientation du tracteur.
function moveTrailer(s, x, z, yaw) {
  const turn = angle(yaw - s.towYaw)
  const heading = s.towYaw + turn / 2
  const forward = (x - s.towX) * Math.sin(heading) - (z - s.towZ) * Math.cos(heading)
  s.towTrackLeft += forward + turn * halfGauge
  s.towTrackRight += forward - turn * halfGauge
  s.towX = x
  s.towZ = z
  s.towYaw = yaw
}

export function pullTow(s, x, z, terrain) {
  const pin = towPivot(x, z, s.yaw)
  const yaw = Math.atan2(pin.x - s.towX, s.towZ - pin.z)
  if (Math.abs(angle(yaw - s.yaw)) > 1.3) return false
  const tx = pin.x - reach * Math.sin(yaw),
    tz = pin.z + reach * Math.cos(yaw)
  if (terrain.blocked(tx, tz, 2.1) || fieldBlocked(s, tx, tz, 2.1)) return false
  moveTrailer(s, tx, tz, yaw)
  return true
}

function winch(s, dt) {
  const x = s.x - (arm + reach) * Math.sin(s.yaw),
    z = s.z + (arm + reach) * Math.cos(s.yaw)
  const t = Math.min(1, (1.3 * dt) / Math.max(0.001, Math.hypot(x - s.towX, z - s.towZ)))
  moveTrailer(s, s.towX + (x - s.towX) * t, s.towZ + (z - s.towZ) * t, s.towYaw + angle(s.yaw - s.towYaw) * t)
  s.towing = t === 1
}

export function interventionArrival(s, d) {
  if (!parked(s)) return false
  if (s.flood && s.goal.task === 'evacuation') return d < 12 && Math.abs(s.x - s.goal.x) < 3
  if (s.goal.task === 'hitch') return d < 9 && Math.cos(s.yaw) < -0.8
  if (s.goal.task === 'hangar') return s.towing && d < 8 && s.towZ > 808 && Math.abs(s.towX) < 7
  return d < 18
}

export function semaphore(terrain) {
  const p = terrain.route[1],
    x = p.x + 24,
    z = p.z - 103
  return { x, z, y: terrain.height(x, z) + 13 }
}

// La nappe et le rayon de visibilité partagent l'horloge du simulateur.
// La même éclaircie est donc disponible en reprise et en relecture.
export function signalMist(s) {
  if (!s.interventions || s.goal.task !== 'semaphore' || !s.arrived) return 0
  return 0.024 * clamp(2.4 * Math.cos((s.atStop * Math.PI) / 10) - 1)
}

// Transformer le signal dans le repère du siège comme la caméra YXZ de
// la tourelle, y compris le roulis et le tangage du terrain.
export function signalBearing(s, terrain = terrainFor(s.mapId)) {
  const p = semaphore(terrain)
  const turn = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
  let x = p.x - s.x,
    y = p.y - s.y,
    z = p.z - s.z
  ;[x, z] = turn(x, z, -s.yaw)
  ;[y, z] = turn(y, z, -s.pitch)
  ;[x, y] = turn(x, y, -s.roll)
  ;[x, z] = turn(x, z, -s.turret)
  x -= seats.commander.x
  y -= seats.commander.y + 0.715
  z -= seats.commander.z
  return { yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }
}

export function signalVisible(s, view, terrain = terrainFor(s.mapId)) {
  if (!view || s.hatch < 0.96 || !s.arrived) return false
  const p = semaphore(terrain),
    d = distance(s, p)
  if (d > 150 || signalMist(s) * d > 1.15) return false
  const a = signalBearing(s, terrain)
  if (!(Math.hypot(angle(view.yaw - a.yaw), view.pitch - a.pitch) < 0.047)) return false
  const y = s.y + seats.commander.y + 0.715
  for (let r = 1; r < d; r += 1) {
    const u = r / d
    const x = s.x + (p.x - s.x) * u,
      z = s.z + (p.z - s.z) * u
    if (terrain.height(x, z) > y + (p.y - y) * u) return false
  }
  return true
}

export function interventionObjective(s) {
  if (!s.interventions) return
  const task = s.goal.task
  if (!s.arrived) {
    if (s.flood && task === 'evacuation') return 'Pompage · s’arrêter dans l’axe, à moins de 12 m du fanion'
    if (task === 'hitch') return 'Se placer au fanion, face au sud'
    if (task === 'hangar') return 'Remorquer le blindé à l’intérieur du hangar'
    if (task === 'semaphore' && !s.passedBridge)
      return s.crossing === 'bac' ? 'Franchir le pont sur le bac' : 'Suivre la voie de détournement'
    return
  }
  if (!convoyReady(s) && !s.evacuated) return
  if (s.flood && !s.crossing) return floodOrder(s)
  switch (task) {
    case 'truck':
      if (s.inspectorBlocked === 'wait') return 'Lina attend le passage libre'
      if (s.recallAt != null) return 'Rappel de Lina · retour à la trappe'
      if (!s.truckDuty) return 'M · répartir inspection et surveillance'
      if (s.repairStart !== null) return 'Contrôle de pression et retour à bord'
      if (s.truckDuty === 'ai')
        return s.hatch < 0.96
          ? 'Chef · F pour surveiller par la trappe'
          : 'Inspection du camion · maintenir la surveillance'
      return 'E · descendre et intervenir au capot d’Aurore'
    case 'crossing':
      return s.crossing
        ? (s.crossing === 'bac' ? 'Arrivée du bac' : 'Reconnaissance') +
            ' · ' +
            Math.ceil(delay[s.crossing] - s.delay) +
            ' s'
        : 'Pont fermé · M pour choisir le passage'
    case 'semaphore':
      if (!s.passedBridge) return 'Repasser par la voie autorisée'
      if (s.scan === 1) return 'Signal ' + s.signal + ' · Espace pour transmettre'
      if (s.hatch < 0.96) return 'Chef · F pour ouvrir la trappe'
      if (signalMist(s) > 0.01) return 'Brouillard · attendre une éclaircie'
      return 'V · viser le sémaphore au nord-est · ' + Math.floor(s.scan * 100) + ' %'
    case 'evacuation':
      if (s.flood && s.truckParked) return refugeAction(s, null, false)
      if (s.evacuated)
        return s.truckParked
          ? 'Arrêt au refuge · les passagers se lèvent'
          : 'Aurore rejoint son aire de stationnement'
      if (s.boarding === 1) return 'Installation sous la bâche · ' + (s.seating >= 1 ? '1' : '0') + '/2'
      return s.evacOrder
        ? 'Embarquement de ' + s.evacOrder + ' · ' + Math.floor(s.boarding * 100) + ' %'
        : 'Deux places · M pour désigner l’équipe'
    case 'hitch':
      return s.hooked ? 'Remonter à bord · treuil en cours' : 'E · descendre et relier le blindé au treuil'
    case 'hangar':
      return 'Immobiliser l’attelage dans le hangar'
  }
}

export function interventionHint(s, role) {
  if (!s.interventions) return
  if (s.arrived && (convoyReady(s) || s.evacuated)) {
    if (s.flood && !s.crossing) return floodOrder(s)
    if (s.goal.task === 'semaphore')
      return 'Au poste chef, maintenir deux secondes les feux du mât dans les jumelles puis transmettre.'
    if (s.goal.task === 'hitch')
      return 'Anneau jaune à l’avant du blindé, sur le bas-côté est. Appuyer sur R à pied.'
    if (s.goal.task === 'truck' && s.truckDuty === 'human')
      return 'Rejoindre l’avant du camion à pied. R pour diagnostiquer puis resserrer.'
    if (s.goal.task === 'truck' && s.recallAt != null) return 'Gardez la voie libre pour le retour du tireur.'
    if (s.goal.task === 'truck' && s.inspectorTime > 0 && s.repairStart === null)
      return 'Gardez la trappe ouverte pour surveiller. M pour rappeler Lina.'
    if (s.goal.task === 'truck')
      return s.truckDuty === 'ai'
        ? 'Restez au poste chef, trappe ouverte, pendant que le tireur travaille.'
        : 'Le tireur peut surveiller les abords ou aller réparer le camion.'
    if (s.goal.task === 'crossing')
      return 'La digue est plus longue. Le bac prend plus de temps à se mettre en place.'
    if (s.goal.task === 'evacuation')
      return s.priorityTeam
        ? 'Priorité à ' + s.priorityTeam + ' pour cette rotation.'
        : 'La seconde équipe aura la priorité à la rotation suivante.'
    if (s.goal.task === 'hangar') return 'Maintenir les deux véhicules dans le hangar pendant trois secondes.'
  }
  if (s.towing && !s.hold)
    return 'Charge lourde. Entrer dans le hangar au sud, jusqu’au fond. V pour contrôler l’arrière au poste pilote.'
  if (role === 'driver' && s.goal.task === 'hitch') return 'Face au sud, s’arrêter à moins de 9 m du fanion.'
}

function truckRepair(s, inputs, dt, say) {
  if (!s.truckFault) {
    s.truckFault = true
    say(s, 'radio', 'Aurore à l’arrêt. Surchauffe. Chef, répartissez les rôles sur la carte.')
  }
  if (s.truckDuty === 'ai') {
    // Sans tireur humain la visée revient naturellement dans l'axe.
    // Ne jamais ouvrir l'accès pendant cette rotation.
    const aligned = Math.abs(s.turret) < 1e-6 && Math.abs(s.elevation) < 1e-6 && !s.recoil
    const recalled = s.recallAt != null
    s.inspectorActive =
      aligned &&
      !inputs.gunner &&
      (recalled || (!!inputs.commander && !inputs.commander.outside && s.hatch > 0.96))
    if (!s.inspectorActive) {
      if (inputs.gunner) say(s, 'radio', 'Le tireur doit être libre. Reprenez le poste chef.')
      // Ne pas comptabiliser la suspension de surveillance dans les deux
      // secondes de travail. Le contrôle de pression est autonome.
      if (s.inspection !== null && s.repairStart === null) s.inspection = Math.min(s.time, s.inspection + dt)
      return false
    }
    if (recalled && s.inspectorTurn < 1) {
      if (!s.inspectorTurn)
        say(
          s,
          'gunner',
          s.inspection !== null ? 'Je range la clé et je reviens.' : 'Reçu, je reviens à la trappe.',
        )
      s.inspectorTurn = Math.min(1, s.inspectorTurn + dt / 1.15)
      return false
    }
    const returning = recalled || (s.repairStart !== null && s.time - s.repairStart >= 4)
    if (returning || s.inspectorTime < 9) {
      const access = returning ? s.inspectorTime <= accessEnd : s.inspectorTime < accessEnd
      const points = inspectorPath(s)
      const length = points.at(-1).at
      if (!access && s.inspectorTime >= firstStep) {
        const at = length * clamp((s.inspectorTime - firstStep) / (9 - firstStep))
        const probes = [0, 0.36, 0.72, 1.08, 1.44].map((d) => sample(points, at + (returning ? -d : d)))
        const action = avoidTraffic(s, inputs, dt, probes)
        if (action !== s.inspectorBlocked) {
          if (action === 'wait') say(s, 'gunner', 'Passage occupé. J’attends ici.')
          if (action === 'bypass' && s.inspectorExtra <= 1.4 * dt)
            say(s, 'gunner', 'Je contourne l’obstacle.')
          s.inspectorBlocked = action
        }
        if (action !== 'go') return false
      }
      const rate = access ? accessEnd / 8 : Math.min((9 - firstStep) / 9, ((9 - firstStep) * 2.35) / length)
      s.inspectorTime = returning
        ? Math.max(0, s.inspectorTime - dt * rate)
        : Math.min(9, s.inspectorTime + dt * rate)
    }
    if (s.inspectorTime === 9 && s.repairStart === null) inspect(s, inspectorPose(s))
    if (s.inspectorTime) return false
    s.inspectorActive = false
    if (recalled) {
      const remaining =
        s.inspection === null ? 'Inspection du capot à faire.' : 'Durite repérée, serrage à terminer.'
      say(s, 'gunner', 'Lina à son poste. ' + remaining)
      Object.assign(s, {
        truckDuty: null,
        inspection: null,
        recallAt: null,
        inspectorTurn: 0,
        inspectorExtra: 0,
        inspectorShift: 0,
        inspectorSidestep: 0,
        inspectorBlocked: null,
      })
      return false
    }
  }
  if (s.repairStart === null || s.time - s.repairStart < 4) return false
  s.truckFault = false
  s.repairs++
  say(s, 'radio', 'Pression rétablie. Le moteur d’Aurore redémarre.')
  return true
}

export function updateIntervention(s, inputs, dt, say) {
  const { task } = s.goal
  if (s.flood) floodTick(s, dt, say)
  if (s.cartZ != null && s.cartTime < 11)
    advanceCart(s, inputs, dt, s.inspectorTime > firstStep ? inspectorPose(s) : null)
  if (task === 'semaphore' && !s.passedBridge) {
    const p = bridgeSite(terrainFor(s.mapId), s.crossing === 'digue')
    if (distance(s, p) < 9) s.passedBridge = true
  }
  if (!ready(s)) {
    if (task === 'semaphore' && s.scan !== 1) s.scan = 0
    return false
  }
  switch (task) {
    case 'truck':
      if (s.flood) {
        if (!s.duty && s.atStop <= dt)
          say(s, 'radio', 'Relève du convoi. Qui transporte le relais ? Ouvrez la carte.')
        return !!s.duty
      }
      return truckRepair(s, inputs, dt, say)
    case 'crossing':
      if (s.flood && s.duty === 'beacons' && !s.transportReady) {
        s.transportReady = true
        say(s, 'radio', 'Relais livré sur le socle bleu. À vous de poser les deux feux.')
      }
      if (s.flood && (!s.crossing || Object.values(inputs).some((input) => input?.outside))) return false
      if (!s.crossing) {
        if (s.atStop <= dt)
          say(s, 'radio', 'Pont impraticable. Faites reconnaître la voie bis ou demandez le bac.')
        return false
      }
      if (!s.delay)
        say(
          s,
          'commander',
          s.crossing === 'digue'
            ? 'Patrouille, vérifiez l’itinéraire de secours.'
            : 'Poste fluvial, envoyez le bac pour deux véhicules.',
        )
      s.delay = Math.min(delay[s.crossing], s.delay + dt)
      if (s.delay < delay[s.crossing]) return false
      say(
        s,
        'radio',
        s.crossing === 'digue'
          ? 'Patrouille au rapport. Voie bis dégagée.'
          : 'Bac en place. Engagez la piste principale.',
      )
      return true
    case 'semaphore': {
      if (!s.passedBridge) return false
      const chief = inputs.commander
      if (s.scan < 1) {
        s.scan =
          chief && !chief.outside && signalVisible(s, chief.binoculars) ? Math.min(1, s.scan + dt / 2) : 0
        if (s.scan === 1) {
          s.signal = s.crossing === 'bac' ? 'vert double' : 'ambre'
          say(s, 'commander', 'Signal ' + s.signal + ' acquis. Espace pour transmettre.')
        }
        return false
      }
      if (chief?.outside || !chief?.actions?.includes('mark')) return false
      s.reports++
      say(s, 'commander', 'Signal ' + s.signal + ' transmis. Route ouverte jusqu’au poste avancé.')
      return true
    }
    case 'evacuation':
      if (!s.evacOrder) return false
      if (!s.boarding)
        say(
          s,
          'commander',
          s.flood
            ? 'Rampe déployée. Restez côte à côte, aidez votre collègue.'
            : s.evacOrder + ' à bord. Deux places disponibles.',
        )
      s.boarding = Math.min(1, s.boarding + dt / (s.flood ? 20 : 12))
      if (s.boarding === 1 && !s.evacuated) {
        s.seating = Math.min(3, (s.seating || 0) + dt)
        if (s.seating < 3) return false
        s.evacuated = s.evacOrder
        s.waitingTeam = teams.find((t) => t !== s.evacuated)
        say(s, 'radio', s.waitingTeam + ' attendra la prochaine rotation. Aurore gagne le refuge.')
      }
      if (!s.truckParked) return false
      return !s.flood || unload(s, inputs, dt, say)
    case 'hitch':
      if (!s.hooked || Object.values(inputs).some((input) => input?.outside)) return false
      winch(s, dt)
      if (s.towing) {
        // La préférence pour les fourches du nord peut avoir changé depuis
        // l'aller. Réserver la bonne voie au retour avec le blindé en charge.
        s.branch = s.crossing === 'digue'
        say(s, 'driver', 'Attelage tendu. Puissance réduite en côte, je freine plus tôt.')
      }
      return s.towing
    case 'hangar':
      if (s.atStop < 3) return false
      s.recovered = true
      s.towing = false
      return true
  }
}

// Les horloges négatives et les équipes inconnues peuvent bloquer une
// rotation. Valider les données d'une sauvegarde avant de rebâtir la route.
export function validInterventionSave(s) {
  if (!validFlood(s)) return false
  if (
    s.stopTime != null &&
    (!Number.isFinite(s.stopTime) || s.stopTime < 0 || s.stopTime > s.time || !s.truckParked)
  )
    return false
  if (s.flood && s.truckParked && s.stopTime == null) return false
  if (s.operation !== 'escorte' || s.mapId !== 'delta' || s.interventions !== true) return false
  if (!validUnloading(s)) return false
  if (![null, 'digue', 'bac'].includes(s.crossing) || ![null, 'ai', 'human'].includes(s.truckDuty))
    return false
  if (![null, 'ambre', 'vert double'].includes(s.signal)) return false
  if (
    ![s.waitingTeam, s.evacuated, s.priorityTeam, s.evacOrder].every((t) => t === null || teams.includes(t))
  )
    return false
  if (
    (s.waitingTeam === null) !== (s.evacuated === null) ||
    (s.evacuated && (s.evacuated === s.waitingTeam || s.evacuated !== s.evacOrder))
  )
    return false
  if (s.priorityTeam && s.evacOrder && s.priorityTeam !== s.evacOrder) return false
  for (const time of [s.inspection, s.repairStart])
    if (time !== null && (!Number.isFinite(time) || time < 0 || time > s.time)) return false
  if (s.repairStart !== null && (s.inspection === null || s.inspection > s.repairStart)) return false
  if (s.seating > 0 && s.boarding !== 1) return false
  if ((s.towing && !s.hooked) || s.recovered || (s.truckParked && !s.evacuated)) return false
  const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
  return (
    range(s.inspectorTime, 0, 9) &&
    range(s.inspectorShift ?? 0, -7.2, 7.2) &&
    range(s.inspectorTurn ?? 0, 0, 1) &&
    range(s.inspectorWork ?? 0, 0, 2) &&
    range(s.inspectorExtra ?? 0, 0, 10000) &&
    range(s.cartTime ?? 0, 0, 11) &&
    range(s.cartZ ?? 730, 700, 780) &&
    [0, 1, -1].includes(s.inspectorSidestep ?? 0) &&
    [null, 'wait', 'go', 'bypass'].includes(s.inspectorBlocked ?? null) &&
    (s.recallAt == null || (s.truckDuty === 'ai' && s.truckFault && range(s.recallAt, s.inspectorTime, 9))) &&
    range(s.delay, 0, delay[s.crossing] ?? 0) &&
    range(s.scan, 0, 1) &&
    range(s.boarding, 0, 1) &&
    range(s.seating ?? 0, 0, 3) &&
    range(s.parking, 0, 1) &&
    range(s.truckOffset, -8, 0) &&
    [s.towX, s.towZ, s.towYaw, s.towTrackLeft, s.towTrackRight].every(Number.isFinite)
  )
}
