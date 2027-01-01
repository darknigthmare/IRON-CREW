import { stepRelief, reliefWork } from './delta-platoon.js'
import { surveyGround, exchangeSurvey } from './relief.js'
import { say } from './mission-flow.js'
import { terrainFor } from './terrain.js'
import { truckContact } from './convoy.js'
import { nearby } from './workshop.js'
import { onHull } from './hulls.js'
import { advanceGait } from './footwork.js'
import { step } from './sim.js'
import { beginCrossing, crossingTime, stepTime, routes } from './access.js'

// Seuls les éléments visibles de l'autre char sont diffusés. Il ne faut
// surtout pas cloner l'état complet qui contiendrait à son tour le peloton.
function exterior(room) {
  const {
    x,
    y,
    z,
    yaw,
    pitch,
    roll,
    speed,
    turret,
    elevation,
    hatch,
    recoil,
    steering,
    engine,
    trackLeft,
    trackRight,
    vehicle,
    livery,
    walkers,
  } = room.state
  return {
    x,
    y,
    z,
    yaw,
    pitch,
    roll,
    speed,
    turret,
    elevation,
    hatch,
    recoil,
    steering,
    engine,
    trackLeft,
    trackRight,
    vehicle,
    livery,
    walkers,
    access: room.state.access ?? null,
    ...(room.state.incident && room.state.repair && room.state.walkers[room.state.repairer]
      ? {
          incident: true,
          repairer: room.state.repairer,
          repair: room.state.repair,
          fault: room.state.fault,
        }
      : {}),
    players: room.crew.size,
    bridgePriority: room.state.bridgePass ? 'pass' : room.state.bridgeWait ? 'wait' : null,
  }
}

export function startPlatoon(match) {
  const { A, B } = match
  B.state.x += 6
  B.state.z -= 26
  B.state.y = terrainFor(B.state.mapId).height(B.state.x, B.state.z)
  B.state.livery = A.state.livery === 'olive' ? 'sable' : 'olive'
  A.state.platoon = { team: 'A', other: exterior(B) }
  B.state.platoon = { team: 'B', other: exterior(A) }
}

export function tickPlatoon(match, a, b, dt) {
  const { A, B } = match
  // Le deuxième déplacement consulte la première pose déjà validée.
  // Même en face à face, les deux caisses ne peuvent occuper le même espace.
  if (A.state.floodExercise) stepRelief(match, dt)
  exchangeSurvey(A.state, B.state, say)
  if (dt) step(A.state, a, dt)
  B.state.platoon.other = exterior(A)
  if (dt) step(B.state, b, dt)
  A.state.platoon.other = exterior(B)
}

function clear(s, terrain, x, z, walker) {
  const other = s.platoon?.other
  if (
    terrain.blocked(x, z, 0.35) ||
    truckContact(s, terrain, x, z, 0.35) ||
    onHull(s, x, z) ||
    (other && onHull(other, x, z))
  )
    return false
  for (const group of other ? [s.walkers, other.walkers] : [s.walkers]) {
    for (const w of Object.values(group ?? {})) {
      if (w !== walker && Math.hypot(w.x - x, w.z - z) < 0.69) return false
    }
  }
  return true
}

// E pendant la remontée. La date de départ réfléchie conserve le pied
// d'appui, la trappe et la pose de parc sans rejouer le premier barreau.
// Seul le serveur choisit le point de retour à partir du trajet initial.
export function retreat(s, role) {
  const c = s.access?.crossings?.[role]
  if (!c || c.exit || s.phase !== 'playing') return 'Aucune montée à interrompre.'
  const { climb } = crossingTime(c, s.time)
  const rungs = role === 'driver' ? 5 : role === 'commander' ? 8 : 6
  if (climb >= rungs * stepTime) return 'Déjà sur le toit. Terminez le passage de la trappe.'
  const [u, v] = c.path[0]
  const x = s.x + u * Math.cos(s.yaw) - v * Math.sin(s.yaw)
  const z = s.z + u * Math.sin(s.yaw) + v * Math.cos(s.yaw)
  if (!clear(s, terrainFor(s.mapId), x, z)) return 'Appui de retour occupé. La montée continue.'
  c.start = 2 * s.time - c.start - c.duration
  c.exit = true
  c.returning = true
  const walker = {
    x,
    z,
    yaw: c.yaw,
    heading: c.yaw,
    stride: 0,
    steps: 0,
    stepLength: 0.62,
    tool: null,
    working: false,
    motion: 'idle',
  }
  if (s.walkers) s.walkers[role] = walker
  return walker
}

export function transfer(s, role, exit, animated = false) {
  if (s.access?.crossings?.[role]) return 'Passage de trappe en cours. Attendez la fin du mouvement.'
  if (s.phase !== 'playing' || (s.duel && (s.duel.status !== 'racing' || s.duel.eliminated)))
    return 'Transfert de poste indisponible.'
  if (Math.abs(s.speed) > 0.3) return 'Immobilisez le véhicule avant le transfert.'
  const w = s.walkers[role]
  if (!exit) {
    if (!w) return 'Vous êtes déjà à bord.'
    if (w.working) return 'Terminez l’intervention avant de remonter.'
    if (Math.hypot(s.x - w.x, s.z - w.z) > 5.6) return 'Rapprochez-vous du blindé pour embarquer.'
    if (animated) beginCrossing(s, role, false, w)
    delete s.walkers[role]
    return
  }
  if (w) return 'Vous êtes déjà à pied.'
  if (s.incident && s.repairer === role && s.repair > 0) return 'Terminez l’intervention avant de descendre.'
  const terrain = terrainFor(s.mapId)
  const cos = Math.cos(s.yaw),
    sin = Math.sin(s.yaw)
  const [k, foot] = routes[role]
  const shifts = animated ? [foot, 0, -1.2, 1.2, 2.4, -2.4] : [0, -1.2, 1.2, 2.4, -2.4]
  for (const shift of shifts) {
    for (const side of animated ? [3.1 * k, -3.1 * k] : [3.1, -3.1]) {
      const x = s.x + side * cos - shift * sin,
        z = s.z + side * sin + shift * cos
      if (!clear(s, terrain, x, z)) continue
      s.speed = s.steering = 0
      const yaw = Math.atan2(s.x - x, z - s.z)
      s.walkers[role] = {
        x,
        z,
        yaw,
        heading: yaw,
        stride: 0,
        steps: 0,
        stepLength: 0.62,
        tool: null,
        working: false,
        motion: 'idle',
      }
      if (animated) beginCrossing(s, role, true, s.walkers[role])
      return
    }
  }
  return 'Les deux côtés du véhicule sont bloqués.'
}

const axis = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(-1, n)) : 0)

// L'orientation du regard et les axes sont les seules données de déplacement
// fournies par le client. Le serveur fixe le pas, la vitesse et les contacts.
export function footInput(client, msg) {
  const v = msg.walk
  client.input.walk = {
    drive: axis(v?.drive),
    steer: axis(v?.steer),
    run: v?.run === true,
    yaw: Number.isFinite(v?.yaw) ? Math.atan2(Math.sin(v.yaw), Math.cos(v.yaw)) : undefined,
  }
  if (Array.isArray(msg.actions) && msg.actions.includes('repair') && !client.input.actions.length)
    client.input.actions.push('repair')
}

// La commande neutre bloque le poste sans ajouter de joueur aux effectifs
// du duel. Un équipier réservé à pied ne peut simultanément servir la tourelle.
function lockStation(inputs, role) {
  Object.defineProperty(inputs, role, { value: { actions: [] }, writable: true, configurable: true })
}

function repairing(s, role) {
  return s.incident && s.repairer === role && s.repair > 0
}

// L'intervention peut se terminer pendant le pas de simulation. Ranger
// l'outil avant l'envoi de cet état et autoriser la remontée aussitôt.
export function finishWork(s) {
  for (const [role, w] of Object.entries(s.walkers)) {
    if (!w.working || repairing(s, role) || s.time < w.inspectUntil) continue
    w.working = false
    w.motion = 'idle'
    w.tool = null
    delete w.inspectUntil
    delete w.serviceKey
  }
}

export function moveWalkers(s, inputs, dt) {
  if (!Object.keys(s.walkers).length) return
  // Aucun départ pendant l'inspection, même si le conducteur IA a reçu
  // une destination. Ne pas mémoriser les commandes ignorées à la remontée.
  const terrain = terrainFor(s.mapId)
  for (const [role, w] of Object.entries(s.walkers)) {
    const input = inputs[role]
    // Un client déconnecté conserve sa position pendant la réservation.
    if (!input || s.access?.crossings?.[role]) {
      lockStation(inputs, role)
      if (w.motion === 'walk') w.motion = 'idle'
      continue
    }
    // Une mise à jour des occupants ne consomme aucune commande en attente.
    if (!(dt > 0)) continue
    const action = input.actions.includes('repair')
    const v = input.walk
    input.actions.length = 0
    inputs[role] = { actions: [] }
    const fixing = repairing(s, role)
    const inspecting = s.time < w.inspectUntil
    let moving = false
    if (action && !fixing && !inspecting) {
      const point = nearby(s, w)
      if (!reliefWork(s, w) && !surveyGround(s, w, role) && point && (!s.fault || s.fault === point)) {
        inputs[role].actions.push('repair', 'service:' + point)
        // Même une pièce saine fait l'objet d'un contrôle rapide.
        w.inspectUntil = s.time + 1.5
        w.serviceKey = point
        w.yaw = w.heading = Math.atan2(s.x - w.x, w.z - s.z)
      }
    }
    w.working = fixing || s.time < w.inspectUntil
    if (v && !w.working) {
      w.yaw = v.yaw ?? w.yaw
      const step = ((v.run ? 6.4 : 3.65) * dt) / Math.max(1, Math.hypot(v.drive, v.steer))
      const x = w.x + (Math.sin(w.yaw) * v.drive + Math.cos(w.yaw) * v.steer) * step
      const z = w.z + (-Math.cos(w.yaw) * v.drive + Math.sin(w.yaw) * v.steer) * step
      const x0 = w.x,
        z0 = w.z
      if (Math.abs(x - x0) > 1e-8 && clear(s, terrain, x, w.z, w)) w.x = x
      if (Math.abs(z - z0) > 1e-8 && clear(s, terrain, w.x, z, w)) w.z = z
      moving = advanceGait(w, x0, z0, w.yaw, dt, s, role)
    }
    w.motion = w.working ? 'repair' : moving ? 'walk' : 'idle'
    w.tool = w.working ? 'wrench' : null
    if (!w.working) delete w.serviceKey
  }
  if (!inputs.driver) lockStation(inputs, 'driver')
  else if (dt && !s.walkers.driver) {
    const driver = inputs.driver
    // Seule la conduite est inhibée. Le texte et les commandes radio restent disponibles.
    inputs.driver = { actions: driver.actions.filter((a) => a !== 'engine') }
    driver.drive = driver.steer = 0
    driver.actions.length = 0
  }
}
