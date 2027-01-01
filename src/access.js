import { rolesFor } from './crew-roles.js'

// Repère du blindé en mètres. Même horloge de franchissement pour l'agent,
// le conducteur qui attend, les témoins et une éventuelle reconnexion.
export const routes = {
  driver: [-1, -2.445, 0.45, 1.831, 0],
  loader: [-1, -0.78, 0.748, 2.61, 1.5],
  gunner: [1, -0.78, 0.748, 2.61, 0.75],
  commander: [1, 0.767, 0.23, 3.31, 3.05],
}
export const ladderBase = 2.388
export const stepTime = 0.686
const up = (value, target, amount) =>
  value < target ? Math.min(value + amount, target) : Math.max(value - amount, target)
const ease = (n) => ((n = Math.min(1, Math.max(0, n))), n * n * (3 - 2 * n))

function init(s) {
  return (s.access ??= { crossings: {}, steps: {}, deployed: {}, lids: {}, grips: {}, pulls: {} })
}

export function accessLocked(s) {
  const a = s.access
  if (!a) return false
  return (
    Object.keys(a.crossings).length > 0 ||
    Object.values(a.steps).some((v) => v > 0) ||
    Object.values(a.lids).some((v) => v > 0)
  )
}

// La liaison au dernier appui longe la caisse. En cas de remontée du
// mauvais côté, contourner l'extrémité la plus proche sans couper le glacis.
export function approachPath(s, role, w) {
  const [side, z] = routes[role]
  const c = Math.cos(s.yaw),
    d = Math.sin(s.yaw)
  const u = c * (w.x - s.x) + d * (w.z - s.z)
  const v = c * (w.z - s.z) - d * (w.x - s.x)
  const points = [[u, v, 0]]
  function add(x, z) {
    const [a, b, l] = points.at(-1)
    const span = Math.hypot(x - a, z - b)
    if (span > 0.001) points.push([x, z, l + span])
  }
  if (u * side < 2 && Math.abs(v) > 3.69) add(side * 2.58, v)
  else if (u * side < 0) {
    const end = z + v < 0 ? -4.1 : 4.1
    add(-side * 2.58, end)
    add(side * 2.58, end)
  }
  add(side * ladderBase, z)
  return points
}

export function beginCrossing(s, role, exit, w) {
  const a = init(s)
  if (a.crossings[role]) return
  const path = approachPath(s, role, w)
  const walk = Math.max(0.74, path.at(-1)[2] / 2.55)
  const climb = stepTime * (role === 'driver' ? 7 : role === 'commander' ? 10 : 8) + 0.41 + 3.68
  const duration = 0.6 + walk + climb / 1.55
  const yaw = w.yaw ?? Math.atan2(s.x - w.x, w.z - s.z)
  const openAt = role === 'commander' ? s.hatch : a.lids[role] || 0
  a.crossings[role] = { start: s.time, duration, exit, walk, climb, path, yaw, openAt }
  a.deployed[role] = true
  delete a.pulls[role]
  if (role === 'commander') s.hatchOpen = false
  else a.lids[role] = 0
  s.speed = s.steering = 0
}

// Course des franchissements locaux et distants. La position de parc ne
// remplace jamais l'azimut sauvegardé ou l'axe du viseur en jeu normal.
export function parking(s) {
  if (!s.access?.crossings) return 0
  let park = 0
  for (const c of Object.values(s.access.crossings)) {
    const elapsed = s.time - c.start
    park = Math.max(park, ease(Math.min(elapsed, c.duration - elapsed) / 0.55))
  }
  return park
}

export function crossingTime(c, t) {
  const p = Math.min(c.duration, Math.max(0, t - c.start))
  const forward = c.exit ? c.duration - p : p
  const w = Math.max(0, forward - 0.3)
  return { distance: Math.min(1, w / c.walk), climb: Math.min(c.climb, Math.max(0, (w - c.walk) * 1.55)) }
}

// Un cran anti-retour retient le couvercle à la dernière position.
// L'ouverture est assistée. Le chef conserve sa commande historique F.
export function stepAccess(s, inputs, dt, say) {
  // Dérivées filtrées de la caisse. Même réponse en réseau ou à basse
  // cadence de rendu. La première mesure sert de référence, sans choc.
  const body = (s.bodyLoad ??= { speed: s.speed, y: s.y, vertical: 0, accel: 0, jolt: 0 })
  if (dt > 0 && Number.isFinite(s.y)) {
    const vertical = (s.y - body.y) / dt
    const alpha = 1 - Math.exp(-dt * 9.5)
    body.accel += (Math.max(-10, Math.min(10, (s.speed - body.speed) / dt)) - body.accel) * alpha
    body.jolt += (Math.max(-6, Math.min(6, (vertical - body.vertical) / dt)) - body.jolt) * alpha
    body.speed = s.speed
    body.y = s.y
    body.vertical = vertical
  }
  const occupied = rolesFor(s.vehicle)
  const has = (role, key) => inputs[role]?.actions?.includes(key)
  let chiefPulled = false
  for (const role of occupied) {
    const step = has(role, 'foldStep')
    const pull = has(role, 'strap')
    if (!step && !pull && !s.access) continue
    const a = init(s)
    const crossing = a.crossings[role]
    const outside = s.walkers?.[role] || inputs[role]?.outside
    const ready = !crossing && !outside
    if (crossing && s.time >= crossing.start + crossing.duration) {
      delete a.crossings[role]
      a.deployed[role] = false
      if (role === 'commander') s.hatch = 0
    }
    const unattended = !inputs[role] && !s.walkers?.[role] && !crossing
    if (unattended) {
      a.deployed[role] = false
      if (role !== 'commander' && a.lids[role]) a.lids[role] = up(a.lids[role], 0, dt)
      delete a.pulls[role]
    }
    if (step && ready) {
      if (Math.abs(s.speed) > 0.3) say(s, role, 'Arrêt nécessaire pour déployer le marchepied.')
      else {
        a.deployed[role] = !a.deployed[role]
        say(s, role, a.deployed[role] ? 'Marchepied sorti. Départ suspendu.' : 'Je replie le marchepied.')
      }
    }
    if (a.deployed[role] || a.steps[role]) {
      a.steps[role] = up(a.steps[role] || 0, a.deployed[role] ? 1 : 0, dt * 1.72)
      if (!a.steps[role] && !crossing)
        say(s, role, accessLocked(s) ? 'Marchepied rentré.' : 'Dernier marchepied rentré. Passage libre.')
    }
    const chief = role === 'commander'
    if (chief && has(role, 'hatch')) delete a.pulls[role]
    if (pull && ready && !unattended) {
      if (!a.pulls[role]) {
        const lid = chief ? s.hatch : a.lids[role] || 0
        if (!lid && !chief && Math.abs(s.speed) > 0.3) continue
        a.pulls[role] = { open: lid === 0, last: s.time }
        if (chief) s.hatchOpen = !lid
      }
      a.pulls[role].last = s.time
    }
    const handle = a.pulls[role]
    const held = !!handle && s.time - handle.last < 0.075
    const before = a.grips[role] || 0
    if (before || held) {
      a.grips[role] = up(before, held ? 1 : 0, dt * 4.4)
      if (held && a.released) delete a.released[role]
      else if (!held && before && a.released?.[role] == null) (a.released ??= {})[role] = s.time
    }
    if (!handle) continue
    let lid = chief ? s.hatch : a.lids[role] || 0
    if (chief) chiefPulled = true
    if (handle.open) lid = up(lid, 1, dt * 1.35)
    else if (held && a.grips[role] === 1) lid = up(lid, 0, dt * 0.63)
    if (chief) s.hatch = lid
    else a.lids[role] = lid
    if (!held && lid === Number(handle.open)) delete a.pulls[role]
  }
  if (!chiefPulled) s.hatch = up(s.hatch, s.hatchOpen ? 1 : 0, dt * 1.35)
}
