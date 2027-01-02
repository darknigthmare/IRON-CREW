import { roadSites } from './road-events.js'
import { watchPosts } from './watch-posts.js'
import * as THREE from 'three'
import { rng } from './world-art.js'

// Une cellule contient ses propres arbres, y compris les bordures qui la
// traversent. Les mêmes graines servent à pied, en vue aérienne et en replay.
const side = 96
// Deux coordonnées sur 16 bits couvrent ±1 048 km au pas le plus fin de 32 m.
const key = (i, j) => (i << 16) | (j & 0xffff)

export function roadDistance({ roadX, branchAt, roadScale }, x, z) {
  const lane = Math.abs(x - roadX(z)) / roadScale(z)
  const fork = branchAt(z)
  return fork ? Math.min(lane, Math.abs(x - fork.xAt(z)) / roadScale(z, true)) : lane
}

// Échantillonner une fois par mètre le profil des deux voies à hauteur du
// joueur. Chaque brin d'herbe n'a alors que deux interpolations à faire.
export function vergeProfile(region, reach) {
  const size = 2 * reach + 6
  const road = new Float64Array(size)
  const bypass = new Float64Array(size)
  const scale = new Float64Array(size)
  const otherScale = new Float64Array(size)
  let origin
  function move(center) {
    origin = center - reach - 2
    for (let i = 0; i < size; i++) {
      const z = i + origin
      road[i] = region.roadX(z)
      bypass[i] = region.alternateX(z)
      scale[i] = region.roadScale(z)
      otherScale[i] = region.roadScale(z, true)
    }
  }
  function distance(x, z) {
    const i = Math.floor(z) - origin,
      f = z - (i + origin)
    const a = road[i] + f * (road[i + 1] - road[i])
    const b = bypass[i] + f * (bypass[i + 1] - bypass[i])
    const da = scale[i] + f * (scale[i + 1] - scale[i])
    const db = otherScale[i] + f * (otherScale[i + 1] - otherScale[i])
    return Math.min(Math.abs(x - a) / da, Math.abs(x - b) / db)
  }
  return { move, distance }
}

function parcels(t) {
  return [...t.buildings, ...t.landmarks, ...t.outposts, ...t.places]
}

// Prés du troupeau et couloir de vue entre la route et un fanion de veille.
// Les jeux d'essai réduits n'ont pas de route complète.
function openings(terrain) {
  if (!terrain.route || !terrain.roadScale) return []
  const meadows = roadSites(terrain)
    .filter((p) => p.kind === 'herd')
    .flatMap((p) =>
      (terrain.branchAt(p.z) ? [terrain.roadX, terrain.alternateX] : [terrain.roadX]).map((lane) => ({
        x: lane(p.z),
        z: p.z,
        w: 56,
        d: 22,
      })),
    )
  const views = watchPosts(terrain).map((p) => ({
    x: p.x - (p.side * (p.offset - 7)) / 2,
    z: p.z,
    w: p.offset + 1,
    d: 70,
  }))
  return [...meadows, ...views]
}

// Garder le lieu-dit visible depuis la route, sans arbre planté devant.
const glade = ({ x, z, w, d, side, offset }) => ({
  x: x - (side * (offset - 7)) / 2,
  z,
  w: w + offset - 7,
  d: d + 12,
})

// Indexer les empreintes une fois, même lorsque celles-ci coupent les
// limites de plusieurs cellules. Les clés ont les deux coordonnées signées.
export function reservation(terrain) {
  const lift = terrain.landmarks.find((item) => item.kind === 'lift')
  const pylon = terrain.landmarks.find((item) => item.kind === 'pylon')
  const grid = new Map()
  const stations = terrain.route.map(({ x, z }) => ({ x, z, w: 86, d: 43 }))
  for (const item of [...parcels(terrain), ...stations, ...terrain.places.map(glade), ...openings(terrain)]) {
    const x0 = item.x - item.w / 2 - 4,
      x1 = item.x + item.w / 2 + 4
    const z0 = item.z - item.d / 2 - 4,
      z1 = item.z + item.d / 2 + 4
    for (let i = Math.floor(x0 / 32); i <= Math.floor(x1 / 32); i++)
      for (let j = Math.floor(z0 / 32); j <= Math.floor(z1 / 32); j++) {
        const id = key(i, j)
        if (!grid.has(id)) grid.set(id, [])
        grid.get(id).push({ x0, x1, z0, z1 })
      }
  }
  return (x, z) => {
    if (z > 775 && Math.abs(x) < 27) return true
    if (lift && pylon && x >= lift.x && x <= pylon.x) {
      const line = lift.z + ((pylon.z - lift.z) * (x - lift.x)) / (pylon.x - lift.x)
      if (Math.abs(z - line) < 8) return true
    }
    const lot = grid.get(key(Math.floor(x / 32), Math.floor(z / 32)))
    if (lot) for (const b of lot) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true
    return false
  }
}

function inSightline(x, z, t) {
  // Inclure le débattement des disques, y compris les exercices de l'éditeur.
  for (const p of t.route) {
    const dist = p.z - z
    if (dist >= -68 && dist <= 14 && Math.abs(x - t.roadX(z)) < 16) return true
    if (dist >= 0 && dist < 175 && Math.abs(x - p.x) < 15 + dist * 0.44) return true
  }
  for (const target of t.trainingTargets) {
    const from = t.trainingGoal
    const a = (z - from.z) / (target.z - from.z)
    if (a >= -0.24 && a <= 1.26 && Math.abs(x - from.x - (target.x - from.x) * a) < 15) return true
  }
  return false
}

function seedAt(i, j, seed) {
  return Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ seed
}

function grow(region, reserved) {
  const { height, bounds, waterLevel } = region
  const alpine = region.id === 'cimes',
    delta = region.id === 'delta'
  const seed = alpine ? 2789 : delta ? 8849 : 12345
  return (i, j) => {
    const trees = []
    const x0 = i * side,
      z0 = j * side
    const rand = rng(seedAt(i, j, seed))
    function plant(x, z, size, species, shrub = false) {
      if (
        x < bounds.minX ||
        x > bounds.maxX ||
        z < bounds.minZ ||
        z > bounds.maxZ ||
        roadDistance(region, x, z) < (shrub ? 8.7 : 11.2) ||
        reserved(x, z) ||
        inSightline(x, z, region)
      )
        return
      const y = height(x, z)
      if (delta && y < waterLevel + 1.45) return
      if (alpine) {
        // La forêt s'éclaircit vers la limite des arbres. Les hauts cols
        // gardent quelques pins, les escarpements restent nus.
        if (y > 218 + rand() * 54) return
        const dx = height(x + 3, z) - height(x - 3, z)
        const dz = height(x, z + 3) - height(x, z - 3)
        if (dx * dx + dz * dz > 6 ** 2) return
        size *= Math.max(0.58, 1 - Math.max(0, y - 146) * 0.0035)
      }
      const tint = new THREE.Color()
      if (alpine) tint.setScalar(0.68 + rand() * 0.27)
      else {
        const autumn = 0.5 + 0.5 * Math.sin(x / 58 + z / 157)
        tint.setHSL(0.154 + rand() * 0.067 - autumn * 0.055, 0.16 + rand() * 0.27, 0.54 + rand() * 0.31)
        if (delta) tint.multiplyScalar(0.84)
      }
      const w = size * (alpine || species ? 0.51 : 1) * (0.73 + 0.34 * rand())
      const h = size * (shrub ? 0.44 : 1)
      trees.push({ x, y, z, w, h, species, shrub, tint, yaw: rand() * Math.PI * 2 })
    }

    // Les clairières et massifs suivent deux longueurs d'onde traversant les
    // cellules. Les semis sont stratifiés pour éviter les troncs superposés.
    for (let a = 0; a < side; a += 12)
      for (let b = 0; b < side; b += 12) {
        const x = x0 + a + 1.75 + rand() * 8.5
        const z = z0 + b + 1.75 + rand() * 8.5
        const cover =
          Math.sin(x / 64 + z / 105) * Math.cos(z / 53 - x / 151) + 0.48 * Math.sin(z / 33 + x / 28)
        const density = (alpine ? 0.46 : delta ? 0.09 : 0.2) + cover * (delta ? 0.18 : 0.53)
        if (rand() < density) plant(x, z, 9.5 + rand() * 11, rand() < 0.19 ? 1 : 0)
      }

    // Haies de peupliers alignées sur les parcelles du shader du Val d'Orne.
    if (!alpine && !delta) {
      const field = Math.ceil((x0 + 43) / 116)
      const row = field * 116 - 43
      if (row < x0 + side) {
        for (let plot = Math.floor((z0 + 43) / 84); plot <= Math.floor((z0 + side + 43) / 84); plot++) {
          const hedge = rng(seedAt(field, plot, 9313))
          if (hedge() < 0.52) continue
          for (let k = 0; k < 8; k++) {
            const z = plot * 84 - 43 + 6 + k * 10
            if (z >= z0 && z < z0 + side) plant(row + rand() * 3, z, 13 + rand() * 6, 1)
          }
        }
      }
    }

    // Attribuer chaque plant de bordure à la seule cellule qui contient son
    // tronc. À une jonction les deux pistes se partagent la même rangée.
    for (let z = z0 + 4; z < z0 + side; z += 8) {
      const main = region.roadX(z),
        alternate = region.alternateX(z)
      function verge(center, lane) {
        const stretch = region.roadScale(z, lane === 1)
        if (center < x0 - 26 * stretch || center > x0 + side + 26 * stretch) return
        const edge = rng(seedAt(lane, z, seed))
        for (const dir of [-1, 1]) {
          const x = center + dir * (10 + edge() * 3) * stretch
          const tree = x + dir * (1.5 + edge() * 11) * stretch
          const sapling = edge() < (delta ? 0.24 : 0.53)
          if (x >= x0 && x < x0 + side && Math.sin(z / 31 + dir) > -0.2) plant(x, z, 3 + rand() * 4, 0, true)
          if (tree >= x0 && tree < x0 + side && sapling) plant(tree, z, 10 + rand() * 9, rand() < 0.3 ? 1 : 0)
        }
      }
      verge(main, 0)
      if (Math.abs(main - alternate) > 31) verge(alternate, 1)
    }
    if (x0 <= 22 && x0 + side > -22 && z0 <= 773 && z0 + side > 731) {
      for (const dir of [-1, 1])
        for (let k = 0; k < 8; k++) {
          const z = 773 - k * 6,
            x = dir * (18 + (k % 2) * 4)
          if (z < z0 || z >= z0 + side || x < x0 || x >= x0 + side) continue
          plant(x, z, 12 + rand() * 5, 0)
          plant(dir * 16.5, z, 4 + rand() * 2.5, 0, true)
        }
    }
    return { x: x0 + side / 2, z: z0 + side / 2, trees }
  }
}

export function woodland(region, reserved = reservation(region)) {
  const populate = grow(region, reserved)
  const cells = new Map()
  const { minX, maxX, minZ, maxZ } = region.bounds
  return (cx, cz, limit) => {
    const reach = limit + side * Math.SQRT1_2
    for (const [id, cell] of cells) if ((cell.x - cx) ** 2 + (cell.z - cz) ** 2 > reach ** 2) cells.delete(id)
    const firstX = Math.floor(Math.max(minX, cx - reach) / side)
    const firstZ = Math.floor(Math.max(minZ, cz - reach) / side)
    const lastX = Math.floor(Math.min(maxX, cx + reach) / side)
    const lastZ = Math.floor(Math.min(maxZ, cz + reach) / side)
    for (let i = firstX; i <= lastX; i++)
      for (let j = firstZ; j <= lastZ; j++) {
        const x = (i + 0.5) * side,
          z = (j + 0.5) * side
        if ((x - cx) ** 2 + (z - cz) ** 2 > reach ** 2) continue
        const id = key(i, j)
        if (!cells.has(id)) cells.set(id, populate(i, j))
      }
    return cells
  }
}

// Carte locale d'occlusion des pieds d'arbres et fondations. La fenêtre se
// déplace par multiples du texel (2 m) et ne prélève jamais de copie répétée.
export function canopyShade(region) {
  const size = 512
  const pixels = new Uint8Array(size * size)
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  const origin = new THREE.Vector2()
  texture.userData.origin = origin
  const lots = parcels(region)
  let reach

  function shade(x, z, w, h, opacity) {
    const u = (x - origin.x) * 0.5 + (size - 1) / 2
    const v = (z - origin.y) * 0.5 + (size - 1) / 2
    const x0 = Math.max(0, Math.ceil(u - w)),
      x1 = Math.min(size - 1, Math.floor(u + w))
    const y0 = Math.max(0, Math.ceil(v - h)),
      y1 = Math.min(size - 1, Math.floor(v + h))
    for (let j = y0; j <= y1; j++) {
      const row = 1 - ((j - v) / h) ** 2
      for (let i = x0; i <= x1; i++) {
        const d = row - ((i - u) / w) ** 2
        if (d > 0) pixels[j * size + i] *= 1 - opacity * d * d
      }
    }
  }

  function refresh(cells, cx, cz, limit) {
    const x = Math.round(cx / side) * side
    const z = Math.round(cz / side) * side
    if (origin.x === x && origin.y === z && reach === limit) return
    origin.set(x, z)
    reach = limit
    pixels.fill(255)
    for (const b of lots) shade(b.x, b.z, b.w / 2, b.d / 2, 0.32)
    for (const cell of cells.values()) {
      for (const t of cell.trees) {
        const r = t.w * 0.32 + t.h * 0.092
        shade(t.x, t.z, r, r, t.shrub ? 0.27 : 0.46)
        if (!t.shrub) {
          const offset = t.h * 0.45
          shade(t.x + offset, t.z + offset, r * 1.22, r * 1.22, 0.26)
        }
      }
    }
    texture.needsUpdate = true
  }
  return { texture, refresh }
}
