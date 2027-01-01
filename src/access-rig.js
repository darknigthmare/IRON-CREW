import * as T from 'three'
import { colors, group } from './forge.js'
import { strapSway, strapWebbing } from './strap-webbing.js'
import { seats } from './seats.js'
import { routes, crossingTime } from './access.js'
import { walkingFeet } from './footwork.js'

const { smoothstep: ramp, lerp, clamp } = T.MathUtils
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const turn = (a, b, f) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
const up = vec(0, 1, 0)

// Les échelles fixes pivotent avec les puits. En bas, le dernier appui
// disparaît contre la jupe et libère la largeur hors tout.
export function stepRig(f, parent, role, x, y, z, reach) {
  const k = Math.sign(x)
  const pivot = group(parent, x, y, z)
  pivot.name = 'Marchepied ' + role
  for (const sign of [-1, 1]) {
    f.round(parent, colors.steel, x, y, z + sign * 0.177, 0.041, 0.067, 0.041, Math.PI / 2)
    f.nut(parent, colors.rim, x, y, z + sign * 0.223, 0.024, 0.021, 0.024, Math.PI / 2)
  }
  for (let i = -3; i <= 3; i++) f.box(pivot, colors.rubber, reach, 0.098, i * 0.038, 0.083, 0.01, 0.012)
  f.bevel(pivot, colors.yellow, reach + k * 0.043, 0.079, 0, 0.012, 0.026, 0.26)
  return pivot
}

export function animateSteps(steps, s, boarding) {
  for (const [role, pivot] of Object.entries(steps)) {
    const [side, , , , start] = routes[role]
    let deployed = s.access?.steps?.[role] ?? 0
    if (boarding != null) {
      const t = boarding - start
      deployed = ramp(t, 1.71, 2.52) * (1 - ramp(t, 5.04, 5.94))
    }
    if (role === 'gunner' && s.inspectorTime > 0) deployed = 1
    pivot.visible = role !== 'loader' || s.vehicle !== 'belierA'
    pivot.rotation.z = side * (1 - deployed) * 1.13
  }
}

// Le renvoi suit le support du siège du chef. Le bout libre relie
// le palan à la poignée de la main opposée aux commandes de chargement.
export function cabinStrap(f, station, role) {
  const { x, y, z } = seats[role]
  const k = role === 'driver' || role === 'loader' ? -1 : 1
  const head = group(station, x + k * 0.226, y + 0.219, z - 0.279)
  head.name = 'Renvoi ' + role
  f.round(head, colors.rim, 0, 0, 0, 0.033, 0.055, 0.033, 0, 0, Math.PI / 2)
  for (const sign of [-1, 1])
    f.nut(head, colors.steel, sign * 0.028, 0, 0, 0.017, 0.007, 0.017, 0, 0, Math.PI / 2)
  const ribbon = strapWebbing(station, role)
  const grip = group(station)
  grip.name = 'Poignée ' + role
  grip.userData.contactPart = 'Poignée de sangle'
  head.userData.contactPart = 'Renvoi de sangle'
  f.round(grip, colors.steel, 0, 0.084, 0, 0.01, 0.048, 0.01, 0, 0, Math.PI / 2)
  for (const sign of [-1, 1]) {
    f.bevel(grip, colors.steel, sign * 0.039, 0.043, 0, 0.014, 0.108, 0.012, 0, 0, sign * 0.67)
    f.round(grip, colors.rim, sign * 0.074, 0, 0, 0.024, 0.011, 0.024, 0, 0, Math.PI / 2)
  }
  f.round(grip, colors.yellow, 0, 0, 0, 0.021, 0.143, 0.021, 0, 0, Math.PI / 2)
  for (let i = -5; i <= 5; i++)
    f.round(grip, colors.rubber, 0.011 * i, 0, 0, 0.022, 0.005, 0.022, 0, 0, Math.PI / 2)
  const target = group(station)
  target.rotation.z = (-k * Math.PI) / 2
  target.userData.closed = true
  const halt = group(station)
  halt.rotation.set(0.16, Math.PI, -Math.PI / 2)
  halt.userData.signal = true
  return (s, lift, sequence) => {
    const a = s.access
    const extent = sequence?.lid ?? (role === 'commander' ? s.hatch : (a?.lids?.[role] ?? 0))
    const weight = sequence?.tension ?? a?.grips?.[role] ?? 0
    // Lors du franchissement la poulie remonte contre le cadre. La
    // poignée redescend à portée de main une fois le puits dégagé.
    const park = sequence?.stow ?? 0
    const lateral = k * (0.226 + (role === 'driver' ? -0.164 : 0.072) * park)
    const forward = -0.279 - (role === 'commander' ? 0.035 : 0.146) * park
    head.position.set(x + lateral, y + 0.219 + lift, z + forward)
    const pull = weight * (1 - extent)
    const sway = sequence ? 0 : strapSway(s, role, weight)
    grip.position.set(
      x + lateral - k * 0.038 * weight,
      y + lift + 0.045 - 0.206 * pull + 0.061 * park,
      z + forward - 0.088 * weight + sway,
    )
    target.position.copy(grip.position)
    target.userData.weight = weight
    grip.visible = head.visible = extent > 0.005 || weight > 0.005
    ribbon(head, grip, weight, sway)
    const signal = s.silentDrill
    const age = s.time - signal?.signalAt
    halt.position.set(x - 0.26, y + lift + 0.082, z - 0.261)
    halt.userData.weight =
      role === 'commander' && signal?.active && signal.signalAt != null
        ? ramp(age, 0, 0.27) * (1 - ramp(age, 2.15, 2.6))
        : 0
    return (side) => (side === k && weight > 0 ? target : side === -1 && halt.userData.weight ? halt : null)
  }
}

// La sangle n'agit que sur le haut du corps. Le bassin reste au fond
// du siège et les gants sont résolus à nouveau sur leurs appuis.
export function seatMotion(s, role) {
  const speed = s.speed || 0
  const g = s.bodyLoad || {}
  const horizontal = (s.roll || 0) * -0.32 + (s.steering || 0) * speed * 0.003
  const longitudinal = (s.pitch || 0) * 0.31 + (g.accel || 0) * 0.012
  const t = role === 'driver' ? 0 : s.turret || 0
  const c = Math.cos(t),
    d = Math.sin(t)
  const roll = clamp(horizontal * c - longitudinal * d, -0.096, 0.096)
  const pitch = clamp(longitudinal * c + horizontal * d, -0.13, 0.13)
  const bounce = clamp((g.jolt || 0) * -0.011, -0.042, 0.042)
  return { roll, pitch, bounce }
}

export function crossingPose(s, role, c, board) {
  const { distance, climb } = crossingTime(c, s.time)
  const [side, , , , delay] = routes[role]
  const p = board(role, delay + 3 + climb)
  if (c.exit && c.openAt && p.lower > 0.5) {
    // Une trappe déjà ouverte ne se referme pas sur l'équipier qui sort.
    p.lid = Math.max(c.openAt, p.lid)
    if (role === 'commander')
      p.y += 0.715 * clamp((c.openAt - 0.34) / 0.66, 0, 1) * (1 - ramp(s.time - c.start, 0, 1))
  }
  if (distance >= 1) return p
  const points = c.path,
    total = points.at(-1)[2],
    stride = distance * total
  const where = (d) => {
    const i = Math.max(
      1,
      points.findIndex(([, , l]) => l >= Math.min(d, total)),
    )
    const [x, z, a] = points[i - 1]
    const [x1, z1, b] = points[i] ?? [x, z, 1]
    const mix = clamp((d - a) / (b - a), 0, 1)
    return [lerp(x, x1, mix), lerp(z, z1, mix)]
  }
  const [x, z] = where(stride)
  const [x0, z0] = where(stride - 0.47)
  const [x1, z1] = where(stride + 0.47)
  const walkYaw = Math.atan2(x0 - x1, z0 - z1)
  const post = turn(s.yaw - c.yaw, walkYaw, ramp(distance, 0, 0.26))
  const yaw = turn(post, (side * Math.PI) / 2, ramp(distance, 0.68, 0.99))
  const moving = ramp(distance, 0, 0.2) * (1 - ramp(distance, 0.71, 0.99))
  return {
    ...p,
    x,
    z,
    yaw,
    lean: p.lean * ramp(distance, 0.42, 1),
    reach: p.reach * ramp(distance, 0.62, 1),
    stride,
    motion: 'walk',
    walkWeight: moving,
    feet: walkingFeet(stride).map((o) => ({
      offset: o.offset * moving,
      height: o.height * moving,
      roll: o.roll * moving,
    })),
    ground: 1 - ramp(distance, 0.73, 1),
    distance,
  }
}

export function setActor(actor, root, s, p, role, azimuth, height) {
  const ground = p.ground || 0
  const turn = role === 'driver' ? 0 : azimuth * (1 - ground)
  const position = vec(p.x, p.y, p.z).applyAxisAngle(up, turn)
  const angle = p.yaw + turn
  actor.root.rotation.set(0, angle, 0)
  actor.root.position.copy(position)
  if (p.y > 0.4 || p.lower > 0) return
  const align = 1 - ramp(p.y, 0, 0.4)
  if (align <= 0) return
  const q = root.quaternion.clone().invert()
  const at = vec(position.x, 0, position.z).applyAxisAngle(up, -s.yaw)
  at.y = height(at.x + s.x, at.z + s.z) - s.y
  actor.root.position.lerp(at.applyQuaternion(q).add(vec(0, p.y, 0)), align)
  actor.root.quaternion.slerp(q.multiply(new T.Quaternion().setFromAxisAngle(up, angle - s.yaw)), align)
}

export function eyePoint(head, point) {
  return point.set(0, 0, -0.081 - (head.userData.forward || 0)).applyMatrix4(head.matrixWorld)
}

export function eyesCamera(actor, pose, camera) {
  // Position au niveau des yeux du casque, même après déplacement du
  // bassin et flexion du dos. Masquer le visage du seul équipier filmé.
  const head = actor.head
  head.updateWorldMatrix(true, false)
  eyePoint(head, camera.position)
  const face = actor.root.getWorldQuaternion(new T.Quaternion())
  const left = actor.arms[0].hand.getWorldPosition(vec())
  const right = actor.arms[1].hand.getWorldPosition(vec())
  const midpoint = left.lerp(right, 0.5).sub(camera.position).applyQuaternion(face.clone().invert())
  const wrist = Math.atan2(midpoint.y, Math.max(0.042, -midpoint.z))
  const watch = ramp(pose.lookDown, 0, 0.47)
  let pitch = lerp(-0.18 - pose.lookDown, clamp(wrist + 0.095, -1.47, 0.15), watch * 0.21)
  pitch *= 1 - pose.sit
  if (pose.ground) pitch *= ramp(pose.distance, 0, 0.85)
  camera.quaternion.copy(face).multiply(new T.Quaternion().setFromEuler(new T.Euler(pitch, 0, 0, 'YXZ')))
  camera.fov = Math.min(105, 79 / Math.sqrt(Math.min(1, camera.aspect)))
  camera.updateProjectionMatrix()
}

export function followCamera(root, actor, role, camera) {
  const focus = actor.root.localToWorld(vec(0, 0.92, 0))
  const facing = routes[role][0]
  const angle = role === 'driver' ? -1.15 : role === 'commander' ? 0.92 : -0.88
  const aim = vec(2.56 * facing, 1.39, angle).applyQuaternion(root.quaternion)
  camera.position.copy(focus).add(aim)
  camera.lookAt(focus)
}
