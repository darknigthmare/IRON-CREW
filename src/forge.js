// Bibliothèque de pièces du Bélier. Les surfaces sont construites au lancement,
// sans ressources distantes. Une unité géométrique vaut un mètre.
import * as T from 'three'

export const quarter = Math.PI / 2
export const colors = {
  armor: 0x777e56,
  olive: 0x626947,
  light: 0x979471,
  dark: 0x3e4636,
  rubber: 0x202323,
  tire: 0x33302c,
  steel: 0x818682,
  steelLight: 0xbcbeb3,
  rim: 0x535447,
  cream: 0xe7dcb9,
  paint: 0x929785,
  panel: 0x444e4b,
  black: 0x161b1b,
  yellow: 0xe2a843,
  red: 0xc74a35,
  cloth: 0x505c45,
  hide: 0x625848,
  edge: 0x9b9474,
  lens: 0x436369,
}
const paintColors = new Map([
  [colors.armor, 1],
  [colors.olive, 0.66],
  [colors.dark, 0.35],
  [colors.light, 1.33],
  [colors.edge, 1.55],
])
const fabric = new Set([colors.cloth, colors.rubber, colors.black, colors.tire])
export const liveries = { olive: colors.armor, sable: 0xcfa778, ardoise: 0x657785 }

export function group(parent, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

export function paintSurface(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return { map, ctx, w, h }
}

// Pigments en couches, poussière, rayures et pores du métal coulé. Les trois
// cartes d'une même surface dérivent du même champ de hauteur périodique.
function patina(size, woven) {
  let seed = 41
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pixels = size * size
  const pigment = new Uint8ClampedArray(pixels * 4)
  const normal = new Uint8ClampedArray(pixels * 4)
  const grain = new Float32Array(pixels)
  const height = new Float32Array(pixels)
  for (let frequency = 4; frequency <= size; frequency *= 2) {
    const octave = Float32Array.from({ length: frequency * frequency }, () => random() - 0.5)
    const ratio = frequency / size
    const weight = 1 - ratio * 0.38
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y * ratio)
      const fy = y * ratio - row
      const next = ((row + 1) % frequency) * frequency
      for (let x = 0; x < size; x++) {
        const col = Math.floor(x * ratio)
        const fx = x * ratio - col
        const adjacent = (col + 1) % frequency
        const a = octave[row * frequency + col] * (1 - fx) + octave[row * frequency + adjacent] * fx
        const b = octave[next + col] * (1 - fx) + octave[next + adjacent] * fx
        grain[y * size + x] += (a + (b - a) * fy) * weight
      }
    }
  }
  if (!woven) {
    for (let i = 0; i < size * 4; i++) {
      const x = random() * size
      const y = random() * size
      const tilt = random() - 0.5
      const length = 1 + 68 * random() ** 7
      for (let k = 0; k < length; k++) {
        const index = ((Math.floor(y + k * tilt) + size) % size) * size + (Math.floor(x + k) % size)
        grain[index] += random() * 2.45
        height[index] -= random() * 0.23
      }
    }
  }
  for (let i = 0; i < pixels; i++) {
    const x = i % size
    const y = Math.floor(i / size)
    const fiber = Math.sin((x + y) * quarter) * Math.cos((x - y) * quarter * 0.5)
    const v = grain[i]
    const dirt = Math.max(0, -v)
    const brightness = 232 + v * (woven ? 17 : 32) + (woven ? 26 * fiber : 0)
    pigment[4 * i] = brightness
    pigment[4 * i + 1] = brightness - dirt * 9
    pigment[4 * i + 2] = brightness - dirt * 23
    pigment[4 * i + 3] = 255
    height[i] += woven ? 0.14 * fiber + v * 0.06 : v * 0.09
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = x + y * size
      const dx = height[i] - height[((x + 1) % size) + y * size]
      const dy = height[i] - height[x + ((y + 1) % size) * size]
      normal[4 * i] = 128 + dx * 302
      normal[4 * i + 1] = 128 + dy * 302
      normal[4 * i + 2] = normal[4 * i + 3] = 255
    }
  }
  function map(data, space = T.NoColorSpace) {
    const tex = new T.DataTexture(new Uint8Array(data.buffer), size, size)
    tex.colorSpace = space
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.generateMipmaps = true
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.magFilter = T.LinearFilter
    tex.anisotropy = 2
    tex.needsUpdate = true
    return tex
  }
  // Canal vert d'une texture achromatique, lu en espace linéaire pour la rugosité.
  const roughnessMap = map(pigment)
  return { map: map(pigment, T.SRGBColorSpace), normalMap: map(normal), roughnessMap }
}

let steelMaps, clothMaps

// Les détails photographiques prennent le relais des textures procédurales
// une fois décodés. Les images et leurs licences sont livrées avec le jeu.
function detail(material, albedo, relief, gain, low) {
  if (typeof Image === 'undefined') return
  const load = new T.TextureLoader()
  function apply(slot, source) {
    load.load(source, (image) => {
      image.wrapS = image.wrapT = T.RepeatWrapping
      image.anisotropy = low ? 1 : 4
      if (slot === 'map') {
        image.colorSpace = T.SRGBColorSpace
        material.userData.gain = gain
        material.color.multiply(gain)
      }
      material[slot] = image
    })
  }
  apply('map', albedo)
  if (!low) apply('normalMap', relief)
}

function finishes(low) {
  steelMaps ??= patina(512, false)
  clothMaps ??= patina(128, true)
  function material(name, maps, metalness, roughness, color = 0xffffff) {
    const base = { name, color, vertexColors: true, emissive: 0x050605 }
    if (low) return new T.MeshLambertMaterial({ ...base, map: maps.map || null })
    return new T.MeshStandardMaterial({ ...base, ...maps, roughness, metalness, envMapIntensity: 0.65 })
  }
  const materials = {
    armor: material('Peinture du blindage', steelMaps, 0.28, 0.81, liveries.olive),
    metal: material('Acier patiné', steelMaps, 0.48, 0.74),
    fabric: material('Tissu et caoutchouc', clothMaps, 0.02, 0.99),
    hide: material('Cuir', clothMaps, 0.05, 0.86),
    brass: material('Laiton', steelMaps, 0.66, 0.52),
    glass: material('Verre fumé', {}, 0.57, 0.15),
  }
  detail(
    materials.armor,
    new URL('./textures/steel.webp', import.meta.url).href,
    new URL('./textures/steel-normal.webp', import.meta.url).href,
    new T.Color(14.5, 12.2, 20.7),
    low,
  )
  detail(
    materials.hide,
    new URL('./textures/leather.webp', import.meta.url).href,
    new URL('./textures/leather-normal.webp', import.meta.url).href,
    new T.Color(2.4, 4.7, 7.3),
    low,
  )
  return materials
}

// Sections horizontales convexes avec pans coupés. Chaque face possède ses
// propres normales et coordonnées locales pour préserver le pli de la tôle.
export function loft(sections, opening) {
  const apertures = opening ? (Array.isArray(opening[0][0]) ? opening : [opening]) : []
  const verts = [],
    uvs = [],
    indices = []
  const ringSize = sections[0][1].length
  const level = (n) => sections[n][1].map(([x, z]) => [x, sections[n][0], z])
  const first = level(0)
  const clockwise =
    first.reduce((sum, p, i) => {
      const q = first[(i + 1) % ringSize]
      return sum + p[0] * q[2] - p[2] * q[0]
    }, 0) < 0
  function face(points, texture) {
    const start = verts.length / 3
    for (const p of points) verts.push(...p)
    for (const uv of texture) uvs.push(...uv)
    for (let i = 1; i < points.length - 1; i++) {
      if (clockwise) indices.push(start, start + i + 1, start + i)
      else indices.push(start, start + i, start + i + 1)
    }
  }
  function cap(ring, top = false) {
    // Perçage du puits conducteur et de la couronne. La triangulation sur
    // le plan XZ lit les deux contours dans le même référentiel métrique.
    if (opening) {
      const start = verts.length / 3
      const outer = ring.map(([x, , z]) => new T.Vector2(x, z))
      const inner = apertures.map((ring) => ring.map(([x, z]) => new T.Vector2(x, z)))
      const faces = T.ShapeUtils.triangulateShape(outer, inner)
      for (const p of [...outer, ...inner.flat()]) {
        verts.push(p.x, ring[0][1], p.y)
        uvs.push(p.x, p.y)
      }
      for (const [a, b, c] of faces) {
        if (top) indices.push(start + a, start + c, start + b)
        else indices.push(start + a, start + b, start + c)
      }
      return
    }
    face(
      ring,
      ring.map(([x, , z]) => [x, z]),
    )
  }
  cap(first)
  for (let n = 1; n < sections.length; n++) {
    const a = level(n - 1),
      b = level(n)
    const h = sections[n][0] - sections[n - 1][0]
    for (let i = 0; i < ringSize; i++) {
      const j = (i + 1) % ringSize
      const w = Math.hypot(a[i][0] - a[j][0], a[i][2] - a[j][2])
      face(
        [a[i], b[i], b[j], a[j]],
        [
          [0, 0],
          [0, h],
          [w, h],
          [w, 0],
        ],
      )
    }
  }
  cap(level(sections.length - 1).reverse(), true)
  if (opening) {
    const bottom = sections[0][0],
      top = sections.at(-1)[0]
    for (const opening of apertures)
      for (let i = 0; i < opening.length; i++) {
        const [x, z] = opening[i],
          [u, v] = opening[(i + 1) % opening.length]
        const w = Math.hypot(u - x, v - z)
        face(
          [
            [x, bottom, z],
            [u, bottom, v],
            [u, top, v],
            [x, top, z],
          ],
          [
            [0, 0],
            [w, 0],
            [w, top - bottom],
            [0, top - bottom],
          ],
        )
      }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function cut(x, z, w, d, b) {
  const left = x - w / 2,
    right = x + w / 2
  const front = z - d / 2,
    rear = z + d / 2
  return [
    [left + b, front],
    [right - b, front],
    [right, front + b],
    [right, rear - b],
    [right - b, rear],
    [left + b, rear],
    [left, rear - b],
    [left, front + b],
  ]
}

// Placement des sommets et teintes une seule fois par corps rigide. Les roues
// et les maillons répétés utilisent ce même tampon dans des InstancedMesh.
function bake(entries) {
  const count = entries.reduce((n, [geo]) => n + geo.attributes.position.count, 0)
  const size = entries.reduce((n, [geo]) => n + (geo.index?.count ?? geo.attributes.position.count), 0)
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const color = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const index = count > 65535 ? new Uint32Array(size) : new Uint16Array(size)
  let offset = 0,
    e = 0
  const pt = new T.Vector3(),
    axis = new T.Vector3(),
    nm = new T.Matrix3()
  for (const [geo, matrix, tint, u, v] of entries) {
    const a = geo.attributes
    nm.getNormalMatrix(matrix)
    const du = (offset % 37) / 37,
      dv = (offset % 71) / 71
    for (let i = 0; i < a.position.count; i++) {
      const j = offset + i
      pt.fromBufferAttribute(a.position, i)
        .applyMatrix4(matrix)
        .toArray(position, j * 3)
      axis
        .fromBufferAttribute(a.normal, i)
        .applyNormalMatrix(nm)
        .toArray(normal, j * 3)
      const lit = 0.83 + 0.17 * axis.y
      // Conserver l'usure et l'occlusion peintes aux sommets des vêtements.
      color[3 * j] = tint.r * lit * (a.color ? a.color.getX(i) : 1)
      color[3 * j + 1] = tint.g * lit * (a.color ? a.color.getY(i) : 1)
      color[3 * j + 2] = tint.b * lit * (a.color ? a.color.getZ(i) : 1)
      uv[2 * j] = du + a.uv.getX(i) * u
      uv[2 * j + 1] = dv + a.uv.getY(i) * v
    }
    const ids = geo.index?.array
    const n = ids?.length ?? a.position.count
    for (let i = 0; i < n; i++) index[e++] = offset + (ids ? ids[i] : i)
    offset += a.position.count
  }
  const geo = new T.BufferGeometry()
  for (const [key, arr] of Object.entries({ position, normal, color, uv })) {
    geo.setAttribute(key, new T.BufferAttribute(arr, key === 'uv' ? 2 : 3))
  }
  geo.setIndex(new T.BufferAttribute(index, 1))
  geo.computeBoundingSphere()
  return geo
}

export function forge({ low = false } = {}) {
  const materials = finishes(low)
  const shapes = {
    box: new T.BoxGeometry(),
    round: new T.CylinderGeometry(1, 1, 1, low ? 12 : 20),
    nut: new T.CylinderGeometry(1, 1, 1, 6),
    ball: new T.SphereGeometry(1, low ? 10 : 14, low ? 7 : 10),
    cone: new T.CylinderGeometry(0.28, 1, 1, 16),
    rim: new T.TorusGeometry(1, 0.075, low ? 5 : 8, low ? 24 : 40),
    hose: new T.CylinderGeometry(1, 1, 1, 8),
    bevel: loft([
      [-0.5, cut(0, 0, 0.934, 0.934, 0.065)],
      [-0.424, cut(0, 0, 1, 1, 0.08)],
      [0.424, cut(0, 0, 1, 1, 0.08)],
      [0.5, cut(0, 0, 0.934, 0.934, 0.065)],
    ]),
  }
  const tmp = new T.Object3D()
  const batches = new Map()
  function part(type, parent, color, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    tmp.position.set(x, y, z)
    tmp.scale.set(w, h, d)
    tmp.rotation.set(rx, ry, rz)
    tmp.updateMatrix()
    if (!batches.has(parent)) batches.set(parent, {})
    const batch = batches.get(parent)
    const shade = paintColors.get(color)
    const key = shade
      ? 'armor'
      : color === colors.hide
        ? 'hide'
        : color === colors.lens
          ? 'glass'
          : fabric.has(color)
            ? 'fabric'
            : color === 0x988151 || color === 0xb9a069
              ? 'brass'
              : 'metal'
    const tint = shade ? new T.Color().setScalar(shade) : new T.Color(color)
    const scale = key === 'fabric' ? 5.2 : key === 'armor' ? 0.64 : 1.54
    const u = Math.max(0.18, Math.max(w, d) * scale),
      v = Math.max(0.18, h * scale)
    batch[key] ??= []
    batch[key].push([shapes[type] || type, tmp.matrix.clone(), tint, u, v])
  }
  function cable(parent, color, points, radius, segments = points.length * 3) {
    const spline = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    part(new T.TubeGeometry(spline, segments, radius, low ? 5 : 8), parent, color)
  }
  function turn(parent, color, x, y, z, profile, rx = 0, rz = 0, steps = 30) {
    const geo = new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      low ? Math.ceil(steps * 0.65) : steps,
    )
    part(geo, parent, color, x, y, z, 1, 1, 1, rx, 0, rz)
  }
  function build(parent, copies) {
    const meshes = []
    for (const [key, parts] of Object.entries(batches.get(parent) ?? {})) {
      const geometry = bake(parts)
      const material = materials[key]
      const mesh = copies ? new T.InstancedMesh(geometry, material, copies) : new T.Mesh(geometry, material)
      mesh.castShadow = !!parent.userData.armor
      mesh.receiveShadow = !low
      if (copies) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      parent.add(mesh)
      meshes.push(mesh)
    }
    batches.delete(parent)
    return meshes
  }
  function finish() {
    for (const parent of batches.keys()) build(parent)
  }
  function sign(parent, surface, x, y, z, w, h, rx = 0, ry = 0, transparent = false) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: surface.map,
        transparent,
        toneMapped: false,
      }),
    )
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, 0)
    parent.add(mesh)
    return mesh
  }
  function coating(livery) {
    const { color, userData } = materials.armor
    color.setHex(liveries[livery] ?? liveries.olive)
    if (userData.gain) color.multiply(userData.gain)
  }
  const parts = Object.fromEntries(Object.keys(shapes).map((key) => [key, part.bind(null, key)]))
  return { ...parts, sign, cable, turn, part, finish, build, coating, low }
}
