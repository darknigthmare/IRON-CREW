import { findPlaces } from './places.js'
import { baseBlocked } from './base-layout.js'
// Référentiel métrique partagé par le serveur, la cabine, la carte et le paysage.
// Les fonctions d'un terrain ne dépendent jamais du salon actif dans la page.
import { bounds as standardBounds, extendedRoad, expandSettlements, relief } from './highlands.js'

const garage = { x: 0, z: 820 }
const trainingGoal = { x: 0, z: 720, label: 'Pas de tir' }
const trainingTargets = [-38, 12, 45].map((x, i) => ({ x, z: 640 - i * 22, stage: 0 }))

const regions = [
  {
    id: 'orne',
    name: 'Val d’Orne',
    subtitle: 'Bocage et carrières',
    sites: [
      [0, 450, 'Belvédère'],
      [85, 80, 'La Carrière'],
      [-55, -360, 'Convoi Iris'],
      [45, -820, 'Poste de secours'],
    ],
    fork: ['Chemin du moulin', -65],
    features: [
      ['mill', 'Moulin', 10, 10],
      ['silo', 'Silos', 16, 10],
    ],
  },
  {
    id: 'cimes',
    name: 'Cimes de Sagne',
    subtitle: 'Cols et forêts de pins',
    sites: [
      [-112, 370, 'Col Blanc'],
      [150, -20, 'La Mine'],
      [-154, -423, 'Convoi des Pins'],
      [62, -820, 'Refuge'],
    ],
    fork: ['Corniche ouest', -117],
    features: [
      ['lift', 'Téléphérique', 17, 10],
      ['radar', 'Vigie', 12, 12],
    ],
  },
  {
    id: 'delta',
    name: 'Delta des Forges',
    subtitle: 'Digues et chenaux',
    sites: [
      [124, 395, 'Écluse'],
      [-175, -40, 'Les Docks'],
      [95, -405, 'Convoi du Phare'],
      [-120, -820, 'Capitainerie'],
    ],
    fork: ['Digue est', 132],
    features: [
      ['crane', 'Portique', 17, 12],
      ['beacon', 'Phare', 9, 9],
    ],
  },
]
export const MAPS = regions.map(({ id, name, subtitle }) => ({ id, name, subtitle }))

function smooth(t) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}
function interpolate(z, points, before, after) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (z >= b.z) return a.x + (b.x - a.x) * smooth((a.z - z - after) / (a.z - b.z - before - after))
  }
  return points.at(-1).x
}

// Maintenir un plateau devant chaque disque, même pour les étapes inversées
// de l'éditeur et les disques mobiles. Le fond des chenaux reste infranchissable.
function sculpt(id, route, roadX, alternateX) {
  const elevations = (
    id === 'chaine' ? [0, 5, 14, 34, 11, 118, 46, 216, 132] : [0, 24, 55, 33, 7, 86, 155, 94, 182]
  ).map((x, i) => ({
    x,
    z: i ? route[i - 1].z : trainingGoal.z,
  }))
  return (x, z, centre = roadX(z), other = alternateX(z)) => {
    const distance = Math.min(Math.abs(x - centre), Math.abs(x - other))
    const backcountry = smooth((Math.max(-z, Math.abs(x)) - 940) / 370)
    if (id === 'orne') {
      const rough = smooth((distance - 10) / 195)
      let hills =
        23 * Math.sin(x / 113) * Math.cos(z / 105) +
        17 * Math.sin(z / 75 + x / 79) +
        2.8 * Math.cos(x / 27 - z / 32)
      if (backcountry && distance > 82) {
        const blend = backcountry * smooth((distance - 82) / 185)
        hills += blend * (77 * relief(x, z) - 0.88 * hills)
      }
      const road = 7 * Math.sin(z / 168) + 2.3 * Math.cos(z / 68)
      const rise = smooth((-1000 - z) / 960) * (27 + 23 * Math.cos(z / 645))
      const verge = Math.max(0, distance - 48 * smooth((-1000 - z) / 100))
      return (
        rise + road * smooth((740 - z) / 200) + hills * rough * (0.17 + 0.83 * smooth((verge - 82) / 130))
      )
    }
    let verge = distance,
      flats = -Infinity
    for (const p of route) {
      if (z > p.z + 490 || z < p.z - 605) continue
      const offset = Math.max(0, z - p.z - 28, p.z - z - 165)
      const dx = x - p.x
      verge = Math.min(verge, Math.sqrt(dx * dx + offset * offset))
      if (id === 'delta') flats = Math.max(flats, Math.min(76 - Math.abs(dx), p.z + 45 - z, z - p.z + 185))
    }
    if (id === 'cimes' || id === 'chaine') {
      let ridge =
        168 + 63 * Math.cos(z / 95 + x / 151) + 35 * Math.sin(x / 47 - z / 75) + 9 * Math.sin(x / 23 + z / 19)
      if (backcountry && verge > 72) {
        const spur = 105 + 215 * Math.abs(relief(x, z)) + 74 * relief(z * 1.65, x * 1.65)
        ridge += backcountry * (spur - ridge * 0.87)
      }
      return interpolate(z, elevations, 28, 158) + ridge * smooth((verge - 72) / 337)
    }
    const width = 34 + 10 * Math.sin(z / 62) + 7 * Math.cos(z / 41)
    const banks = verge - Math.max(width + 29 * smooth((-975 - z) / 120), 75 * smooth((z - 472) / 65))
    const marsh =
      Math.sin(z / 22 + x / 13) * 3 + Math.cos(z / 17 - x / 30) * 4 + Math.sin(z / 46 + x / 49) * 7
    const shore = smooth((Math.min(banks, -flats) - Math.max(0, marsh) + 9) / 22)
    let tide = 2.2 * Math.sin(x / 102 + z / 115) + 1.4 * Math.cos(x / 65 - z / 77) + 1.3 * Math.sin(z / 45)
    if (shore && (backcountry || verge > 140)) {
      // Marais et bras de mer à l’est, polders plus élevés à l’ouest.
      const polder = 3.25 + 11 * relief(x, z) - x / 925 + marsh * 0.084
      const blend = Math.max(backcountry, smooth((verge - 140) / 180))
      tide += blend * (polder - tide)
    }
    return (
      0.6 * smooth((600 - z) / 70) * (1 + Math.sin(z / 63)) -
      shore * (5.6 - tide * smooth((verge - 110 + 98 * backcountry) / 125))
    )
  }
}

const villages = [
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
]
function settlements(id, route, roadX, branch, height) {
  const buildings = []
  const clusters =
    id === 'orne'
      ? villages
      : [
          [-56, 700, 3],
          [55, 660, 3],
          ...route.flatMap(({ x, z }, i) => [
            [x - 63, z + 19, 1],
            [x + 63, z - 76, 1],
            [x - 63, z - 127, 1],
            [x + (i % 2 ? 108 : -108), z - 85, 5],
          ]),
        ]
  for (const [cx, cz, n] of clusters) {
    for (let i = 0; i < n; i++) {
      const x = cx + (n === 1 ? 0 : (i % 3) - 1) * (id === 'orne' ? 29 : 21),
        z = cz + Math.floor(i / 3) * 35 + (i % 2) * 6
      const w = 12 + (i % 4) * 2,
        d = 9 + (i % 3) * 2,
        h = i % 3 ? 5.7 : 3.8
      if (id !== 'orne') {
        if (height(x, z) < -1) continue
        if (route.some((p) => Math.abs(p.x - x) < 55 + w / 2 && Math.abs(z - p.z + 67) < 108)) continue
        if (Math.min(Math.abs(x - roadX(z)), Math.abs(x - branch.xAt(z))) < 32) continue
        if (
          [-1, 1].some((a) =>
            [-1, 1].some((b) => Math.abs(height(x + (a * w) / 2, z + (b * d) / 2) - height(x, z)) > 1),
          )
        )
          continue
      }
      buildings.push({ x, z, w, d, h })
    }
  }
  return buildings
}
function createTerrain({ id, name, subtitle, sites, fork, features }) {
  const bounds =
    id === 'chaine' ? Object.freeze({ minX: -8000, maxX: 8000, minZ: -15000, maxZ: 1000 }) : standardBounds
  const route = sites.map(([x, z, label]) => ({ x, z, label }))
  const roads = [{ x: 0, z: 649 }, ...route]
  const academyX = (z) => interpolate(z, roads, 42, 42)
  const start = route[0].z - 24,
    end = route[1].z + 34
  const branch = {
    name: fork[0],
    start,
    end,
    xAt(z) {
      const t = (start - z) / (start - end)
      return academyX(z) + (t <= 0 || t >= 1 ? 0 : fork[1] * Math.sin(Math.PI * t) ** 2)
    },
  }
  const roadsNetwork = extendedRoad(id, route, academyX, branch)
  const { roadX, alternateX, roadScale } = roadsNetwork
  const outposts = route.slice(4).map(({ x, z, label }, i) => ({
    kind: 'north' + i,
    label,
    x: x - 30,
    z: z + 6,
    w: 16,
    d: 16,
  }))
  const landmarks = features.map(([kind, label, w, d], i) => {
    const z = i ? route[2].z + 9 : 573
    return { kind, label, w, d, z, x: i ? route[2].x + 55 : roadX(z) + 48 }
  })
  if (id === 'cimes') landmarks.push({ kind: 'pylon', label: 'Station haute', x: 306, z: 534, w: 9, d: 9 })
  const mid = (branch.start + branch.end) / 2
  // Relevés personnels du terrain d'essai, deux monuments et la voie bis.
  const survey = [
    landmarks[0],
    { kind: 'fork', x: branch.xAt(mid), z: mid, label: branch.name },
    landmarks[1],
    ...outposts,
  ]
  const height = sculpt(id, route, roadX, alternateX)
  const buildings = settlements(id, route.slice(0, 4), roadX, branch, height)
  expandSettlements(id, buildings, roadsNetwork, height)
  const targets = [
    [1, -30, 110],
    [1, 33, 146],
    [2, -38, 125],
    [2, 20, 95],
    [2, 58, 155],
  ].map(([stage, dx, dz]) => ({ stage, x: route[stage].x + dx, z: route[stage].z - dz }))
  const obstacles = [
    ...buildings,
    ...landmarks,
    ...outposts,
    { x: route[0].x - 18, z: route[0].z - 13, w: 4.3, d: 4.3 },
    { x: route[2].x - 9.6, z: route[2].z + 1, w: 2.7, d: 6.5 },
    { x: route[2].x + 10.1, z: route[2].z + 16, w: 2.7, d: 6.5 },
    { x: route[3].x + 14.5, z: route[3].z + 12, w: 2.7, d: 6.5 },
    { x: route[5].x + 15, z: route[5].z + 14, w: 2.7, d: 6.5 },
    ...[0, 1, 2].map((n) => ({ x: route[3].x - 17 - n * 11, z: route[3].z - 6, w: 8, d: 13 })),
  ]
  const waterLevel = id === 'delta' ? -2 : null
  const places = findPlaces(id, { route, ...roadsNetwork, height, obstacles, waterLevel })
  obstacles.push(...places)
  // Filtre spatial par bandes de 50 m pour la marche, les chenilles et
  // les projectiles. Une grande empreinte conserve la recherche exhaustive.
  const bands = Array.from({ length: (bounds.maxZ - bounds.minZ) / 50 }, (_, i) =>
    obstacles.filter((o) => Math.abs(o.z - (bounds.minZ + i * 50 + 25)) <= o.d / 2 + 30),
  )
  const water = (x, z) => waterLevel !== null && height(x, z) < waterLevel
  function blocked(x, z, radius = 2) {
    const margin = radius + 2
    if (
      x < bounds.minX + margin ||
      x > bounds.maxX - margin ||
      z < bounds.minZ + margin ||
      z > bounds.maxZ - margin
    )
      return true
    if (baseBlocked(x, z, radius)) return true
    if (
      z > 805 - radius &&
      z < 834 + radius &&
      (Math.abs(Math.abs(x) - 10) < radius + 0.2 || (Math.abs(x) < 10 && z > 834 - radius))
    )
      return true
    if (
      waterLevel !== null &&
      (water(x, z) ||
        (radius > 0 &&
          (water(x + radius, z) || water(x - radius, z) || water(x, z + radius) || water(x, z - radius))))
    )
      return true
    const nearby = radius <= 5 ? bands[Math.floor((z - bounds.minZ) / 50)] : obstacles
    return nearby.some((b) => Math.abs(x - b.x) < b.w / 2 + radius && Math.abs(z - b.z) < b.d / 2 + radius)
  }
  function onRoad(x, z) {
    return (
      Math.abs(x - roadX(z)) < 6.5 * roadScale(z) ||
      (roadsNetwork.branchAt(z) && Math.abs(x - alternateX(z)) < 6.5 * roadScale(z, true)) ||
      (Math.abs(x) < 20 && z > 780 && z < 842)
    )
  }
  return {
    id,
    name,
    subtitle,
    garage,
    trainingGoal,
    trainingTargets,
    route,
    targets,
    bounds,
    outposts,
    ...roadsNetwork,
    branch,
    onRoad,
    height,
    buildings,
    landmarks,
    places,
    survey,
    blocked,
    water,
    waterLevel,
  }
}
const terrains = new Map(regions.map((region) => [region.id, createTerrain(region)]))
// L'expédition a son propre tableau de marche, séparé des chapitres de campagne.
terrains.set(
  'chaine',
  createTerrain({
    ...regions[0],
    id: 'chaine',
    name: 'Chaîne des Marches',
    subtitle: 'Quatre vallées · 16 × 16 km',
    sites: [
      [-98, 404, 'Val des Saules'],
      [93, 48, 'La Tannerie'],
      [-105, -366, 'Pont des Érables'],
      [47, -820, 'Les Épinettes'],
    ],
    fork: ['Chemin du gué', -86],
  }),
)
export const isMapId = (id) => terrains.has(id)
export function terrainFor(mapId = 'orne') {
  if (!isMapId(mapId)) throw new RangeError('Carte invalide')
  return terrains.get(mapId)
}

// Compatibilité avec les parties et les outils du Val d'Orne.
export { garage, trainingGoal, trainingTargets }
export const { route, targets, roadX, height, onRoad, blocked, buildings } = terrainFor()
