import { PROFILES } from './crew-profiles.js'
import { truckContact } from './convoy.js'
import { onHull } from './hulls.js'
import { terrainFor } from './terrain.js'

// Distances exprimées en mètres. L'avant du personnage pointe vers −Z.
// Pendant l'appui, le décalage local compense exactement le trajet du bassin.
const clamp = (x) => Math.min(1, Math.max(0, x))
function ease(t) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
function foot(offset, air, length) {
  const lift = Math.sin(Math.PI * air) ** 2
  return { offset, height: length * 0.17 * lift, roll: -0.22 * lift * Math.cos(Math.PI * air) }
}
// En course, la foulée s'allonge grâce à la phase de suspension. La
// distance parcourue pendant le contact reste limitée par la jambe.
export function walkingFeet(distance, count = distance / 0.62, stepLength = 0.62) {
  const length = 0.62
  const support = length / Math.max(length, stepLength)
  return [0, 1].map((side) => {
    const phase = (count + side) % 2
    const air = clamp((phase - support) / (2 - support))
    const offset =
      phase <= support
        ? length * (phase / support - 0.5)
        : length * (0.5 - ease(air) + air * (1 - air) * (1 - 2 * air))
    return foot(offset, air, length + (1 - support) * 0.45)
  })
}

export const approachLength = 2.15
export const approachSteps = 5
// Deux demi-pas en début et en fin de marche. Les pieds partent au repos et
// se rejoignent au pied de l'échelle, sans changer de pose sur une coupe.
export function approachPose(seconds) {
  const phase = clamp(seconds / 3) * approachSteps
  const step = Math.floor(phase)
  const length = approachLength / (approachSteps - 1)
  const stride =
    length *
    (phase < 1
      ? 0.5 * phase ** 2
      : phase > approachSteps - 1
        ? approachSteps - 1 - 0.5 * (approachSteps - phase) ** 2
        : phase - 0.5)
  const contact = (n) => Math.max(0, Math.min(approachLength, n * length))
  const feet = [0, 1].map((side) => {
    const n = step - ((step + side) % 2)
    const air = n === step ? 0 : clamp(phase - step)
    const from = contact(n)
    return foot(stride - (from + (contact(n + 2) - from) * ease(air)), air, length)
  })
  return { stride, feet, step }
}

// La grille affleure la dalle de l’atelier. Sa largeur et son emprise
// servent à la fois au maillage, à l’appui de la botte et au timbre du choc.
export const grate = { width: 13.2, depth: 1.4, z: 804.3 }
export const onGrate = (x, z) => Math.abs(x) <= grate.width / 2 && Math.abs(z - grate.z) <= grate.depth / 2
export const onSlab = (x, z) => Math.abs(x) <= 10 && z >= 805 && z <= 834
export function soleGround(height, x, z) {
  return onGrate(x, z) || onSlab(x, z) ? 0.019 : height(x, z)
}

const widthAt = (role, w) => (0.139 * (PROFILES[role]?.eyes ?? w.eyes ?? 1.64)) / 1.64

// Les pas chassés sont asymétriques. Le pied menant peut s’écarter
// davantage, le pied suiveur vient se ranger sans croiser la jambe d’appui.
function reach(lateral) {
  return lateral < 0 ? Math.min(0.31, -0.06 / lateral) : 0.31
}

function clearSole(s, x, z) {
  if (!s) return true
  const other = s.platoon?.other
  const terrain = terrainFor(s.mapId)
  return (
    !onHull(s, x, z, 0.2) &&
    !(other && onHull(other, x, z, 0.2)) &&
    !terrain.blocked(x, z, 0.19) &&
    !truckContact(s, terrain, x, z, 0.2)
  )
}

function ankle(s, cx, cz, yaw, heading, side, travel) {
  const dx = Math.cos(yaw) * side + Math.sin(heading) * travel
  const dz = Math.sin(yaw) * side - Math.cos(heading) * travel
  // À l’arrêt devant la caisse, même la pointe du pied reste dehors.
  let f = 1
  while (f > 0 && !clearSole(s, cx + dx * f, cz + dz * f)) f -= 0.125
  return { x: cx + dx * f, z: cz + dz * f }
}

// Utilisé après les collisions du serveur et de la partie solo. Le compteur
// intègre la vitesse de chaque pas, même lors d’un départ en course. Le seul
// contact répliqué est le dernier, numéro de pas inclus (un pas dure ≥ 250 ms).
export function advanceGait(w, x0, z0, yaw, dt, s, role) {
  const dx = w.x - x0,
    dz = w.z - z0
  const distance = Math.hypot(dx, dz)
  w.yaw = yaw
  w.steps ??= 0
  w.stepLength ??= 0.62
  w.stride ??= 0
  if (!(dt > 0 && distance > 1e-8)) {
    w.motion = 'idle'
    w.heading = yaw
    return false
  }
  w.heading = Math.atan2(dx, -dz)
  w.stepLength = Math.max(0.62, 0.39 + (0.19 * distance) / dt)
  const before = w.steps
  w.steps += distance / w.stepLength
  w.stride += distance
  const n = Math.floor(w.steps)
  const landed = n > Math.floor(before)
  if (landed || w.motion !== 'walk' || !w.contact) {
    // Interpoler l'instant du toucher au sein du pas de simulation. Le
    // premier appui repose déjà au sol et ne produit aucun nouveau choc.
    const after = landed ? (w.steps - n) * w.stepLength : distance
    const k = n % 2 ? 1 : -1
    const lateral = k * Math.sin(w.heading - yaw)
    const forward = landed ? reach(lateral) : 0
    const point = ankle(
      s,
      w.x - dx * (after / distance),
      w.z - dz * (after / distance),
      yaw,
      w.heading,
      k * widthAt(role, w),
      forward,
    )
    w.contact = { ...point, n, yaw, stride: w.stride - after, span: forward + reach(-lateral) }
  }
  w.motion = 'walk'
  return true
}

function release(w) {
  const c = w.contact
  const side = c.n % 2 ? 0.139 : -0.139
  const dx = c.x - w.x - Math.cos(w.yaw) * side
  const dz = c.z - w.z - Math.sin(w.yaw) * side
  // En cas de demi-tour brutal, décoller le pied avant de dépasser la
  // portée de la jambe. La longueur déjà parcourue ne change pas.
  return Math.max(w.stride - c.stride - c.span, Math.hypot(dx, dz) - 0.38)
}

export function planted(w) {
  return w.motion === 'walk' && w.contact?.n === Math.floor(w.steps) && release(w) <= 0
}

// Projeter l’ancre monde dans le repère du regard, et non dans celui du
// déplacement. Un changement de cap ou une correction réseau ne fait donc
// pas pivoter la semelle au sol. La jambe libre rejoint la nouvelle cible.
export function playerFeet(w, role, height, s) {
  const moving = w.motion === 'walk'
  const heading = w.heading ?? w.yaw
  const count = w.steps ?? w.stride / 0.62
  const length = w.stepLength ?? 0.62
  const width = widthAt(role, w)
  const cos = Math.cos(w.yaw),
    sin = Math.sin(w.yaw)
  const contact = w.contact
  const base = height(w.x, w.z)
  return [-1, 1].map((k, i) => {
    const lateral = k * Math.sin(heading - w.yaw)
    const front = reach(lateral),
      back = reach(-lateral)
    const phase = (count + i) % 2
    const support = (front + back) / length
    const last = moving && contact && contact.n % 2 === i
    const lifted = last ? release(w) : (phase - support) * length
    const air = moving && lifted > 0 ? lifted / (lifted + (2 - phase) * length) : 0
    const swing = back - (front + back) * ease(air)
    const travel = moving ? (lifted <= 0 ? front - phase * length : -swing) : 0
    const pose = foot(0, air, 0.62 + (1 - support) * 0.45)
    let x,
      z,
      yaw = 0
    if (last && lifted <= 0 && clearSole(s, contact.x, contact.z)) {
      x = contact.x
      z = contact.z
      yaw = w.yaw - contact.yaw
      pose.height = pose.roll = 0
    } else {
      const point = ankle(s, w.x, w.z, w.yaw, heading, k * width, travel)
      x = point.x
      z = point.z
      if (last && lifted > 0) {
        const side = k * ((contact.x - w.x) * cos + (contact.z - w.z) * sin)
        const blend = Math.max(ease(lifted / 0.19), ease((width - side) / 0.06))
        if (blend < 1 && clearSole(s, contact.x, contact.z)) {
          const freeX = contact.x + (x - contact.x) * blend
          const freeZ = contact.z + (z - contact.z) * blend
          if (clearSole(s, freeX, freeZ)) {
            x = freeX
            z = freeZ
            const a = w.yaw - contact.yaw
            yaw = Math.atan2(Math.sin(a), Math.cos(a)) * (1 - blend)
          }
        }
      }
    }
    const dx = x - w.x,
      dz = z - w.z
    pose.offset = dz * cos - dx * sin
    pose.spread = k * (dx * cos + dz * sin) - width
    pose.support = pose.height < 0.004
    pose.height += soleGround(height, x, z) - base
    pose.yaw = yaw
    return pose
  })
}
