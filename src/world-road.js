import * as T from 'three'
import { props } from './world-props.js'
import { paint, sign, rng } from './world-art.js'
import { emptied, opened, NOTICE, roadside, roadSites, RUT_HALF } from './road-events.js'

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

// Chêne couché, racines à l'est. `broken` montre les deux moitiés repoussées
// sur les bas-côtés par le tir ou par le char.
function fallenTree(k, at, site, broken) {
  const rand = rng(1200 + site.id)
  const bark = 0x5b4836,
    heart = 0xc79a62,
    leaf = [0x8a9a48, 0xa39a42, 0xb08f45, 0x748a48]
  // Un tronçon entre deux points donnés en mètres, hauteur comprise.
  function limb(a, b, r, color = bark) {
    const p = at(a[1], a[0]),
      q = at(b[1], b[0])
    const ay = p.y + a[2],
      by = q.y + b[2]
    const dx = q.x - p.x,
      dy = by - ay,
      dz = q.z - p.z
    const length = Math.hypot(dx, dy, dz)
    k.drum(
      (p.x + q.x) / 2,
      (ay + by) / 2,
      (p.z + q.z) / 2,
      2 * r,
      length,
      2 * r,
      color,
      Math.acos(dy / length),
      Math.atan2(dx, dz),
    )
  }
  function leaves(u, w, h, spread) {
    for (let i = 0; i < 22; i++) {
      const p = at(w + (rand() - 0.5) * spread, u + (rand() - 0.5) * spread)
      const r = 0.13 + rand() * 0.2
      k.rock(
        p.x,
        p.y + Math.max(0.12, h + (rand() - 0.5) * spread * 0.7),
        p.z,
        r * 1.6,
        r * 0.28,
        r,
        leaf[Math.floor(rand() * 4)],
        rand() * 3,
        rand() * 6,
        rand() * 3,
      )
    }
  }
  function crown(u0, w0, h0, count) {
    for (let i = 0; i < count; i++) {
      const u = u0 - i * 0.62,
        side = i % 2 ? 1 : -1
      const tip = [u - 1 - rand() * 1.3, w0 + side * (1.3 + rand() * 1.9), h0 + 0.1 + rand() * 1.5]
      limb([u, w0, h0], tip, 0.1 + 0.05 * rand())
      for (let j = 0; j < 2; j++)
        limb(tip, [tip[0] - 0.4 - rand(), tip[1] + side * rand(), tip[2] + rand() * 0.7 - 0.2], 0.045)
      leaves(tip[0] - 0.4, tip[1] + side * 0.3, tip[2] + 0.1, 1.7)
    }
  }
  function roots(u, w, h) {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2
      limb(
        [u, w, h],
        [u + 0.5 + rand() * 0.5, w + Math.cos(a) * 1.35, Math.max(0.05, h + Math.sin(a) * 1.3)],
        0.09,
      )
    }
    const p = at(w, u + 0.35)
    k.rock(p.x, p.y + h, p.z, 0.9, 2, 2, clod, 0, p.yaw)
  }
  if (!broken) {
    limb([7.4, 0.5, 0.85], [0, 0, 0.78], 0.47)
    limb([0, 0, 0.78], [-4.6, -0.25, 0.95], 0.37)
    limb([-4.6, -0.25, 0.95], [-8.6, -0.5, 1.25], 0.22)
    crown(-2, -0.2, 0.95, 11)
    roots(7.4, 0.5, 0.95)
    return
  }
  limb([10.2, 2.2, 0.75], [6.6, -3, 0.45], 0.46)
  limb([6.6, -3, 0.45], [6.3, -3.45, 0.45], 0.3, heart)
  roots(10.2, 2.2, 0.9)
  limb([-6.5, 2.6, 0.4], [-9.4, -2.8, 0.65], 0.35)
  limb([-6.5, 2.6, 0.4], [-6.3, 3, 0.4], 0.24, heart)
  crown(-7.4, -0.6, 0.6, 6)
  for (let i = 0; i < 46; i++) {
    const p = at((rand() - 0.5) * 9, (rand() - 0.5) * 11)
    k.box(
      p.x,
      p.y + 0.05,
      p.z,
      0.05 + rand() * 0.1,
      0.05,
      0.25 + rand() * 0.75,
      rand() < 0.6 ? heart : bark,
      0,
      rand() * 6.28,
    )
  }
}

export function roadEvents(scene, terrain, textures, low) {
  const sites = roadSites(terrain).filter((p) => p.kind !== 'knock' && p.kind !== 'herd')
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
      tree: sign('ARBRE COUCHÉ · HALTE', { bg: '#ffc34c', fg: '#301f16' }),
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
        else if (site.kind === 'rut') ruts(k, at, site)
      }
    })
    if (site.kind === 'tree') {
      const [whole, broken] = [false, true].map((cut) =>
        batch('Arbre · ' + site.id + (cut ? ' · dégagé' : ''), (k) =>
          lanes.forEach((at) => fallenTree(k, at, site, cut)),
        ),
      )
      return { fixed, whole, broken }
    }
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
      if (models.whole) {
        const cut = opened(s, site)
        models.whole.visible = near && !cut
        models.broken.visible = near && cut
      }
      if (models.crates) models.crates.visible = near && !emptied(s, site)
    }
  }
}
