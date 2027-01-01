import * as T from 'three'
import { groundSound } from './acoustics.js'
import { PROFILES } from './crew-profiles.js'
import { grate, onGrate, onSlab, soleGround } from './footwork.js'
import { terrainFor } from './terrain.js'

// Le seuil en acier est visible même en qualité basse. Les lames et rivets
// se répètent sur un seul plan, sans nouveau lot par barreau.
function drain(scene) {
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = Math.min(x, size - x - 1, y, size - y - 1)
      const rivet = Math.hypot(Math.min(x, size - x) - 5, Math.min(y, size - y) - 5)
      const slot = x % 8
      const base =
        edge < 1 ? 32 : rivet < 2 ? 190 : edge < 8 || y % 28 < 3 ? 110 : slot < 4 ? 29 : slot === 4 ? 165 : 92
      const n = base + ((x * 151 + y * 259 + x * y) % 17)
      pixels.set([n, n + 4, n + 1, 255], 4 * (y * size + x))
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = T.RepeatWrapping
  map.repeat.x = 11
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const steel = new T.MeshStandardMaterial({ map, roughness: 0.53, metalness: 0.47 })
  const mesh = new T.Mesh(new T.PlaneGeometry(grate.width, grate.depth), steel)
  mesh.name = 'Caniveau en acier'
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(0, 0.019, grate.z)
  mesh.receiveShadow = true
  scene.add(mesh)
}

export function soleMaterial(s, x, z) {
  if (onGrate(x, z)) return { kind: 'metal', roll: 475, crunch: 2140, wet: 0, impact: 0.92 }
  if (onSlab(x, z)) return groundSound(s, 0, 820, 0)
  return groundSound(s, x, z)
}

// Les neuf reliefs transversaux reprennent les dimensions des bottes de
// crew-mesh. L’orientation du talon dépend du regard au contact, même en recul.
function tread() {
  const pixels = new Uint8Array(64 * 128 * 4)
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 64; x++) {
      const across = Math.abs(((x - 31.5) * 0.134) / 64)
      const along = ((y - 63.5) * 0.269) / 128
      const groove = Math.abs(along - 0.029 * Math.round(along / 0.029))
      const worn = (x * 71 + y * 11 + x * y) % 49
      const alpha = across > 0.061 || Math.abs(along) > 0.126 ? 0 : groove > 0.0095 ? 43 : 245 - worn * 2
      pixels.set([255, 255, 255, alpha], 4 * (64 * y + x))
    }
  }
  const map = new T.DataTexture(pixels, 64, 128)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

const capacity = 128
const ink = {
  slab: [0x281e17, 0.32, 13],
  gravel: [0x2d1f15, 0.52, 23],
  metal: [0x1e1711, 0.44, 9],
  mud: [0x170b04, 0.88, 42],
  snow: [0x485c71, 0.75, 58],
  grass: [0x16210b, 0.44, 18],
}

function trail(scene, height) {
  const geometry = new T.BufferGeometry()
  const position = new T.Float32BufferAttribute(new Float32Array(capacity * 12), 3)
  const color = new T.Float32BufferAttribute(new Float32Array(capacity * 16), 4)
  const indices = [],
    uv = []
  for (let k = 0; k < capacity * 4; k += 4) {
    indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    uv.push(0, 0, 1, 0, 0, 1, 1, 1)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('position', position.setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('color', color.setUsage(T.DynamicDrawUsage))
  const material = new T.MeshBasicMaterial({
    map: tread(),
    vertexColors: true,
    depthWrite: false,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Empreintes des bottes'
  mesh.frustumCulled = mesh.visible = false
  scene.add(mesh)
  let cursor = 0
  const stamps = new Map()
  function emit(time, c, role, kind) {
    const k = (cursor++ % capacity) * 4
    const scale = PROFILES[role].eyes / 1.64
    const angle = c.yaw + (c.n % 2 ? 0.064 : -0.064)
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const [shade, alpha, lifetime] = ink[kind]
    const { r, g, b } = new T.Color(shade)
    for (let j = 0; j < 4; j++) {
      const side = (j % 2 ? 0.067 : -0.067) * scale
      const d = (j < 2 ? 0.0815 : -0.1875) * scale
      const x = c.x + side * cos - d * sin
      const z = c.z + side * sin + d * cos
      position.setXYZ(k + j, x, soleGround(height, x, z) + 0.005, z)
      color.setXYZW(k + j, r, g, b, alpha)
    }
    stamps.set(k, { time, alpha, lifetime })
    geometry.setDrawRange(0, 6 * Math.min(cursor, capacity))
    mesh.visible = true
    color.needsUpdate = position.needsUpdate = true
  }
  function age(now, reset) {
    if (reset) {
      cursor = 0
      stamps.clear()
    }
    for (const [k, stamp] of stamps) {
      const fraction = (now - stamp.time) / stamp.lifetime
      if (fraction < 0.67) continue
      const alpha = stamp.alpha * Math.max(0, (1 - fraction) / 0.33)
      for (let j = 0; j < 4; j++) color.setW(k + j, alpha)
      color.needsUpdate = true
      if (!alpha) stamps.delete(k)
    }
    mesh.visible = stamps.size > 0
  }
  return { emit, age }
}

// Le rendu et le son consomment une seule fois le même appui autorisé.
// L’arrivée dans un salon ou un saut de temps ne rejoue pas les pas passés.
export function createFootfalls(scene, mapId) {
  drain(scene)
  const prints = trail(scene, terrainFor(mapId).height)
  const last = new Map()
  let previousTime
  return (s, walker, view, audio) => {
    const reset = s.time < previousTime
    prints.age(s.time, reset)
    if (reset || s.time - previousTime > 0.25) last.clear()
    previousTime = s.time
    const local = s.walkers?.[view.vacant] ?? walker
    const listener = local ?? s
    const yaw = local ? view.yaw : s.yaw + (audio?.listenerRole === 'driver' ? 0 : s.turret) + view.yaw
    function step(key, role, w) {
      const c = w.contact
      const n = c?.n ?? 0
      const before = last.get(key)
      last.set(key, n)
      if (!n || n !== before + 1) return
      const dx = c.x - listener.x,
        dz = c.z - listener.z
      const d = Math.hypot(dx, dz)
      if (d > 160) return
      const ground = soleMaterial(s, c.x, c.z)
      prints.emit(s.time, c, role, ground.kind)
      if (d > 28) return
      const level = Math.min(1, 2 / Math.max(1, d)) * (local ? 1 : 0.18 + s.hatch * 0.65)
      const pan =
        w === local
          ? n % 2
            ? 0.13
            : -0.13
          : (0.86 * (dx * Math.cos(yaw) + dz * Math.sin(yaw))) / Math.max(1, d)
      audio?.footfall?.(ground, pan, level)
    }
    for (const [role, w] of Object.entries(s.walkers || {})) step('A' + role, role, w)
    for (const [role, w] of Object.entries(s.platoon?.other?.walkers || {})) step('B' + role, role, w)
    if (walker && !s.walkers?.[view.vacant] && view.vacant) step('solo', view.vacant, walker)
    for (const key of last.keys()) {
      if (
        key === 'solo' ? !walker : !(key[0] === 'A' ? s.walkers : s.platoon?.other?.walkers)?.[key.slice(1)]
      )
        last.delete(key)
    }
  }
}
