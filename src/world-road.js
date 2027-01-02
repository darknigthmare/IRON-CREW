import * as T from 'three'
import { props } from './world-props.js'
import { paint, sign, rng } from './world-art.js'
import { emptied, NOTICE, roadside, roadSites, RUT_HALF } from './road-events.js'

const iron = 0x343d3d,
  olive = 0x5c6545,
  timber = 0x8a633f,
  orange = 0xf24f13,
  cream = 0xf2f1e5
const clod = 0x6a5038
const CACHE_SIDE = 8.6
const RANGE = 420

// Chaque voie porte les mêmes repères. Le lot d'un site est construit à son
// approche puis conservé, avec les matériaux communs aux décors.
function notice(k, at, dir, map) {
  const { x, y, z, yaw } = at(dir * (NOTICE - 20), dir * 8.6)
  const face = yaw + (dir < 0 ? Math.PI : 0)
  k.box(x, y + 0.95, z, 0.17, 2.2, 0.17, iron)
  k.box(x, y + 2.5, z, 3.9, 1.25, 0.12, iron, 0, face)
  k.plaque(x + 0.07 * Math.sin(face), y + 2.5, z + 0.07 * Math.cos(face), 3.78, 1.14, map, face)
  k.light(x, y + 3.3, z, 0.24, 0.28, 0.24, 0xff9524)
}

function ruts(k, at, site) {
  const rand = rng(900 + site.id)
  for (const dir of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const { x, y, z } = at((i * RUT_HALF) / 3, dir * 5.9)
      k.box(x, y + 0.04, z, 0.61, 0.12, 0.61, iron)
      k.spire(x, y + 0.56, z, 0.56, 1, 0.56, orange)
      k.drum(x, y + 0.61, z, 0.27, 0.14, 0.27, cream)
    }
    for (let m = -RUT_HALF; m <= RUT_HALF; m++) {
      if (rand() < 0.45) continue
      const q = at(m + rand(), dir * (wander(m) + (rand() < 0.5 ? -1 : 1) * (0.42 + rand() * 0.2)))
      const r = 0.07 + rand() * 0.13
      k.rock(q.x, q.y + 0.01, q.z, r * 1.5, r * 0.8, r * 2, clod, rand(), rand() * 6.28, rand())
    }
  }
}

// Ruban drapé sur la chaussée, un sillon par chenille. Les bords fondus
// évitent une découpe nette et gardent la texture de la piste au travers.
const wander = (m) => 1.25 + 0.12 * Math.sin(m * 0.37) + 0.07 * Math.sin(m * 0.9)
function furrows(lanes, map) {
  const positions = [],
    uvs = [],
    index = []
  for (const at of lanes)
    for (const dir of [-1, 1])
      for (let m = -RUT_HALF - 3; m <= RUT_HALF + 3; m++) {
        const n = positions.length / 3
        for (const edge of [-1, 1]) {
          const p = at(m, dir * wander(m) + edge * 0.55)
          positions.push(p.x, p.y + 0.025, p.z)
          uvs.push((edge + 1) / 2, (m + RUT_HALF + 3) / (2 * RUT_HALF + 6))
        }
        if (m < RUT_HALF + 3) index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
      }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(
    geometry,
    new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  mesh.receiveShadow = true
  return mesh
}

function furrowMap() {
  const rand = rng(417)
  return paint(64, 1024, (c, w, h) => {
    const pixels = c.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const ends = Math.min(1, Math.min(y, h - 1 - y) / 40)
      // Empreinte des patins, effacée par endroits.
      const pad = 0.8 + 0.2 * Math.sin(y * 1.1) * Math.sin(y * 0.021)
      for (let x = 0; x < w; x++) {
        const u = Math.abs((2 * x) / (w - 1) - 1)
        const shade = 0.75 + 0.25 * rand()
        const i = 4 * (y * w + x)
        pixels.data[i] = 62 * shade
        pixels.data[i + 1] = 45 * shade
        pixels.data[i + 2] = 31 * shade
        pixels.data[i + 3] = 225 * ends * pad * Math.min(1, 2.4 * (1 - u)) * (0.8 + 0.2 * rand())
      }
    }
    c.putImageData(pixels, 0, 0)
  })
}

// Repère local du dépôt, `u` vers l'extérieur et `w` le long de la route.
function pallet(k, at) {
  const { x, y, z, yaw } = at(0, CACHE_SIDE)
  return (shape, u, v, w, ...args) =>
    k[shape](
      x + u * Math.cos(yaw) + w * Math.sin(yaw),
      y + v,
      z - u * Math.sin(yaw) + w * Math.cos(yaw),
      ...args,
      0,
      yaw,
    )
}

function depot(k, at) {
  const put = pallet(k, at)
  for (const w of [-0.9, 0, 0.9]) put('box', 0, 0.09, w, 2.1, 0.16, 0.22, timber)
  for (let i = -3; i <= 3; i++) put('box', 0, 0.2, i * 0.33, 2.2, 0.07, 0.27, timber)
  put('box', 1.5, 1.6, -1.4, 0.1, 3.2, 0.1, iron)
  put('box', 1.5, 2.6, -1.05, 0.05, 0.72, 0.66, orange)
  put('light', 1.5, 3.3, -1.4, 0.24, 0.26, 0.24, 0xff9524)
}

// Les deux caisses quittent la palette quand l'équipage les a embarquées.
function crates(k, at) {
  const put = pallet(k, at)
  for (const w of [-0.52, 0.52]) {
    put('box', 0, 0.56, w, 1.75, 0.62, 0.78, olive)
    for (const u of [-0.62, 0.62]) put('box', u, 0.56, w, 0.08, 0.67, 0.83, iron)
    put('box', 0, 0.9, w, 1.79, 0.07, 0.82, 0x454d33)
  }
}

export function roadEvents(scene, terrain, textures, low) {
  const sites = roadSites(terrain).filter((p) => p.kind !== 'knock')
  const built = new Map()
  let maps
  function batch(name, draw) {
    const root = new T.Group()
    root.name = name
    const kit = props(root, low, textures)
    draw(kit)
    kit.bake()
    // Le lot entier suit la portée du site, sans tri par cellule.
    root.traverse((node) => (node.visible = true))
    scene.add(root)
    return root
  }
  function build(site) {
    maps ??= {
      rut: sign('ORNIÈRES · 25 KM/H', { bg: '#ffc34c', fg: '#301f16' }),
      cache: sign('RÉSERVE À 120 M', { bg: '#f3edc8', fg: '#39422b' }),
    }
    const lanes = (terrain.branchAt(site.z) ? [false, true] : [false]).map(
      (bis) => (along, side) => roadside(terrain, site, bis, along, side),
    )
    const stock = site.kind === 'cache'
    const fixed = batch('Route · ' + site.kind + ' ' + site.id, (k) => {
      for (const at of lanes) {
        for (const dir of [-1, 1]) notice(k, at, dir, maps[site.kind])
        if (stock) depot(k, at)
        else ruts(k, at, site)
      }
    })
    if (!stock) fixed.add(furrows(lanes, (maps.furrow ??= furrowMap())))
    return {
      fixed,
      crates: stock && batch('Réserve · ' + site.id, (k) => lanes.forEach((at) => crates(k, at))),
    }
  }
  return (s, camera, indoors) => {
    for (const site of sites) {
      const near = !!s.road && !indoors && Math.abs(camera.position.z - site.z) < RANGE
      let models = built.get(site)
      if (!models && !near) continue
      if (!models) built.set(site, (models = build(site)))
      models.fixed.visible = near
      if (models.crates) models.crates.visible = near && !emptied(s, site)
    }
  }
}
