import { roadLimit } from './mobility.js'
import { bridgeSite, surveyedTurnout } from './relief.js'
import { hullBlocked, onHull } from './hulls.js'
import { priorityCall } from './crew-briefing.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp = (n, low, high) => Math.max(low, Math.min(high, n))

const danger = {
  rear: 'Derrière la caisse',
  front: 'Devant la caisse',
  left: 'Sur le flanc gauche',
  right: 'Sur le flanc droit',
}

export function stopForPerson(s, side, say) {
  if (s.clearance === side) return
  if (side) priorityCall(s, say, 'driver', danger[side] + ', décalez-vous. Je coupe la manœuvre.')
  s.clearance = side || null
}

// Chercher un dégagement local sur chaque côté du véhicule arrêté.
// Vérifier les segments et la place pour pivoter avant de quitter la file.
// Le contrôle de proximité reste actif si l'autre équipage se déplace.
function overtakingRoute(s, terrain, other) {
  const a = Math.sin(s.yaw),
    b = Math.cos(s.yaw)
  const walkers = Object.values(other.walkers)
  for (const shift of [9, -9, 7, -7]) {
    let from = s
    const path = []
    for (const [side, forward] of [
      [shift, 0],
      [shift, 22],
      [0, 29],
    ]) {
      const end = { x: s.x + side * b + forward * a, z: s.z + side * a - forward * b }
      const steps = Math.ceil(distance(from, end))
      let blocked = false
      for (let n = 1; n <= steps; n++) {
        const x = from.x + ((end.x - from.x) * n) / steps
        const z = from.z + ((end.z - from.z) * n) / steps
        if (
          terrain.blocked(x, z, 4) ||
          onHull(other, x, z, 4.6) ||
          walkers.some((w) => Math.hypot(x - w.x, z - w.z) < 5)
        ) {
          blocked = true
          break
        }
      }
      if (blocked) break
      path.unshift(end)
      from = end
    }
    if (path.length === 3) return path
  }
}

function requestPassage(s, terrain, command, say, reason) {
  if (!s.passage) {
    s.passage = { since: s.time, choice: 'pending', reason }
    say(s, 'driver', 'Passage occupé. J’attends que la voie soit libre.')
  }
  const decision = s.passage
  if (decision.choice === 'pending' && Math.abs(s.speed) >= 0.1) {
    s.passage = { ...decision, since: s.time }
    return
  }
  if (decision.choice === 'pending' && s.time - decision.since >= 10) {
    s.passage = { ...decision, choice: 'ask' }
    priorityCall(s, say, 'driver', 'Toujours bloqué. J’attends ou je cherche un passage ?', 4)
  } else if (decision.choice === 'ask' && (command('waitPassage') || command('seekPassage'))) {
    if (command('waitPassage')) priorityCall(s, say, 'driver', 'Reçu. Je reste en file jusqu’au dégagement.')
    else {
      const path = overtakingRoute(s, terrain, s.platoon.other)
      if (path) {
        s.detour = path
        s.passage = null
        s.yielding = false
        priorityCall(s, say, 'driver', 'Passage trouvé. Je contourne par le côté.')
        return
      }
      priorityCall(s, say, 'driver', 'Pas assez de place sur les côtés. J’attends ici.')
    }
    s.passage = { ...decision, choice: 'wait' }
  }
}

// Ligne de rencontre commune aux deux véhicules. Le dégagement reste
// du côté d'arrivée, à environ 32 m de l'axe du pont, sur un accotement.
function turnout(terrain, at, bridge, direction, approach) {
  const z = bridge.z + direction * clamp(approach - 16, 14, 32) * Math.cos(bridge.yaw)
  const yaw = Math.atan2(at(z - 1) - at(z + 1), 2)
  for (const side of [9, -9, 7, -7]) {
    const x = at(z) + side * direction * Math.cos(yaw)
    const off = z + side * direction * Math.sin(yaw)
    if (!terrain.blocked(x, off, 4)) return { x, z: off, yaw, direction }
  }
}

function bridgeControl(s, terrain, other, ai, say) {
  const direction = Math.sign(s.z - s.goal.z)
  const lane = terrain.branches[0]
  const center = (lane.start + lane.end) / 2
  if (Math.abs(s.z - center) > 125 || direction * (s.goal.z - center) >= 0) {
    if (s.bridgeWait || s.bridgePass) s.bridgeWait = s.bridgePass = null
    return
  }
  if (
    !s.bridgeWait &&
    !s.bridgePass &&
    direction * (s.z - center) > 0 &&
    direction * (other.z - center) < 0
  ) {
    const p = bridgeSite(terrain, s.branchActive)
    const at = s.branchActive ? terrain.alternateX : terrain.roadX
    const mine = distance(s, p),
      theirs = distance(other, p)
    if (mine > 110 || theirs > 115 || Math.abs(other.x - at(other.z)) > 12) return
    if (direction * Math.cos(other.yaw - p.yaw) > -0.45 || !other.engine) return
    // Le premier engagé passe. En arrivée simultanée, le véhicule A
    // passe en premier. La décision ne change pas pendant la manœuvre.
    // Le second pilote lit aussi l'annonce du premier. Entre les deux
    // décisions, sa caisse a déjà pu avancer d'un demi-mètre.
    const first = other.bridgePriority
      ? other.bridgePriority === 'wait'
      : Math.abs(mine - theirs) < 16
        ? s.platoon.team === 'A'
        : mine < theirs
    if (first) {
      s.bridgePass = { direction }
      say(s, 'driver', 'Pont en vue. Je passe en premier, à allure réduite.')
    } else {
      s.bridgeWait = surveyedTurnout(s, direction) ?? turnout(terrain, at, p, direction, mine)
      if (s.bridgeWait) say(s, 'driver', 'Je cède le pont à l’autre Bélier. Je rejoins le dégagement.')
    }
  }
  if (s.bridgePass) {
    if (direction * (s.z - center) < -15 || direction !== s.bridgePass.direction) s.bridgePass = null
    else ai.drive = Math.min(ai.drive, 8 / roadLimit(s))
  }
  const wait = s.bridgeWait
  if (!wait) return
  const dx = other.x - wait.x,
    dz = other.z - wait.z
  const ahead = direction * (dx * Math.sin(wait.yaw) - dz * Math.cos(wait.yaw))
  if ((ahead < -11 && wait.parked && !s.speed) || ahead > 180 || wait.direction !== direction) {
    s.bridgeWait = null
    say(s, 'driver', 'Pont dégagé. Je reprends ma voie.')
    return
  }
  const d = distance(s, wait)
  if (d < 1.5 || wait.parked) {
    if (!wait.parked) s.bridgeWait = { ...wait, parked: true }
    s.yielding = true
    ai.drive = ai.steer = 0
    ai.brake = Math.abs(s.speed) > 0.1
    return
  }
  const target = Math.atan2(wait.x - s.x, s.z - wait.z) - s.yaw
  const turn = Math.atan2(Math.sin(target), Math.cos(target))
  ai.steer = clamp(turn * 3, -1, 1)
  ai.drive = (Math.min(s.slow ? 6 : 8, d * 1.2) / roadLimit(s)) * Math.max(0, 1 - 2 * Math.abs(turn))
}

export function followPlatoon(s, terrain, ai, command, say) {
  s.yielding = false
  const other = s.platoon?.other
  if (other && ai?.drive !== undefined && !s.detour?.length) bridgeControl(s, terrain, other, ai, say)
  if (!ai || !other) {
    if (s.bridgeWait || s.bridgePass) s.bridgeWait = s.bridgePass = null
  }
  // Allure compatible avec une décélération de 3 m/s². Garder trois
  // mètres libres à l'arrêt et conserver le braquage dans un virage.
  if (ai?.drive && other) {
    const dx = Math.sin(s.yaw)
    const dz = -Math.cos(s.yaw)
    const horizon = 6 + Math.max(0, s.speed) ** 2 / 6
    for (let d = 1; d <= horizon; d++) {
      const x = s.x + dx * d,
        z = s.z + dz * d
      if (!hullBlocked(s, x, z)) continue
      ai.drive = Math.min(ai.drive, Math.sqrt(6 * Math.max(0, d - 4)) / roadLimit(s))
      if (s.speed > 0 && s.speed ** 2 > 10 * (d - 1)) ai.brake = true
      if (!ai.drive) {
        s.yielding = true
        requestPassage(s, terrain, command, say, onHull(other, x, z, 4) ? 'vehicle' : 'walker')
        return
      }
      break
    }
  }
  if (s.passage) s.passage = null
}
