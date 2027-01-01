// Géométrie commune à la simulation, au paysage et à la carte. Coordonnées en mètres.
export const garage = { x: 0, z: 820 }
export const route = [
  { x: 0, z: 450, label: 'Belvédère' },
  { x: 85, z: 80, label: 'La Carrière' },
  { x: -55, z: -360, label: 'Convoi Iris' },
  { x: 45, z: -820, label: 'Poste de secours' },
]
export const trainingGoal = { x: 0, z: 720, label: 'Pas de tir' }
export const trainingTargets = [-38, 12, 45].map((x, i) => ({ x, z: 640 - i * 22, stage: 0 }))
export const targets = [
  { x: 55, z: -30, stage: 1 },
  { x: 118, z: -66, stage: 1 },
  { x: -93, z: -485, stage: 2 },
  { x: -35, z: -455, stage: 2 },
  { x: 3, z: -515, stage: 2 },
]

function smooth(t) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}
export function roadX(z) {
  let x = 0
  for (let i = 1; i < route.length; i++) {
    const from = route[i - 1],
      to = route[i]
    x += (to.x - from.x) * smooth((from.z - z - 42) / (from.z - to.z - 84))
  }
  return x
}
export function onRoad(x, z) {
  return Math.abs(x - roadX(z)) < 6.5 || (Math.abs(x) < 20 && z > 780 && z < 842)
}
export function height(x, z) {
  const away = Math.abs(x - roadX(z))
  const rough = smooth((away - 10) / 195)
  const hills =
    23 * Math.sin(x / 113) * Math.cos(z / 105) +
    17 * Math.sin(z / 75 + x / 79) +
    2.8 * Math.cos(x / 27 - z / 32)
  const road = 7 * Math.sin(z / 168) + 2.3 * Math.cos(z / 68)
  return road * smooth((740 - z) / 200) + hills * rough * (0.17 + 0.83 * smooth((away - 82) / 130))
}

// Bâtiments fictifs, axes parallèles au quadrillage de la carte.
export const buildings = []
for (const [cx, cz, n] of [
  [-130, 682, 5],
  [160, 505, 6],
  [-87, 293, 3],
  [195, 188, 5],
  [-210, -40, 6],
  [165, -257, 5],
  [-205, -545, 4],
  [135, -720, 5],
  [-48, -890, 4],
  [-535, 351, 7],
  [603, 292, 6],
  [-460, -445, 5],
  [532, -420, 6],
]) {
  for (let i = 0; i < n; i++) {
    buildings.push({
      x: cx + ((i % 3) - 1) * 29,
      z: cz + Math.floor(i / 3) * 35 + (i % 2) * 6,
      w: 12 + (i % 4) * 2,
      d: 9 + (i % 3) * 2,
      h: i % 3 ? 5.7 : 3.8,
    })
  }
}
// Emprise au sol des éléments fixes qui bordent les haltes.
const obstacles = [
  ...buildings,
  { x: route[0].x - 18, z: route[0].z - 13, w: 4.3, d: 4.3 },
  { x: route[2].x - 9.6, z: route[2].z + 1, w: 2.7, d: 6.5 },
  { x: route[2].x + 10.1, z: route[2].z + 16, w: 2.7, d: 6.5 },
  { x: route[3].x + 14.5, z: route[3].z + 12, w: 2.7, d: 6.5 },
  ...[0, 1, 2].map((n) => ({ x: route[3].x - 17 - n * 11, z: route[3].z - 6, w: 8, d: 13 })),
]
export function blocked(x, z, radius = 2) {
  if (Math.max(Math.abs(x), Math.abs(z)) + radius > 998) return true
  if (
    z > 805 - radius &&
    z < 834 + radius &&
    (Math.abs(Math.abs(x) - 10) < radius + 0.2 || (Math.abs(x) < 10 && z > 834 - radius))
  )
    return true
  return obstacles.some((b) => Math.abs(x - b.x) < b.w / 2 + radius && Math.abs(z - b.z) < b.d / 2 + radius)
}
