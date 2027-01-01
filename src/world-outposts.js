import * as THREE from 'three'
import { rng, sign } from './world-art.js'
import { azimuth, foundation } from './world-placement.js'

const iron = 0x343d3d,
  cream = 0xe9dcc1,
  rust = 0xa43f24
const glass = 0x37484e,
  amber = 0xe5a239,
  timber = 0x724b33
const quarter = Math.PI / 2

// Repère local en mètres, façade ouverte sur la route à l'est. Toutes les
// pièces fixes passent par les lots et les matériaux communs aux villages.
function siteKit(kit, { x, y, z }) {
  const local = {}
  for (const shape of [
    'wall',
    'gable',
    'roof',
    'box',
    'pane',
    'drum',
    'detail',
    'tapered',
    'spire',
    'globe',
    'light',
  ])
    local[shape] = (u, v, w, ...args) => kit[shape](x + u, y + v, z + w, ...args)
  return local
}

function ladder({ detail }, x, z, height) {
  for (const side of [-1, 1]) detail(x + side * 0.36, height / 2, z, 0.08, height, 0.09, iron)
  for (let h = 0.35; h < height; h += 0.35) detail(x, h, z, 0.78, 0.052, 0.09, iron)
}

function railing({ box, detail }, x, y, z, width) {
  const count = Math.ceil(width / 1.55)
  for (const h of [0.53, 1.06]) box(x, y + h, z, width, 0.07, 0.07, amber)
  for (let i = 0; i <= count; i++) detail(x + width * (i / count - 0.5), y + 0.54, z, 0.08, 1.08, 0.08, amber)
}

// Un seul lot instancié par mécanisme, exprimée autour de son axe.
// La position du rotor dépend du temps simulé, y compris au rembobinage.
function rotor(scene, point, name, pieces, animate) {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ roughness: 0.69, metalness: 0.16 }),
    pieces.length,
  )
  const part = new THREE.Object3D()
  pieces.forEach(([x, y, z, w, h, d, color, angle = 0], i) => {
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.z = angle
    part.updateMatrix()
    mesh.setMatrixAt(i, part.matrix)
    mesh.setColorAt(i, new THREE.Color(color))
  })
  mesh.position.copy(point)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  scene.add(mesh)
  return { mesh, animate }
}

function waterTower(k) {
  const { box, tapered, drum, pane, spire, light } = k
  tapered(0, 7.7, 0, 6.7, 15.4, 6.7, 0xb9ac91)
  tapered(0, 16.8, 0, 13.4, 4.3, 13.4, 0xe4d6b7, Math.PI)
  drum(0, 21, 0, 13.4, 4.24, 13.4, cream)
  for (const h of [18.97, 19.44, 22.56, 23.2]) drum(0, h, 0, 13.54, 0.21, 13.54, 0x486778)
  spire(0, 23.97, 0, 13.92, 1.42, 13.92, 0x57595a)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    pane(Math.sin(a) * 6.6, 21.76, Math.cos(a) * 6.6, 1.38, 0.66, 0.23, glass, 0, a)
    if (i % 2 === 0) box(Math.sin(a) * 2.88, 7.37, Math.cos(a) * 2.88, 0.36, 15.1, 0.45, 0x8e8d7e, -0.07, a)
  }
  box(0, 1.52, 3.33, 1.86, 3.04, 0.2, 0x3f554d)
  ladder(k, 2.84, 1.76, 15.2)
  drum(0, 26.4, 0, 0.16, 3.8, 0.16, iron)
  light(0, 28.36, 0, 0.31, 0.24, 0.31, 0xff4021)
}

function reservoir(k) {
  const { wall, box, drum, spire, pane } = k
  drum(-1, 4.23, 0, 12, 8.46, 12, 0x8199a4)
  for (let i = 0; i < 6; i++) drum(-1, 0.56 + i * 1.51, 0, 12.21, 0.19, 12.21, iron)
  spire(-1, 9.16, 0, 12.49, 1.58, 12.49, 0xc3cbd1)
  drum(-1, 10.1, 0, 1.36, 0.76, 1.36, iron)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    wall(-1 + 6.24 * Math.sin(a), 2.75, 6.24 * Math.cos(a), 0.72, 5.55, 1.01, 0x8d8982, -0.17, a)
  }
  wall(5.15, 2.38, 0, 4.38, 4.76, 5.3, 0xbcb4a1)
  box(5.15, 4.81, 0, 4.64, 0.24, 5.7, iron)
  box(7.43, 1.5, 0, 0.26, 3, 2.46, rust)
  pane(7.37, 3.65, 0, 0.14, 0.74, 4.52, glass)
  railing(k, 5.15, 4.93, 2.58, 4.45)
  ladder(k, -1, 6.95, 9.12)
}

// Les grumes sont empilées en quinconce. Les rondelles de bois clair
// laissent l'écorce visible sur la tranche et varient de longueur.
function lumber(k, alpine) {
  const { box, detail, drum, roof, wall, pane } = k
  for (let layer = 0; layer < 5; layer++) {
    for (let i = 0; i < 7 - layer; i++) {
      const z = -2.35 + (i + layer * 0.5 - 3) * 0.89
      const len = 12.4 + ((i + layer * 3) % 4) * 0.32
      const y = 0.48 + layer * 0.78
      drum(0, y, z, 0.88, len, 0.88, i % 2 ? 0x5e4936 : 0x715744, 0, 0, quarter)
      for (const side of [-1, 1]) drum(side * len * 0.5, y, z, 0.72, 0.045, 0.72, 0xd5ab75, 0, 0, quarter)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 5.6
    for (const dir of [-1, 1]) {
      box(x, 4.55, -1 + dir * 5.7, 0.46, 9.1, 0.45, alpine ? rust : timber)
      box(x, 7.61, -1 + dir * 4.35, 0.28, 3.87, 0.28, iron, -dir * 0.8)
    }
    box(x, 8.88, -1, 0.48, 0.48, 12.04, iron)
    if (!alpine) roof(0, 10.14, -1 + side * 3.22, 14.3, 0.21, 7, 0xc3825e, side * 0.37)
    else {
      box(0, 9.66, -1 + side * 2.91, 13.94, 1.08, 0.47, amber)
      box(1.47, 10.31, -1 + side * 2.91, 3.26, 0.42, 0.96, iron)
    }
  }
  if (alpine) {
    box(1.47, 10.85, -1, 2.87, 1.03, 6.54, rust)
    for (const dir of [-1, 1]) detail(1.47 + dir * 0.37, 7.73, -1, 0.09, 5.43, 0.09, iron)
    box(1.47, 5.03, -1, 1.54, 0.56, 0.94, amber)
    for (const dir of [-1, 1]) box(1.47, 4.46, -1 + dir * 0.64, 0.33, 1.65, 0.21, iron, dir * 0.56)
  } else {
    wall(-2.51, 3.12, 3.01, 8.62, 6.24, 5.52, 0x92755b)
    pane(-2.51, 4.3, 5.79, 7.83, 1.61, 0.15, glass)
    for (let j = 0; j < 8; j++) detail(-6.34 + j * 1.09, 4.3, 5.89, 0.12, 1.65, 0.1, cream)
    drum(3.21, 3.15, 4.58, 0.54, 3.32, 0.54, iron, quarter)
    box(3.21, 1.65, 3.54, 1.75, 3.3, 1.75, 0x606443)
  }
}

function sawmill(k, scene, { x, y, z }) {
  lumber(k, false)
  const pieces = [[0, 0, 0, 0.85, 0.85, 1.21, iron]]
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    const sx = -Math.sin(a),
      sy = Math.cos(a)
    pieces.push([2.5 * sx, 2.5 * sy, 0, 0.71, 0.23, 0.92, timber, a])
    pieces.push([2.79 * sx, 2.79 * sy, 0, 0.11, 0.41, 1.03, 0x926644, a])
    if (i % 3 === 0) pieces.push([sx * 1.29, sy * 1.29, 0, 0.24, 2.44, 0.38, iron, a])
  }
  return rotor(
    scene,
    { x: x + 3.21, y: y + 3.15, z: z + 6.27 },
    'Roue de la scierie',
    pieces,
    (r, time) => (r.z = time * 0.53),
  )
}

function kiln({ wall, box, roof, gable, detail, drum }) {
  wall(0, 1.88, 0, 13.4, 3.76, 11.6, 0xb29070)
  box(0, 6.64, 0, 13, 5.74, 11.27, 0x352e27)
  gable(0, 11.4, 0, 13, 3.8, 11.4, 0xb79571)
  for (const side of [-1, 1]) {
    roof(0, 11.45, side * 2.91, 14.63, 0.36, 7.51, 0xb66e4c, side * 0.58)
    box(0, 1.72, side * 5.85, 4.4, 3.44, 0.18, timber)
    for (let i = 0; i < 7; i++) box(i * 2.19 - 6.57, 6.61, side * 5.74, 0.28, 5.78, 0.32, timber)
    for (let i = 0; i < 18; i++) {
      const y = 3.99 + i * 0.31
      detail(0, y, side * 5.72, 13.12, 0.23, 0.11, 0x996c49, -side * 0.45)
      detail(side * 6.59, y, 0, 0.13, 0.23, 11.6, 0x996c49, 0, 0, side * 0.45)
    }
    drum(side * 3.41, 13.49, 0, 0.98, 3.21, 0.98, iron)
    drum(side * 3.41, 15.1, 0, 1.34, 0.27, 1.34, rust)
  }
}

function abbey({ wall, gable, box, detail, pane, roof, spire }) {
  const ashlar = 0xcfbc9b,
    slate = 0x404553
  wall(0, 4.48, 0, 14.3, 8.96, 9.62, ashlar)
  gable(0, 11.04, 0, 14.3, 4.16, 9.62, ashlar)
  wall(-3.52, 10, 0, 6.42, 20, 6.42, 0xc8b699)
  for (const y of [8.36, 13.77, 19.62]) wall(-3.52, y, 0, 7.11, 0.54, 7.11, 0x9d8b72)
  for (const side of [-1, 1]) {
    roof(0, 11.1, 2.44 * side, 14.7, 0.31, 6.77, 0x707887, side * 0.72)
    for (const dir of [-1, 1]) {
      const offset = dir * 1.12
      pane(-3.52 + offset, 16.78, side * 3.22, 1.32, 3.64, 0.19, 0x272829)
      pane(-3.52 + side * 3.22, 16.78, offset, 0.19, 3.64, 1.32, 0x272829)
      for (let k = 0; k < 5; k++) {
        detail(-3.52 + offset, 15.4 + k * 0.64, side * 3.35, 1.32, 0.21, 0.19, timber)
        detail(-3.52 + side * 3.35, 15.4 + k * 0.64, offset, 0.19, 0.21, 1.32, timber)
      }
    }
    for (let i = -2; i <= 2; i++) {
      const x = i * 2.86
      wall(x - 1.14, 3.69, side * 5.07, 0.49, 7.38, 1.25, 0xb29c7b)
      pane(x, 5.43, side * 4.86, 1.12, 3.79, 0.16, glass)
      detail(x, 5.43, side * 4.99, 0.105, 3.8, 0.11, cream)
    }
    box(7.17, 2.16, side * 0.89, 0.21, 4.32, 1.78, timber)
    wall(7.35, 3.69, side * 2.87, 0.97, 7.38, 0.56, 0xb29c7b)
  }
  spire(-3.52, 25.07, 0, 8.26, 10.24, 8.26, slate)
  box(-3.52, 30.69, 0, 0.19, 2.7, 0.18, iron)
  box(-3.52, 31.31, 0, 1.66, 0.16, 0.18, iron)
}

function weatherStation(k, scene, { x, y, z }) {
  const { wall, box, pane, globe, drum, light } = k
  wall(0, 1.87, 0, 11, 3.74, 9.46, 0xb6aca1)
  box(0, 3.83, 0, 11.6, 0.24, 10.1, iron)
  pane(5.56, 2.45, 0, 0.19, 1.24, 8.67, glass)
  box(0, 1.51, 4.81, 2.1, 3.02, 0.25, rust)
  for (const dir of [-1, 1]) {
    for (const side of [-1, 1]) {
      box(dir * 1.34, 13.95, side * 1.34, 0.21, 20, 0.21, iron)
      for (let i = 0; i < 7; i++) {
        const h = 5.37 + i * 2.85
        const color = i % 2 ? rust : cream
        box(dir * 1.34, h, 0, 0.13, 3.94, 0.14, color, side * 0.754)
        box(0, h, dir * 1.34, 0.13, 3.94, 0.14, color, 0, 0, side * 0.754)
      }
    }
    pane(dir * 3.69, 2.46, 4.77, 2.64, 1.21, 0.2, glass)
    drum(dir * 3.38, 4.48, 0, 1.37, 1.16, 1.37, iron)
    globe(dir * 3.38, 6.19, 0, 2.89, 2.89, 2.89, 0xe7eeed)
  }
  for (const h of [13.7, 23.88]) {
    box(0, h, 0, 4.52, 0.37, 4.52, iron)
    for (const side of [-1, 1]) railing(k, 0, h + 0.18, side * 2.18, 4.43)
  }
  drum(0, 25.49, 0, 0.28, 3.12, 0.28, iron)
  light(0, 27.17, 0, 0.34, 0.33, 0.34, 0xff3300)
  const cups = [
    [0, 0, 0, 4.7, 0.12, 0.12, iron],
    [0, 0, 0, 0.12, 0.12, 4.7, iron],
  ]
  for (const side of [-1, 1]) {
    cups.push([2.31 * side, 0, 0, 0.61, 0.55, 0.46, rust], [0, 0, 2.31 * side, 0.46, 0.55, 0.61, rust])
  }
  return rotor(scene, { x, y: y + 26.49, z }, 'Anémomètre', cups, (r, time) => (r.y = time * 2.94))
}

function observatory(k) {
  const { drum, globe, box, detail, pane } = k
  drum(0, 4.16, 0, 13.8, 8.32, 13.8, 0x9ca5a3)
  for (const h of [0.67, 5.56, 8.42]) drum(0, h, 0, 14.19, 0.51, 14.19, 0x4d575e)
  globe(0, 8.4, 0, 13.75, 13.75, 13.75, 0xe9e9da)
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    pane(Math.sin(a) * 6.84, 6.95, Math.cos(a) * 6.84, 1.68, 1.34, 0.19, glass, 0, a)
  }
  // Trappe cintrée et ses deux rails sur l'hémisphère supérieur.
  for (let i = 0; i <= 16; i++) {
    const a = i * 0.117
    box(6.88 * Math.cos(a), 8.55 + 6.88 * Math.sin(a), 0, 0.19, 0.84, 2.66, iron, 0, 0, a)
    for (const d of [-1, 1])
      detail(6.84 * Math.cos(a), 8.55 + 6.84 * Math.sin(a), d * 1.43, 0.43, 0.85, 0.25, cream, 0, 0, a)
  }
  box(0, 1.59, 6.88, 2.47, 3.18, 0.24, rust)
  ladder(k, -3.69, 6.1, 8.91)
}

function pumps(k) {
  const { box, wall, pane, drum, globe, detail } = k
  wall(-2.51, 3.48, 0, 8.81, 6.96, 13.36, 0x858c7e)
  box(-2.51, 7.07, 0, 9.36, 0.26, 13.85, 0x526561)
  pane(1.95, 5.1, 0, 0.19, 1.91, 12.22, glass)
  for (const dir of [-1, 1]) {
    const z = 3.16 * dir
    const blue = 0x2d6875
    drum(-3.3, 10.17, z, 3.86, 6.24, 3.86, 0xb77b4a)
    for (const h of [7.6, 10.62, 13.21]) drum(-3.3, h, z, 4.02, 0.3, 4.02, cream)
    drum(3.77, 2.62, z, 1.61, 4.24, 1.61, blue, 0, 0, quarter)
    drum(5.81, 1.35, z, 1.61, 2.69, 1.61, blue)
    globe(5.81, 2.62, z, 1.64, 1.64, 1.64, blue)
    for (const x of [2.4, 4.85]) drum(x, 2.62, z, 1.94, 0.21, 1.94, iron, 0, 0, quarter)
    drum(5.81, 0.92, z, 1.96, 0.21, 1.96, iron)
    drum(3.62, 3.64, z, 0.37, 1.02, 0.37, rust)
    drum(3.62, 4.17, z, 1.42, 0.15, 1.42, rust)
    for (let i = 0; i < 4; i++) detail(3.62, 4.29, z, 1.32, 0.11, 0.1, amber, 0, (i * Math.PI) / 4)
    railing(k, -2.51, 7.2, dir * 6.8, 9.21)
  }
  ladder(k, -2, 6.91, 7.58)
}

function dryDock(k) {
  const { box, drum, wall, pane, detail, light } = k
  // Ber du remorqueur, coque en couples progressifs et timonerie.
  for (let i = 0; i < 13; i++) {
    const z = i * 1.06 - 6.36
    const w = 6.91 - Math.max(0, i - 7) ** 2 * 0.22 - Math.max(0, 2 - i) * 0.48
    box(0, 1.83, z, w * 0.8, 1.79, 1.061, rust)
    box(0, 3.58, z, w, 1.74, 1.061, 0x293d48)
    box(0, 4.43, z, w + 0.11, 0.19, 1.061, cream)
    if (i % 3 === 1) wall(0, 0.51, z, 8.99, 1.02, 0.79, 0x878477)
  }
  for (const dir of [-1, 1]) {
    box(dir * 5.91, 0.52, 0, 2.96, 1.04, 15.46, 0x7d7a65)
    for (let i = 0; i < 5; i++) {
      const z = -5.2 + i * 2.6
      box(dir * 3.36, 1.64, z, 0.41, 3.68, 0.42, amber, 0, 0, dir * 0.56)
      drum(dir * 5.81, 1.61, z, 0.58, 1.27, 0.58, iron)
      drum(dir * 5.81, 2.22, z, 0.82, 0.25, 0.82, amber)
    }
    light(dir * 2.27, 8.16, 1.31, 0.22, 0.21, 0.21, dir === 1 ? 0x55ffb1 : 0xff4626)
  }
  box(0, 5.93, 0, 4.1, 2.9, 6.64, cream)
  pane(0, 7.91, 0.78, 4.44, 1.11, 4.53, glass)
  box(0, 8.51, 0.78, 4.81, 0.21, 5.04, cream)
  for (const side of [-1, 1])
    for (let i = -2; i <= 2; i++) detail(side * 2.22, 7.91, 0.78 + i * 1.11, 0.17, 1.11, 0.11, cream)
  drum(0, 6.82, -4.37, 1.6, 4.68, 1.6, rust)
  drum(0, 9.36, -4.37, 1.68, 0.91, 1.68, iron)
  drum(0, 10.43, 0.2, 0.21, 3.94, 0.21, cream)
  box(0, 11.84, 0.2, 2.47, 0.13, 0.14, cream)
}

function refinery(k) {
  const { box, drum, pane, light } = k
  box(0, 2.7, 0, 13.97, 5.4, 10.4, 0x687d7a)
  pane(0, 3.92, 5.23, 12.64, 1.76, 0.16, glass)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 4.58,
      h = [22, 34, 27][i]
    drum(x, h / 2 + 5.4, -1.3, 2.97, h, 2.97, 0x997456)
    for (let j = 0; j < 5; j++) {
      drum(x, h + 4.78 - j * 1.47, -1.3, 3.04, 1.47, 3.04, j % 2 ? cream : rust)
    }
    drum(x, h + 5.53, -1.3, 3.29, 0.36, 3.29, iron)
    light(x, h + 5.87, 0, 0.34, 0.32, 0.34, 0xff5232)
    for (const dy of [6.24, 9.45, 12.68, 15.92, 19.15]) drum(x, dy, -1.3, 3.12, 0.19, 3.12, iron)
    drum(x, 10.87, 0.69, 0.49, 11.32, 0.49, 0xb9975a)
    drum(x, 16.37, 0.16, 0.49, 1.4, 0.49, 0xb9975a, quarter)
  }
  for (const h of [10.54, 17.68]) {
    box(0, h, 1.54, 12.78, 0.36, 2.96, iron)
    railing(k, 0, h + 0.18, 2.94, 12.75)
    for (const dir of [-1, 1]) box(dir * 6.18, h / 2, 2.67, 0.34, h, 0.33, iron)
  }
  ladder(k, 0, 5.52, 6.36)
}

function semaphore(k, scene, { x, y, z }) {
  const { tapered, box, pane, drum, light, detail } = k
  tapered(0, 7.46, 0, 7.6, 14.92, 7.6, 0xdbcda5)
  box(0, 1.52, 3.78, 1.9, 3.04, 0.24, iron)
  box(0, 15, 0, 12.15, 0.83, 10.28, 0x34565b)
  box(0, 16.14, 0, 9.85, 1.55, 7.79, cream)
  pane(0, 18.19, 0, 10.06, 2.56, 7.89, 0x355468)
  box(0, 19.72, 0, 11.28, 0.51, 9.18, 0x34565b)
  for (const side of [-1, 1]) {
    railing(k, 0, 15.41, side * 5, 11.86)
    for (let j = -3; j <= 3; j++) {
      detail(j * 1.68, 18.19, side * 3.96, 0.14, 2.61, 0.18, cream)
      detail(side * 5.09, 18.19, j * 1.32, 0.17, 2.61, 0.15, cream)
    }
    box(side * 4.42, 22.9, 0, 0.15, 5.92, 0.16, iron)
    light(side * 4.42, 25.92, 0, 0.31, 0.28, 0.31, side < 0 ? 0x49ff83 : 0xff3522)
  }
  drum(0, 21.31, 0, 1.21, 3.49, 1.21, 0x6a726e)
  const pieces = [
    [0, 0, 0, 6.86, 1.25, 0.59, cream],
    [0, 0.47, 0, 6.93, 0.25, 0.66, rust],
  ]
  for (let i = -3; i <= 3; i++) pieces.push([i * 1.08, 0, -0.37, 0.14, 1.28, 0.21, iron])
  return rotor(
    scene,
    { x, y: y + 23.43, z },
    'Antenne du sémaphore',
    pieces,
    (r, time) => (r.y = time * 1.15),
  )
}

const builders = {
  orne: [waterTower, sawmill, kiln, abbey],
  cimes: [reservoir, (k) => lumber(k, true), weatherStation, observatory],
  delta: [pumps, dryDock, refinery, semaphore],
}

export function outposts(scene, kit, terrain) {
  const rotors = []
  for (const [i, site] of terrain.outposts.entries()) {
    const { x, z, w, d } = site
    const { y, depth } = foundation(site, terrain.height)
    kit.wall(x, y - depth * 0.5, z, w, depth, d, 0x847b6c)
    const point = { x, y, z }
    const job = (builders[terrain.id] ?? builders.orne)[i](siteKit(kit, point), scene, point)
    if (job) rotors.push(job)
  }
  return (s, camera, indoors) => {
    for (const { mesh, animate } of rotors) {
      mesh.visible =
        !indoors && camera.position.distanceToSquared(mesh.position) < (kit.textures.low ? 540 : 780) ** 2
      if (mesh.visible) animate(mesh.rotation, s.time)
    }
  }
}

// Les cônes encadrent la section que vérifie la simulation lors de la
// Traversée. La dégradation du revêtement est décorative dans les autres modes.
export function subsidence({ box, rock, drum, light, plaque, spire }, terrain) {
  const { roadX, roadScale, height } = terrain
  const fork = terrain.branches[3]
  const mid = (fork.start + fork.end) * 0.5
  const rand = rng(762)
  const warning = sign('PISTE DÉGRADÉE', { bg: '#ffc34c', fg: '#301f16' })
  for (const side of [-1, 1]) {
    const z = mid + (side * 72) / roadScale(mid)
    const x = roadX(z) + side * 9.2 * roadScale(z)
    const yaw = azimuth(terrain, z) + (side < 0 ? Math.PI : 0)
    const y = height(x, z)
    box(x, y + 0.78, z, 0.17, 1.9, 0.17, iron)
    box(x, y + 2.39, z, 4.93, 1.37, 0.12, iron, 0, yaw)
    plaque(x + 0.068 * Math.sin(yaw), y + 2.39, z + 0.068 * Math.cos(yaw), 4.81, 1.27, warning, yaw)
    light(x, y + 3.27, z, 0.28, 0.32, 0.28, 0xff5414)
    for (let i = -5; i <= 5; i++) {
      const zz = mid + i * 4
      const xx = roadX(zz) + side * 5.18 * roadScale(zz)
      const yy = height(xx, zz)
      box(xx, yy + 0.04, zz, 0.61, 0.12, 0.61, iron)
      spire(xx, yy + 0.56, zz, 0.56, 1, 0.56, 0xf24f13)
      drum(xx, yy + 0.61, zz, 0.27, 0.14, 0.27, 0xf2f1e5)
    }
  }
  for (let i = 0; i < 120; i++) {
    const z = mid + (rand() - 0.5) * 23
    const x = roadX(z) + (rand() - 0.5) * 9.8 * roadScale(z)
    const r = 0.125 + rand() * 0.5
    rock(
      x,
      height(x, z) + 0.035,
      z,
      r * 1.2,
      r * 0.67,
      r * 1.35,
      rand() > 0.5 ? 0x645d50 : 0x443928,
      rand(),
      rand() * 6.28,
      rand(),
    )
  }
}
