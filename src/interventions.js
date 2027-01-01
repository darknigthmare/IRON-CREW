// Exercice solo Aurore. Les décisions, positions extérieures et horloges
// font partie de la partie, indépendamment de la scène et du poste occupé.
import { convoyReady, truckPose } from './convoy.js'
import { terrainFor } from './terrain.js'
import { halfGauge } from './suspension.js'
import { seats } from './seats.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp = (x) => Math.max(0, Math.min(1, x))
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const parked = (s) => Math.abs(s.speed) < 0.3
const delay = { digue: 12, bac: 32 }
const teams = ['Iris', 'Atlas']

export function interventionState(terrain, waitingTeam) {
  const site = terrain.route[3]
  return {
    interventions: true,
    truckFault: false,
    truckDuty: null,
    inspectorTime: 0,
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
      if (!s.truckFault || s.inspection || s.inspectorTime) return []
      return [
        action('human', 'Inspecter le capot · tireur en surveillance'),
        action('ai', 'Envoyer le tireur · surveiller par la trappe'),
      ].filter((a) => a.id !== s.truckDuty)
    case 'crossing':
      if (s.crossing) return []
      return [
        action('digue', 'Reconnaître « ' + terrainFor(s.mapId).branches[0].name + ' » · 12 s'),
        action('bac', 'Appeler le bac · piste principale · 32 s'),
      ]
    case 'evacuation':
      if (s.evacOrder) return []
      return teams
        .filter((team) => !s.priorityTeam || team === s.priorityTeam)
        .map((team) =>
          action(
            team,
            team === 'Iris' ? 'Iris · deux mécaniciens isolés' : 'Atlas · deux secouristes coupés de la base',
          ),
        )
    default:
      return []
  }
}

export function issueIntervention(s, id) {
  if (!interventionActions(s).some((a) => a.id === id)) return false
  if (s.goal.task === 'truck') s.truckDuty = id
  else if (s.goal.task === 'crossing') {
    s.crossing = id
    s.branch = id === 'digue'
    s.branchActive = s.branch && !!terrainFor(s.mapId).branchAt(s.z)
  } else s.evacOrder = id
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
  if (!s.interventions || !walker || s.incident || s.phase !== 'playing') return null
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
  if (s.inspection === null) s.inspection = s.time
  else if (s.time - s.inspection >= 2 && s.repairStart === null) s.repairStart = s.time
  return true
}

export function fieldAction(s, walker) {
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

// L'inspecteur IA suit le même parcours que le joueur et doit satisfaire
// au même test de proximité. Il revient après le contrôle de pression.
export function inspectorPose(s) {
  const a = { x: s.x - 2.6, z: s.z + 1 },
    b = hoodPoint(s)
  const t = clamp(s.inspectorTime / 9)
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    yaw:
      Math.atan2(b.x - a.x, b.z - a.z) +
      (s.repairStart !== null && s.time - s.repairStart >= 4 ? Math.PI : 0),
    walking: t < 1,
  }
}

// Le portique et le contrôle de passage emploient le même axe de chaussée.
export function bridgeSite(terrain, alternate = false) {
  const b = terrain.branches[0],
    z = (b.start + b.end) / 2
  const at = alternate ? terrain.alternateX : terrain.roadX
  return { x: at(z), z, yaw: Math.atan2(at(z - 1) - at(z + 1), 2) }
}

export function fieldBlocked(s, x, z, radius = 0.35) {
  if (!s.interventions) return false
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
    if (task === 'hitch') return 'Se placer au fanion, face au sud'
    if (task === 'hangar') return 'Remorquer le blindé à l’intérieur du hangar'
    if (task === 'semaphore' && !s.passedBridge)
      return s.crossing === 'bac' ? 'Franchir le pont sur le bac' : 'Suivre la voie de détournement'
    return
  }
  if (!convoyReady(s) && !s.evacuated) return
  switch (task) {
    case 'truck':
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
      if (s.evacuated) return 'Aurore rejoint son aire de stationnement'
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
    if (s.goal.task === 'semaphore')
      return 'Au poste chef, maintenir deux secondes les feux du mât dans les jumelles puis transmettre.'
    if (s.goal.task === 'hitch')
      return 'Anneau jaune à l’avant du blindé, sur le bas-côté est. Appuyer sur R à pied.'
    if (s.goal.task === 'truck' && s.truckDuty === 'human')
      return 'Rejoindre l’avant du camion à pied. R pour diagnostiquer puis resserrer.'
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
    if (inputs.gunner) {
      say(s, 'radio', 'Le tireur doit être libre. Reprenez le poste chef.')
      return false
    }
    const returning = s.repairStart !== null && s.time - s.repairStart >= 4
    if (returning) s.inspectorTime = Math.max(0, s.inspectorTime - dt)
    else if (inputs.commander && s.hatch > 0.96 && !inputs.commander.outside) {
      s.inspectorTime = Math.min(9, s.inspectorTime + dt)
      if (s.inspectorTime === 9) inspect(s, inspectorPose(s))
    }
    if (s.inspectorTime) return false
  }
  if (s.repairStart === null || s.time - s.repairStart < 4) return false
  s.truckFault = false
  s.repairs++
  say(s, 'radio', 'Pression rétablie. Le moteur d’Aurore redémarre.')
  return true
}

export function updateIntervention(s, inputs, dt, say) {
  const { task } = s.goal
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
      return truckRepair(s, inputs, dt, say)
    case 'crossing':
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
      if (!s.boarding) say(s, 'commander', s.evacOrder + ' à bord. Deux places disponibles.')
      s.boarding = Math.min(1, s.boarding + dt / 12)
      if (s.boarding === 1 && !s.evacuated) {
        s.evacuated = s.evacOrder
        s.waitingTeam = teams.find((t) => t !== s.evacuated)
        say(s, 'radio', s.waitingTeam + ' attendra la prochaine rotation. Aurore gagne le refuge.')
      }
      return s.truckParked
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
  if (s.operation !== 'escorte' || s.mapId !== 'delta' || s.interventions !== true) return false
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
  if ((s.towing && !s.hooked) || s.recovered || (s.truckParked && !s.evacuated)) return false
  const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
  return (
    range(s.inspectorTime, 0, 9) &&
    range(s.delay, 0, delay[s.crossing] ?? 0) &&
    range(s.scan, 0, 1) &&
    range(s.boarding, 0, 1) &&
    range(s.parking, 0, 1) &&
    range(s.truckOffset, -8, 0) &&
    [s.towX, s.towZ, s.towYaw, s.towTrackLeft, s.towTrackRight].every(Number.isFinite)
  )
}
