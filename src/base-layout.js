// Plan en mètres. Même emprise pour les murs visibles et la collision au sol.
export const roomZ = 821.8
export const roomWalls = []
for (const side of [-1, 1]) {
  for (const sign of [-1, 1]) {
    roomWalls.push([side * 7.12, roomZ + sign * 2.98, 4.52, 0.12])
    roomWalls.push([side * 4.92, roomZ + sign * 2.03, 0.12, 1.88])
  }
}
export const furniture = [
  [7.63, roomZ, 1.24, 2.7],
  [-7.63, roomZ, 1.24, 2.7],
  ...[-1, 1].flatMap((side) => [
    [side * 9.36, 821.4, 1.22, 4.2],
    [side * 9.36, 812.35, 1.55, 4.44],
    [side * 9.35, 828.76, 1.46, 7.53],
  ]),
]
const solids = [...roomWalls, ...furniture]
export function baseBlocked(x, z, radius = 0) {
  if (z < 810 - radius || z > 833 + radius || Math.abs(x) < 4.8 - radius || Math.abs(x) > 11 + radius)
    return false
  return solids.some(
    ([cx, cz, w, d]) =>
      Math.hypot(Math.max(0, Math.abs(x - cx) - w / 2), Math.max(0, Math.abs(z - cz) - d / 2)) <= radius,
  )
}
export function stationAt(walker) {
  if (!walker) return null
  const { x, z } = walker
  if (x > 5.56 && x < 8.9 && Math.abs(z - 812.35) < 1.9) return 'locker'
  if (Math.abs(x) > 5.2 && Math.abs(x) < 8.88 && Math.abs(z - roomZ) < 1.92) return x > 0 ? 'radio' : 'table'
  return null
}
