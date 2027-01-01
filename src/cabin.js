import { assignKeeper, relayAction } from './crew-coordination.js'
// Les messages de cabine sont des intentions. Seul l'état du véhicule décide
// des droits du poste, des réponses et de la position des observations.
import { rolesFor } from './crew-roles.js'
import { PROFILES } from './crew-profiles.js'
import { terrainFor } from './terrain.js'
import { bridgeSite } from './interventions.js'

export const stations = { driver: 'Conduite', gunner: 'Tireur', loader: 'Chargeur', commander: 'Chef' }
const aboard = (s, role) => !s.walkers?.[role] && !s.access?.crossings?.[role]
const clean = (v, limit) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f<>\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
        .slice(0, limit)
    : ''
const nameOf = (role, name) => clean(name, 24) || PROFILES[role].name
const moving = (s) => Math.abs(s.speed) >= 0.8

export function stationIssue(s, role, input) {
  if (s.walkers?.[role] || input?.outside) return 'à pied'
  if (s.access?.crossings?.[role]) return 'embarquement en cours'
  if (s.access?.steps?.[role] > 0) return 'marchepied déployé'
  if (s.access?.lids?.[role] > 0 && role !== 'commander') return 'trappe ouverte'
  if (role === 'commander' && (s.hatchOpen || s.hatch > 0.02)) return 'trappe ouverte'
  if (role === 'gunner' && s.truckFault && s.inspectorTime > 0) return 'inspection du camion'
  if (role === 'loader' && s.loading > 0) return 'chargement en cours'
  if (role === 'driver' && s.incident) return 'intervention en cours'
}

function newCall(s, inputs) {
  s.cabinCall = { at: s.time, seats: {} }
  for (const role of rolesFor(s.vehicle)) {
    const human = !!inputs[role]
    // L'appel transmis par le chef vaut présence au pupitre pour lui seul.
    const initiator = role === 'commander' && inputs.commander?.actions?.includes('rollCall')
    s.cabinCall.seats[role] = { human, confirmed: !human || !!initiator, requested: s.time }
    if (initiator) s.cabinCall.seats[role].pressed = s.time
  }
}

function updateSeats(s, inputs) {
  for (const role of rolesFor(s.vehicle)) {
    const p = s.cabinCall.seats[role]
    if (!p) continue
    const input = inputs[role]
    const human = !!input
    if (p.human !== human) {
      p.confirmed = !human
      p.requested = s.time
      p.human = human
    }
    if (!aboard(s, role) || input?.outside) p.confirmed = !human
    p.lit = p.confirmed && !stationIssue(s, role, input)
  }
}

export function tickCabin(s, inputs, ask) {
  if (ask) newCall(s, inputs)
  if (s.cabinCall) updateSeats(s, inputs)
  const w = s.wheel
  if (w) {
    // Un nouveau conducteur ne bénéficie jamais du consentement du précédent.
    if (
      w.phase === 'accepted' &&
      (!inputs.driver ||
        !aboard(s, 'driver') ||
        inputs.driver.outside ||
        (inputs.driver.observer && w.name !== nameOf('driver', inputs.driver.observer)))
    ) {
      s.wheel = { phase: 'ai', at: s.time, reason: 'absent' }
    }
    if ((w.phase === 'offered' || w.phase === 'accepted') && s.time - w.at > 45)
      s.wheel = { phase: 'ai', at: s.time, reason: 'expired' }
    s.wheel.onFoot =
      Object.values(inputs).some((input) => input?.outside) || !!Object.keys(s.walkers || {}).length
    // Les leviers doivent d'abord repasser au neutre. Un axe déjà tiré
    // avant l'accord ne peut pas déclencher une prise involontaire.
    if (s.wheel.phase === 'accepted' && !s.wheel.onFoot) {
      const axes = Math.max(Math.abs(inputs.driver.drive || 0), Math.abs(inputs.driver.steer || 0))
      if (axes < 0.06) s.wheel.neutral = true
      else if (s.wheel.neutral && axes > 0.2) s.wheel = { phase: 'manual', at: s.time }
    }
  }
  const drill = s.silentDrill
  if (!drill?.active) return
  if (drill.stage === 'braking' && Math.abs(s.speed) < 0.04) {
    drill.stage = 'stopped'
    drill.stoppedAt = s.time
    drill.metres = Math.max(0, s.distance - drill.start)
  }
  if (drill.stage === 'green' && moving(s)) {
    drill.stage = 'complete'
    drill.active = false
    drill.end = s.time
    drill.lastMuted = s.messageId
  }
}

const braking = { actions: ['brake'], drive: 0, steer: 0 }
export function cabinDriver(s, input) {
  const drill = s.silentDrill
  if (drill?.active && (drill.stage === 'braking' || drill.stage === 'stopped')) return braking
  if (s.cabinCall && (s.cabinCall.requireOrder || s.departure?.blocked) && s.hold) return braking
  // Un observateur assis conserve le frein d'urgence pendant le relais.
  if (s.wheel && s.wheel.phase !== 'manual') {
    if (s.wheel.onFoot || input?.outside || input?.actions?.includes('brake')) return braking
    return undefined
  }
  return input
}

function driving(s, role, action, crew) {
  if (s.guide && (action === 'offer' || action === 'release'))
    return 'Libérez le guide avant de préparer une relève.'
  const phase = s.wheel?.phase
  if (action === 'release' && role === 'driver' && (!phase || phase === 'manual')) {
    if (moving(s) && !s.departure?.blocked && s.mode === 'training') s.hold = false
    s.wheel = { phase: 'ai', at: s.time }
    return
  }
  if (action === 'offer' && (role === 'commander' || !crew.commander)) {
    if (crew.driver && (!phase || phase === 'manual'))
      return 'Le conducteur doit d’abord confier les leviers au pilote IA.'
    if (phase === 'accepted' || phase === 'offered') return 'Une relève est déjà en cours.'
    s.wheel = { phase: 'offered', at: s.time }
    return
  }
  if (role !== 'driver') return 'Seul le conducteur peut prendre les leviers.'
  if (
    ((action === 'accept' || action === 'decline') && phase === 'offered') ||
    (action === 'decline' && phase === 'accepted')
  ) {
    s.wheel =
      action === 'accept'
        ? { phase: 'accepted', at: s.time, name: nameOf(role, crew.driver) }
        : { phase: 'ai', reason: 'declined', at: s.time }
    return
  }
  if (action === 'take' && phase === 'accepted' && s.wheel.name === nameOf(role, crew.driver)) {
    s.wheel = { phase: 'manual', at: s.time }
    return
  }
  return 'Cette étape de la relève n’est plus disponible.'
}

function silence(s, action) {
  if (s.mode !== 'training' || s.workshop || (action === 'launch' && (s.drill || s.incident || s.guide)))
    return 'Disponible au terrain d’essai, hors intervention et guidage.'
  const drill = s.silentDrill
  if (action === 'launch' && !drill?.active) {
    s.silentDrill = { active: true, stage: 'running', at: s.time }
    return
  }
  if (!drill?.active) return 'Lancez l’exercice de panne d’interphone sur la carte.'
  if (action === 'cancel') {
    drill.active = false
    drill.stage = 'cancelled'
    drill.lastMuted = s.messageId
  } else if (action === 'signal' && drill.stage === 'running') {
    if (!moving(s)) return 'Prenez un peu de vitesse avant le geste d’arrêt.'
    Object.assign(drill, {
      stage: 'braking',
      signalAt: s.time,
      start: s.distance,
      initial: Math.abs(s.speed),
    })
    s.lastInstruction = { text: 'Main levée · arrêt sans interphone', time: s.time }
  } else if (action === 'signal' && drill.stage === 'stopped') {
    if (s.departure?.blocked || s.cabinCall?.requireOrder)
      return 'Terminez le contrôle des postes avant de repartir.'
    drill.stage = 'green'
    drill.greenAt = s.time
    s.hold = false
    s.lastInstruction = { text: 'Voyant vert · reprise', time: s.time }
  } else return 'Attendez l’arrêt complet puis le voyant de reprise.'
}

// Le dessin est géoréférencé au mètre. Les coordonnées restent dans les
// limites de la feuille, indépendamment de la résolution et du zoom.
export const maxStrokes = 12,
  maxPoints = 32
function pencil(s, role, msg, crew) {
  if (msg.action === 'erase') {
    const i = s.sketch?.findLastIndex((line) => line.role === role) ?? -1
    if (i < 0) return 'Aucun trait de votre poste à effacer.'
    s.sketch.splice(i, 1)
    return
  }
  if (!Array.isArray(msg.points) || msg.points.length < 2 || msg.points.length > maxPoints)
    return 'Tracé hors format.'
  const { minX, maxX, minZ, maxZ } = terrainFor(s.mapId).bounds
  const path = []
  for (const pt of msg.points) {
    if (!Array.isArray(pt) || pt.length !== 2) return 'Point non reconnu.'
    const [x, z] = pt
    if (!Number.isFinite(x) || !Number.isFinite(z) || x < minX || x > maxX || z < minZ || z > maxZ)
      return 'Trait hors carte.'
    if (path.length === 0 || Math.round(x) !== path.at(-1)[0] || Math.round(z) !== path.at(-1)[1])
      path.push([Math.round(x), Math.round(z)])
  }
  if (path.length < 2) return 'Allongez le trait sur la carte.'
  s.sketch ??= []
  s.sketch.push({
    role,
    name: nameOf(role, crew[role]),
    time: s.time,
    points: path,
    label: clean(msg.label, 24),
  })
  if (s.sketch.length > maxStrokes) s.sketch.shift()
}

// Même ligne de vue pour le fanion, les portiques et les relevés manuels.
export function seesPoint(s, terrain, point, look = 0, role = 'commander') {
  const dx = point.x - s.x,
    dz = point.z - s.z
  const d = Math.hypot(dx, dz)
  if (
    d >
    (s.night || s.trial?.weather === 'night'
      ? 135
      : s.weather === 'rain'
        ? 250
        : s.weather === 'dusk'
          ? 345
          : 430)
  )
    return false
  const yaw = s.yaw + (role === 'driver' ? 0 : (s.turret ?? 0)) + look
  if (d > 6 && Math.cos(Math.atan2(dx, -dz) - yaw) < 0.48) return false
  const start = s.y + (role === 'driver' ? 1.5 : role === 'commander' ? 2.97 + s.hatch * 0.715 : 2.28)
  const end = terrain.height(point.x, point.z) + 2.2
  for (let m = 4; m < d - 2; m += 3) {
    const t = m / d,
      x = s.x + dx * t,
      z = s.z + dz * t
    if (terrain.height(x, z) > start + (end - start) * t || terrain.blocked(x, z, 0)) return false
  }
  return true
}

export function note(s, role, name, point, kind, label) {
  s.notes ??= []
  // Un seul relevé par repère et par observateur. Les tours successifs
  // conservent les autres points du trajet sans remplir le carnet à 2 Hz.
  const key = nameOf(role, name)
  if (
    s.notes.some(
      (n) =>
        n.kind === kind &&
        n.x === point.x &&
        n.z === point.z &&
        n.name === key &&
        n.role === role &&
        n.stage === s.stage,
    )
  )
    return
  const bearing = (Math.round((Math.atan2(point.x - s.x, s.z - point.z) * 180) / Math.PI) + 360) % 360
  s.notes.push({
    ...(s.keeper ? { keeper: s.keeper } : {}),
    name: key,
    role,
    kind,
    label,
    x: point.x,
    z: point.z,
    bearing,
    time: s.time,
    stage: s.stage,
  })
  if (s.notes.length > 24) s.notes.shift()
}

export function sights(s, terrain, role, name, look, visible) {
  if (visible) note(s, role, name, s.goal, 'flag', s.goal.label)
  if (!s.interventions || !terrain.branches?.length) return visible
  let barrier = false
  for (const alternate of [false, true]) {
    if (alternate ? s.crossing === 'digue' && s.delay >= 12 : s.crossing === 'bac' && s.delay >= 32) continue
    const site = bridgeSite(terrain, alternate)
    if (Math.hypot(site.x - s.x, site.z - s.z) > 380 || !seesPoint(s, terrain, site, look, role)) continue
    note(s, role, name, site, 'barrier', alternate ? 'Barrière de la digue' : 'Barrière du pont')
    barrier = true
  }
  return visible || barrier
}

export function cabinAction(s, role, msg, crew) {
  if (
    !rolesFor(s.vehicle).includes(role) ||
    s.phase !== 'playing' ||
    s.workshop ||
    !aboard(s, role) ||
    !crew?.[role] ||
    !msg ||
    (s.duel && (s.duel.status !== 'racing' || s.duel.eliminated))
  )
    return 'Action indisponible à ce poste.'
  const { action } = msg
  const captain = role === 'commander' || !crew.commander
  if (action === 'keeper') return assignKeeper(s, role, msg.target)
  if (['breakMic', 'testMic', 'relayHand', 'fixMic'].includes(action)) return relayAction(s, role, msg)
  if (action === 'launch' && s.micFault) return 'Réparez le micro avant cet exercice.'
  if (action === 'draw' || action === 'erase') return pencil(s, role, msg, crew)
  if (action === 'look') {
    if (s.keeper && s.keeper !== role && role !== 'commander') return 'Le carnet est confié à un autre poste.'
    if (!Number.isFinite(msg.look) || Math.abs(msg.look) > Math.PI) return 'Direction de regard invalide.'
    const t = terrainFor(s.mapId)
    const look = role === 'gunner' ? 0 : msg.look
    if (!sights(s, t, role, crew[role], look, seesPoint(s, t, s.goal, look, role)))
      return 'Aucun fanion ni portique en vue.'
    return
  }
  if (action === 'confirm' || action === 'recall') {
    if (!s.cabinCall) return 'Lancez l’appel des postes avec I.'
    const target = action === 'confirm' ? role : msg.target
    if (!rolesFor(s.vehicle).includes(target)) return 'Poste absent de ce véhicule.'
    const seat = s.cabinCall.seats[target]
    if (action === 'confirm') {
      const issue = stationIssue(s, role)
      if (issue) return 'Confirmation impossible · ' + issue + '.'
      Object.assign(seat, { confirmed: true, human: true, lit: true, pressed: s.time })
    } else {
      if (!captain || !crew[target]) return 'Le chef peut rappeler un membre présent.'
      Object.assign(seat, { confirmed: false, human: true, lit: false, requested: s.time, recalled: true })
      s.lastInstruction = { text: 'Rappel · ' + stations[target], time: s.time }
    }
    return
  }
  if (['release', 'offer', 'accept', 'take', 'decline'].includes(action))
    return driving(s, role, action, crew)
  if (captain && ['launch', 'signal', 'cancel'].includes(action)) return silence(s, action)
  return 'Commande réservée au chef de char.'
}
