import { signalMist } from './interventions.js'
import { veilleBeacon } from './veille-site.js'
import { seats } from './seats.js'
import { forkNotices } from './world-placement.js'
import { bridgeSite } from './relief.js'

// Projection rectilinéaire. Un objet central occupe 4 ou 7 fois plus de
// pixels que depuis le siège, même en mode portrait.
export function binocularFov(zoom, aspect = 1) {
  const full = Math.min(106, 73 / Math.sqrt(Math.min(1, aspect)))
  return (Math.atan(Math.tan((full * Math.PI) / 360) / (zoom === 7 ? 7 : 4)) * 360) / Math.PI
}

export function markerPost(terrain, p) {
  const x = p.x + 9.24
  return { x, z: p.z, y: terrain.height(x, p.z) + 2.85, label: p.label, kind: 'sign' }
}

const cache = new WeakMap()
function roadside(t) {
  if (cache.has(t)) return cache.get(t)
  const sites = [
    ...[...t.route, t.trainingGoal].map((p) => markerPost(t, p)),
    ...forkNotices(t).map((p) => ({ ...p, kind: 'fork', y: p.y + 2.48, label: p.name })),
    ...t.landmarks.map((p) => ({ ...p, y: t.height(p.x, p.z) + 5, footprint: Math.hypot(p.w, p.d) / 2 })),
  ]
  if (t.branches.length) {
    for (const alternate of [false, true]) {
      const p = bridgeSite(t, alternate)
      sites.push({
        ...p,
        y: t.height(p.x, p.z) + 1.3,
        label: alternate ? t.branches[0].name : 'Pont principal',
        kind: 'bridge',
      })
    }
  }
  cache.set(t, sites)
  return sites
}

const yaw = ([x, y, z], a) => [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)]
const pitch = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
const roll = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]
export function scoutEye(s) {
  const seat = seats.commander
  const lift = 0.715 * Math.min(1, Math.max(0, (s.hatch - 0.34) / 0.66))
  const local = yaw([seat.x, seat.y + lift, seat.z], s.turret)
  const [x, y, z] = yaw(pitch(roll(local, s.roll), s.pitch), s.yaw)
  return { x: x + s.x, y: y + s.y, z: z + s.z }
}

export function sightAngles(s, point, eye = scoutEye(s)) {
  const ray = [point.x - eye.x, point.y - eye.y, point.z - eye.z]
  const local = roll(pitch(yaw(ray, -s.yaw), -s.pitch), -s.roll)
  const [x, y, z] = yaw(local, -s.turret)
  return { yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }
}

function openRay(terrain, origin, point, distance) {
  for (let m = 3; m < distance - (point.footprint || 1); m += 1.5) {
    const f = m / distance
    const x = origin.x + (point.x - origin.x) * f
    const z = origin.z + (point.z - origin.z) * f
    if (terrain.height(x, z) > origin.y + (point.y - origin.y) * f || terrain.blocked(x, z, 0)) return false
  }
  return true
}

export function opticalContact(s, terrain, glass) {
  if (
    !glass ||
    !Number.isFinite(glass.yaw) ||
    !Number.isFinite(glass.pitch) ||
    s.walkers?.commander ||
    s.access?.crossings?.commander
  )
    return
  const eye = scoutEye(s)
  const reach =
    s.night || s.trial?.weather === 'night'
      ? 135
      : s.weather === 'rain'
        ? 250
        : s.weather === 'dusk'
          ? 345
          : 430
  const mist = signalMist(s)
  const cone = Math.tan((binocularFov(glass.zoom) * Math.PI) / 360) * 0.7
  let best
  const points = s.operation === 'veille' ? [...roadside(terrain), veilleBeacon(terrain)] : roadside(terrain)
  for (const p of points) {
    const dx = p.x - eye.x,
      dz = p.z - eye.z
    const range = Math.hypot(dx, dz)
    if (range < 4 || range > reach || mist * range > 1.15) continue
    const local = roll(pitch(yaw([dx, p.y - eye.y, dz], -s.yaw), -s.pitch), -s.roll)
    const [x, y, z] = pitch(yaw(local, -s.turret - glass.yaw), -glass.pitch)
    const off = Math.hypot(x, y) / -z
    if (z >= 0 || off > cone || off >= (best?.off ?? Infinity)) continue
    if (!openRay(terrain, eye, p, range)) continue
    const relative = Math.atan2(dx, -dz) - s.yaw
    const angle = Math.atan2(Math.sin(relative), Math.cos(relative))
    const side =
      Math.abs(angle) < 0.1
        ? 'dans l’axe'
        : Math.abs(angle) > 2.35
          ? 'derrière nous'
          : angle < 0
            ? 'à gauche'
            : 'à droite'
    const estimate = Math.max(10, Math.round(range / 10) * 10)
    best = { x: p.x, z: p.z, label: p.label, kind: p.kind, off, side, estimate }
  }
  return best
}

// L'observateur IA lit la chaussée immédiate. En l'absence de vue il
// demande de ralentir. Il n'annonce jamais une halte lointaine comme visible.
export function roadReport(s, t) {
  if (s.arrived) return 'Nous sommes à la halte. Garde le frein.'
  const dz = Math.max(-35, Math.min(35, s.goal.z - s.z))
  const z = s.z + dz
  const branch = t.branchAt(z)
  const secondary = branch && (branch === t.branchAt(s.z) ? s.branchActive : s.branch)
  const x = z === s.goal.z ? s.goal.x : secondary ? branch.xAt(z) : t.roadX(z)
  const distance = Math.hypot(x - s.x, z - s.z)
  const a = Math.atan2(x - s.x, s.z - z) - s.yaw
  const diff = Math.atan2(Math.sin(a), Math.cos(a))
  if (Math.abs(diff) > 2.15) return 'La route repart derrière nous. Cherche un endroit pour faire demi-tour.'
  if (distance > 90 || !openRay(t, scoutEye(s), { x, z, y: t.height(x, z) + 0.4 }, distance))
    return 'Je ne vois plus la chaussée. Ralentis, on reprend la carte.'
  if (distance < 24 && Math.abs(s.goal.z - s.z) <= 35) return 'Voici la halte. Freine doucement.'
  if (Math.abs(diff) < 0.13) return 'Reste dans l’axe de la route.'
  return 'Reprends la chaussée sur ta ' + (diff > 0 ? 'droite.' : 'gauche.')
}

export function observationText(contact) {
  return contact.label + ' ' + contact.side + ', environ ' + contact.estimate + ' mètres.'
}

// Deux tronçons mesurés dans le sens de marche. Un lacet au-delà d'une
// crête ou à l'arrière du char ne doit pas déclencher d'annonce anticipée.
export function visibleBend(s, t, xAt) {
  const dz = Math.sign(s.goal.z - s.z) * Math.max(12, Math.min(24, s.speed * 1.65))
  if (!dz || Math.abs(s.goal.z - s.z) < 2 * Math.abs(dz)) return
  const x = xAt(s.z)
  const middle = xAt(s.z + dz)
  const end = { z: s.z + dz * 2, x: xAt(s.z + dz * 2) }
  const first = Math.atan2(middle - x, -dz)
  const change = Math.atan2(end.x - middle, -dz) - first
  const angle = Math.atan2(Math.sin(change), Math.cos(change))
  if (Math.abs(angle) < 0.24 || Math.cos(first - s.yaw) < 0.76) return
  const distance = Math.hypot(end.x - s.x, end.z - s.z)
  if (distance > 75 || signalMist(s) * distance > 1.15) return
  end.y = t.height(end.x, end.z) + 0.4
  if (openRay(t, scoutEye(s), end, distance)) return angle > 0 ? 'Virage à droite.' : 'Virage à gauche.'
}
