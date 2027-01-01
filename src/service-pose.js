import * as T from 'three'
import { colors } from './forge.js'
import { walkingFeet } from './footwork.js'
const { smoothstep, lerp } = T.MathUtils
// Les prises de maintenance du Bélier fictif sont définies une seule fois
// dans le repère de la caisse. +Z dans le repère de la prise pointe dehors.
const points = []
for (const side of [-1, 1]) {
  for (const i of [0, 1, 3, 5, 6])
    points.push({
      key: 'tracks',
      x: 1.858 * side,
      y: i === 0 || i === 6 ? 0.92 : 0.79,
      z: i * 0.878 - 2.58,
      angle: (side * Math.PI) / 2,
      dip: 0.42,
      bend: 0.57,
    })
  for (const x of [0.48, 1.14]) {
    points.push({ key: 'engine', x: side * x, y: 1.28, z: 3.507, angle: 0, dip: 0.08, bend: 0.36 })
    points.push({ key: 'radio', x: side * x, y: 1.065, z: -3.635, angle: Math.PI, dip: 0.205, bend: 0.46 })
  }
}
export function serviceSockets(f, root) {
  for (const p of points) {
    // Les pièces fixes sont fusionnées avec la caisse par matériau.
    const at = (x, y, z) => [
      p.x + x * Math.cos(p.angle) + z * Math.sin(p.angle),
      p.y + y,
      p.z + z * Math.cos(p.angle) - x * Math.sin(p.angle),
    ]
    const axis = Math.abs(Math.sin(p.angle)) > 0.5
    const end = axis ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]
    const across = axis ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]
    f.bevel(root, colors.olive, ...at(0, 0, -0.076), 0.164, 0.125, 0.129, 0, p.angle)
    f.round(root, colors.rim, ...at(0, 0, -0.021), 0.052, 0.034, 0.052, ...end)
    f.nut(root, colors.steel, ...at(0, 0, 0.005), 0.023, 0.024, 0.023, ...end)
    f.bevel(root, colors.olive, ...at(-0.32, 0.1, -0.078), 0.19, 0.09, 0.158, 0, p.angle)
    f.round(root, colors.rim, ...at(-0.32, 0.105, 0.006), 0.02, 0.17, 0.02, ...across)
  }
}
// Le déplacement vers la prise et le retour sont une animation locale.
// Le point de départ du joueur reste réservé pendant les cinq secondes.
export function servicePose(s, w, key, progress, height) {
  const matrix = new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(s.pitch ?? 0, -s.yaw, s.roll ?? 0, 'YXZ'))
    .setPosition(s.x, s.y, s.z)
  let best = Infinity,
    at,
    station,
    face
  for (const p of points) {
    if (p.key !== key) continue
    const angle = p.angle - s.yaw
    const v = new T.Vector3(p.x, p.y, p.z).applyMatrix4(matrix)
    const x = v.x + 0.63 * Math.sin(angle) - 0.15 * Math.cos(angle)
    const z = v.z + 0.63 * Math.cos(angle) + 0.15 * Math.sin(angle)
    const d = Math.hypot(w.x - x, w.z - z)
    if (d >= best) continue
    best = d
    at = { x, z }
    face = angle
    const y = v.y - height(x, z)
    station = {
      handle: true,
      target: { x: 0.15, y, z: -0.63 },
      support: { x: -0.17, y: y + 0.105, z: -0.615 },
      bend: p.bend,
      dip: p.dip,
    }
  }
  if (!at) return
  const phase = Math.min(progress, 1 - progress)
  const approach = smoothstep(phase, 0, 0.265)
  const reach = smoothstep(phase, 0.265, 0.33)
  const x = lerp(w.x, at.x, approach),
    z = lerp(w.z, at.z, approach)
  const delta = face + w.yaw
  const yaw = -w.yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * smoothstep(phase, 0, 0.24)
  const stride = best * approach
  const weight = Math.min(1, best * 4) * Math.sin(Math.PI * approach)
  const feet = walkingFeet(stride).map((foot) => ({
    height: foot.height * weight,
    offset: foot.offset * weight,
    roll: foot.roll * weight,
  }))
  return {
    x,
    z,
    yaw,
    feet,
    reach,
    service: station,
    tool: reach > 0 ? 'wrench' : null,
    motion: reach > 0 ? 'repair' : 'walk',
    walkWeight: weight,
  }
}
