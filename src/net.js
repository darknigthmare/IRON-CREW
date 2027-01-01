// Le flux WebSocket est ordonné. Une image complète établit la référence
// initiale ou permet de reprendre après une saturation du tampon d’envoi.
export const FULL_INTERVAL = 40
export const RESERVATION_MS = 20_000

function equal(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => equal(a[k], b[k]))
}

function changes(previous, state, except) {
  const diff = {}
  for (const key of Object.keys(state)) {
    if (key === except || equal(previous[key], state[key])) continue
    diff[key] = state[key]
  }
  return diff
}

export function encodeSnapshot(previous, state, occupants) {
  if (!previous || previous.mapId !== state.mapId || previous.targets.length !== state.targets.length)
    return { type: 'state', state, occupants }
  const packet = {
    type: 'patch',
    base: previous.time,
    occupants,
    state: changes(previous, state, 'targets'),
  }
  // Les indices correspondent au plan de tir de la mission. Même si un
  // disque se déplace, les propriétés fixes ne sont pas retransmises.
  for (let i = 0; i < state.targets.length; i++) {
    const diff = changes(previous.targets[i], state.targets[i])
    if (Object.keys(diff).length) (packet.targets ??= []).push([i, diff])
  }
  return packet
}

export function decodeSnapshot(previous, packet) {
  if (packet.type === 'state') return packet.state
  if (packet.type !== 'patch' || !previous || previous.time !== packet.base) return previous
  const next = { ...previous, ...packet.state }
  if (packet.targets) {
    next.targets = previous.targets.slice()
    for (const [i, diff] of packet.targets) next.targets[i] = { ...next.targets[i], ...diff }
  }
  return next
}

// Les horloges du navigateur et du serveur n'ont pas besoin d'être synchronisées.
// Six images à 20 Hz couvrent 250 ms. Après une coupure plus longue, reprendre
// sur une image sûre sans inventer des positions au-delà du dernier état reçu.
const continuous = [
  'x',
  'y',
  'z',
  'pitch',
  'roll',
  'hatch',
  'elevation',
  'speed',
  'distance',
  'steering',
  'trackLeft',
  'trackRight',
  'truckZ',
  'truckDistance',
]
const wrapped = ['yaw', 'turret']

function blendAngle(a, b, fraction) {
  const delta = b - a
  return a + Math.atan2(Math.sin(delta), Math.cos(delta)) * fraction
}

function walkerPose(w, next, fraction) {
  if (!next) return w
  const dx = next.x - w.x,
    dz = next.z - w.z
  const path = next.stride - w.stride
  const distance = Math.hypot(dx, dz)
  // Après saturation de la liaison, deux occupants successifs peuvent
  // porter le même rôle. Ne pas tracer un trajet impossible à travers la caisse.
  if (path < 0 || distance > path + 1e-6) return w
  const pose = {
    ...w,
    x: w.x + dx * fraction,
    z: w.z + dz * fraction,
    stride: w.stride + path * fraction,
    yaw: blendAngle(w.yaw, next.yaw, fraction),
  }
  if (Number.isFinite(w.heading) && Number.isFinite(next.heading))
    pose.heading = blendAngle(w.heading, next.heading, fraction)
  for (const key of ['steps', 'stepLength']) {
    if (Number.isFinite(w[key]) && Number.isFinite(next[key]))
      pose[key] = w[key] + (next[key] - w[key]) * fraction
  }
  // Le pas appartient au déplacement entre les deux poses. L'état de
  // départ peut encore montrer une inspection ou deux pieds à l'arrêt.
  if (distance > 1e-8) {
    pose.motion = 'walk'
    pose.working = false
    pose.tool = null
    if (w.motion !== 'walk' || next.motion !== 'walk') pose.heading = Math.atan2(dx, -dz)
  } else if (w.motion === 'walk') pose.motion = 'idle'
  return pose
}

function motion(pose, a, b, fraction) {
  for (const k of continuous) {
    // Les chenilles et le camion d’escorte sont absents des anciennes trames.
    if (Number.isFinite(a[k]) && Number.isFinite(b[k])) pose[k] += (b[k] - a[k]) * fraction
  }
  for (const k of wrapped) {
    if (!Number.isFinite(a[k]) || !Number.isFinite(b[k])) continue
    pose[k] = blendAngle(a[k], b[k], fraction)
  }
  if (a.walkers && a.walkers !== b.walkers) {
    pose.walkers = { ...a.walkers }
    for (const [role, w] of Object.entries(a.walkers)) {
      pose.walkers[role] = walkerPose(w, b.walkers?.[role], fraction)
    }
  }
}

// Une coupure peut figer le pied en l'air et la bouche ouverte. Rester
// à la dernière position reçue. Le travail en cours reste autoritaire.
function stalledPose(s) {
  let pose = s
  for (const [role, w] of Object.entries(s.walkers || {})) {
    if (w.motion !== 'walk' && !w.talking) continue
    if (pose === s) pose = { ...s, walkers: { ...s.walkers } }
    pose.walkers[role] = { ...w, talking: false, motion: w.motion === 'walk' ? 'idle' : w.motion }
  }
  if (s.platoon?.other) {
    const other = stalledPose(s.platoon.other)
    if (other !== s.platoon.other) pose = { ...pose, platoon: { ...s.platoon, other } }
  }
  return pose
}

function interpolate(a, b, time) {
  if (time <= a.time) return a
  if (time >= b.time) return b
  const fraction = (time - a.time) / (b.time - a.time)
  const pose = { ...a, time }
  // Un changement de halte ou le début du sauvetage remet le temps à zéro.
  if (a.stage === b.stage && a.rescued === b.rescued && b.atStop > a.atStop)
    pose.atStop += (b.atStop - a.atStop) * fraction
  motion(pose, a, b, fraction)
  if (a.platoon?.other && b.platoon?.other) {
    const other = { ...a.platoon.other, time }
    motion(other, a.platoon.other, b.platoon.other, fraction)
    pose.platoon = { ...a.platoon, other }
  }
  // Ne pas anticiper un tir ou rembobiner une intervention déjà terminée.
  if (a.shots === b.shots) pose.recoil += (b.recoil - a.recoil) * fraction
  if (a.loading && b.loading >= a.loading) pose.loading += (b.loading - a.loading) * fraction
  if (a.repair && b.repair >= a.repair) pose.repair += (b.repair - a.repair) * fraction
  if (a.targets !== b.targets) {
    for (let i = 0; i < a.targets.length; i++) {
      const t = a.targets[i],
        next = b.targets[i]
      if (t === next || !t.speed || !t.active || t.down || !next.active || next.down) continue
      if (pose.targets === a.targets) pose.targets = a.targets.slice()
      pose.targets[i] = {
        ...t,
        x: t.x + (next.x - t.x) * fraction,
        y: t.y + (next.y - t.y) * fraction,
        z: t.z + (next.z - t.z) * fraction,
      }
    }
  }
  return pose
}

export class SnapshotBuffer {
  frames = []

  push(state, now) {
    this.stalled = undefined
    const previous = this.frames.at(-1)
    const gap = previous ? state.time - previous.time : 0
    if (
      gap <= 0 ||
      gap > 0.25 ||
      now - this.receivedAt > 250 ||
      state.mapId !== previous.mapId ||
      state.vehicle !== previous.vehicle ||
      state.targets.length !== previous.targets.length ||
      state.phase !== 'playing'
    ) {
      this.frames.length = 0
      this.jitter = 0
      this.renderedAt = undefined
    } else {
      const variation = Math.abs((now - this.receivedAt) / 1000 - gap)
      this.jitter += (Math.min(0.1, variation) - this.jitter) * 0.2
    }
    this.receivedAt = now
    this.frames.push(state)
    if (this.frames.length > 6) this.frames.shift()
  }

  pose(now) {
    const latest = this.frames.at(-1)
    if (latest && now - this.receivedAt > 250) return (this.stalled ??= stalledPose(latest))
    if (this.frames.length < 2) return latest
    const age = Math.max(0, now - this.receivedAt) / 1000
    const delay = Math.min(0.12, 0.05 + 2 * this.jitter)
    const goal = latest.time + age - delay
    const dt = (now - this.renderedAt) / 1000
    let time = goal
    if (this.renderedAt !== undefined && dt < 0.25) {
      // Rattrapage progressif, sans retour arrière si deux paquets arrivent
      // ensemble ou si l'horloge de la trame précède leur réception.
      const shift = Math.max(0, dt)
      time = Math.max(this.cursor + shift * 0.8, Math.min(this.cursor + shift * 1.2, goal))
    }
    this.renderedAt = now
    this.cursor = Math.min(latest.time, Math.max(time, this.frames[0].time))
    for (let i = 1; i < this.frames.length; i++) {
      if (this.frames[i].time >= this.cursor)
        return interpolate(this.frames[i - 1], this.frames[i], this.cursor)
    }
    return latest
  }
}
