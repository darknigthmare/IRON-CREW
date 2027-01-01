import * as T from 'three'
import { sign } from './world-art.js'
import { foundation } from './world-placement.js'

const quarter = Math.PI / 2
const iron = 0x323d40
const bone = 0xddd8bc
const ochre = 0xc38736
const clay = 0xa23d25
const ice = 0xeaf0f6

// Un seul lot par assemblage mobile. Le mouvement est calculé à partir du
// temps simulé pour conserver la même phase en reprise et en coopération.
function moving(scene, point, name, draw) {
  const parts = []
  const temp = new T.Object3D()
  draw((x, y, z, w, h, d, color, angle = 0) => {
    temp.position.set(x, y, z)
    temp.scale.set(w, h, d)
    temp.rotation.z = angle
    temp.updateMatrix()
    parts.push([temp.matrix.clone(), new T.Color(color)])
  })
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.73 }),
    parts.length,
  )
  parts.forEach(([matrix, color], i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, color)
  })
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.position.copy(point)
  mesh.computeBoundingSphere()
  scene.add(mesh)
  return mesh
}

function mill(scene, { tapered, drum, spire, detail, pane, box }, { x, y, z }) {
  tapered(x, y + 6.6, z, 8.35, 13.2, 8.35, 0xd4c29f)
  for (const [dy, w] of [
    [0.33, 8.53],
    [6.36, 7.23],
    [12.68, 6.21],
    [13.31, 7.18],
  ])
    drum(x, y + dy, z, w, 0.27, w, 0x776a57)
  spire(x, y + 15.2, z, 7.42, 3.8, 7.42, 0x434648)
  drum(x, y + 17.26, z, 0.18, 1.41, 0.18, iron)
  box(x, y + 1.6, z + 4, 2.1, 3.2, 0.27, 0x493729)
  for (let i = 0; i < 8; i++) {
    const a = (quarter * i) / 2
    const sx = Math.sin(a),
      sz = Math.cos(a)
    for (const [dy, r] of [
      [5, 3.73],
      [9.1, 3.39],
    ]) {
      pane(x + sx * r, y + dy, z + sz * r, 0.84, 1.65, 0.23, 0x303f40, 0, a)
      detail(x + sx * (r + 0.09), y + dy, z + sz * (r + 0.09), 0.09, 1.7, 0.1, bone, 0, a)
      detail(x + sx * r, y + dy - 0.83, z + sz * r, 1.09, 0.12, 0.43, 0x9b8569, 0, a)
    }
  }
  drum(x, y + 12.1, z + 3.86, 0.57, 2.5, 0.57, iron, quarter)
  const rotor = moving(scene, new T.Vector3(x, y + 12.1, z + 4.78), 'Ailes du moulin', (piece) => {
    piece(0, 0, 0, 1.01, 1.01, 0.67, 0x463426)
    for (let i = 0; i < 4; i++) {
      const a = i * quarter
      function blade(u, v, w, h, z, color) {
        piece(u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), z, w, h, 0.14, color, a)
      }
      blade(0, 5.1, 0.26, 10.4, 0.11, 0x5d432d)
      blade(1.43, 6.11, 0.115, 8.22, 0.11, 0x5d432d)
      blade(0.717, 6.11, 1.27, 8.1, -0.01, 0xe6dcb9)
      for (let j = 0; j <= 10; j++) blade(0.71, 2 + j * 0.82, 1.79, 0.084, 0.093, 0x805930)
    }
  })
  return { mesh: rotor, update: (s) => (rotor.rotation.z = -s.time * (s.weather === 'rain' ? 0.53 : 0.29)) }
}

function silos({ box, detail, drum, spire, pane }, { x, y, z }) {
  for (const dir of [-1, 1]) {
    const cx = x + dir * 4.08
    drum(cx, y + 8.8, z, 6.98, 17.41, 6.98, 0xb6b8ad)
    spire(cx, y + 18.74, z, 7.2, 2.53, 7.2, 0x8e928c)
    drum(cx, y + 19.89, z, 0.92, 0.79, 0.92, iron)
    for (let i = 0; i < 12; i++)
      drum(cx, y + 0.48 + i * 1.52, z, 7.05, i === 10 ? 0.74 : 0.099, 7.05, i === 10 ? 0x536e76 : 0x60696c)
    for (const k of [-1, 1]) box(cx + k * 0.34, y + 8.85, z + 3.62, 0.08, 17.7, 0.096, iron)
    for (let j = 0; j < 49; j++) detail(cx, y + 0.34 + j * 0.35, z + 3.62, 0.74, 0.052, 0.09, iron)
  }
  box(x, y + 10.51, z - 2.01, 2.59, 21, 3.23, 0x605847)
  pane(x, y + 19.35, z - 0.371, 2.19, 1.29, 0.19, 0x283d43)
  box(x, y + 21.09, z - 1.42, 10.02, 0.52, 3.12, 0x6a6d61)
  box(x, y + 22.11, z + 0.131, 10.02, 0.113, 0.113, ochre)
  for (let i = -5; i <= 5; i++) box(x + i * 0.99, y + 21.69, z + 0.131, 0.081, 1.03, 0.081, ochre)
}

// La station haute s'appuie sur le rocher. Les contreforts descendent
// jusqu'au pied du versant et la galerie dessert les deux portes côté vallée.
function abutment({ wall, box, pane, snow }, { x, y, z, w, d, depth }) {
  const front = z + d / 2
  wall(x, y - depth * 0.5, z, w - 0.7, depth, d - 0.66, 0x76736b)
  for (const dir of [-1, 0, 1])
    for (const face of [-1, 1])
      wall(
        x + dir * (w * 0.5 - 0.42),
        y - depth * 0.5,
        z + face * (d / 2 - 0.62),
        0.78,
        depth,
        1.24,
        0x978f7d,
      )
  for (let down = 0.3; down < depth; down += 4.35) {
    wall(x, y - down, z, w, 0.55, d, 0x56595a)
    if (down > 6) continue
    for (const dir of [-1, 1]) {
      for (const i of [-1, 0, 1]) {
        pane(x + dir * w * 0.225 + i * 0.88, y - down - 1.61, front - 0.32, 0.76, 1.45, 0.14, 0x364952)
        pane(x + dir * (w * 0.5 - 0.38), y - down - 1.61, z + i * 1.41, 0.24, 1.45, 1.22, 0x364952)
      }
    }
  }
  box(x, y - 0.12, front + 0.58, w, 0.24, 1.86, iron)
  box(x, y + 1.07, front + 1.49, w, 0.077, 0.077, clay)
  snow(x, y + 1.13, front + 1.49, w, 0.056, 0.081, ice)
  for (let i = -4; i <= 4; i++) {
    box(x + i * w * 0.123, y + 0.52, front + 1.49, 0.09, 1.08, 0.092, iron)
    if (i % 2 === 0) box(x + i * w * 0.112, y - 0.92, front + 0.62, 0.19, 0.22, 2.4, iron, -0.79)
  }
  for (const dir of [-1, 1]) box(x + dir * w * 0.49, y + 1.07, front + 0.72, 0.09, 0.077, 1.56, clay)
}

function liftStation({ wall, box, snow, pane, drum, light, detail }, { x, y, z, w, d, kind }) {
  const high = kind === 'pylon'
  const top = high ? 20 : 17
  const gap = w * 0.5 - 0.52
  wall(x, y + 1.48, z, w, 2.94, d, 0x6f7776)
  pane(x, y + 4.26, z, w - 0.46, 2.7, d - 0.39, 0x436271)
  for (const side of [-1, 1]) {
    box(x + side * gap, y + 4.06, z, 0.52, 3.03, d, 0x594334)
    const doorX = x + side * (gap - 1.38)
    box(doorX, y + 1.24, z + d * 0.5, 1.93, 2.49, 0.24, 0x473e36)
    pane(doorX, y + 1.54, z + d * 0.5 + 0.12, 1.71, 1.54, 0.061, 0x344c50)
    detail(doorX, y + 1.24, z + d * 0.5 + 0.15, 0.086, 2.49, 0.091, bone)
    box(doorX, y + 2.59, z + d * 0.5 + 0.26, 2.31, 0.18, 0.76, clay)
    for (let i = -3; i <= 3; i++)
      detail(x + i * w * 0.13, y + 4.24, z + side * (d * 0.5 - 0.16), 0.116, 2.65, 0.16, 0x594334)
  }
  box(x, y + 5.73, z, w + 0.79, 0.51, d + 0.51, clay)
  snow(x, y + 6.1, z, w + 0.81, 0.26, d + 0.55, ice)
  // Portique de la gare et deux trains de galets.
  for (const k of [-1, 1]) {
    box(x, y + (top + 8.53) * 0.5, z + k * 3.71, 0.89, top - 3.47, 0.69, iron)
    for (let j = -1; j <= 1; j++) {
      drum(x + j * 0.83, y + top + 0.03 + j * 0.25, z + k * 2.15, 0.85, 0.39, 0.85, 0xbd522f, quarter)
      drum(x + j * 0.83, y + top + 0.03 + j * 0.25, z + k * 2.15, 0.44, 0.49, 0.44, 0x939b95, quarter)
    }
    box(x, y + top + 1.56, z + k * 2.16, 0.19, 2.01, 0.21, iron)
    light(x, y + top + 2.86, z + k * 3.62, 0.24, 0.31, 0.24, 0xfb3b1b)
  }
  box(x, y + top + 2.59, z, 1.69, 0.67, 8.44, iron)
  snow(x, y + top + 2.96, z, 1.77, 0.16, 8.53, ice)
  for (let j = 0; j < 4; j++) box(x, y + 7.61 + j * 2.5, z, 0.28, 0.24, 7.81, 0x546365, j % 2 ? 0.32 : -0.32)
}

// Le galbe des câbles et la position des deux cabines se calculent avec
// le même paramètre. Les cabines restent verticales quelle que soit la pente.
export function cablePoint(a, b, side, t, out = new T.Vector3()) {
  return out.set(
    a.x + (b.x - a.x) * t,
    a.y + 17 + (b.y + 3 - a.y) * t - 16 * t * (1 - t),
    a.z + (b.z - a.z) * t + side * 2.15,
  )
}

function gondolas(scene, { box }, a, b) {
  const jobs = []
  const yaw = Math.atan2(a.z - b.z, b.x - a.x)
  // Le quai central rejoint le plancher des deux cabines en bout de course.
  // Un accès technique vitré descend jusqu'au toit de chaque gare.
  for (const [station, t, dir] of [
    [a, 0.02, 1],
    [b, 0.98, -1],
  ]) {
    const { x, y, z } = cablePoint(a, b, 0, t)
    const floor = y - 4.37
    const h = floor - station.y - 6
    box(
      x - 1.42 * dir * Math.cos(yaw),
      floor - 0.18,
      z + 1.42 * dir * Math.sin(yaw),
      7.04,
      0.36,
      1.15,
      iron,
      0,
      yaw,
    )
    box(x, floor + 0.02, z, 4.24, 0.04, 1.14, ochre, 0, yaw)
    const shaftX = station.x + 1.66 * dir * Math.cos(yaw)
    const shaftZ = station.z - 1.66 * dir * Math.sin(yaw)
    box(shaftX, floor - h * 0.5 + 1.22, shaftZ, 2.4, h + 2.44, 2.57, 0x405964, 0, yaw)
    for (const side of [-1, 1]) {
      box(
        shaftX + side * 1.25 * Math.sin(yaw),
        floor - h * 0.5 + 1.22,
        shaftZ + side * 1.25 * Math.cos(yaw),
        0.17,
        h + 2.44,
        0.22,
        ochre,
        0,
        yaw,
      )
    }
    box(shaftX, floor + 2.48, shaftZ, 2.69, 0.19, 2.89, ice, 0, yaw)
  }
  for (const side of [-1, 1]) {
    const points = Array.from({ length: 25 }, (_, i) => cablePoint(a, b, side, i / 24))
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1],
        next = points[i]
      const middle = prev.clone().lerp(next, 0.5)
      const dist = prev.distanceTo(next)
      box(
        middle.x,
        middle.y,
        middle.z,
        dist + 0.08,
        0.098,
        0.098,
        0x252326,
        0,
        yaw,
        Math.asin((next.y - prev.y) / dist),
      )
    }
    const car = moving(scene, a, 'Cabine ' + (side === 1 ? 'amont' : 'aval'), (piece) => {
      piece(0, -0.8, 0, 0.2, 1.81, 0.2, iron)
      piece(0, -1.7, 0, 4, 0.34, 2.99, ice)
      piece(0, -2.61, 0, 3.71, 1.7, 2.81, 0x2d4550)
      for (const dir of [-1, 1]) {
        for (let i = -2; i <= 2; i++) piece(i * 0.91, -2.55, dir * 1.425, 0.11, 1.65, 0.13, clay)
        piece(dir * 1.874, -2.55, 0, 0.09, 1.64, 0.13, clay)
      }
      piece(0, -3.85, 0, 3.91, 0.99, 2.87, clay)
      piece(0, -4.41, 0, 3.69, 0.13, 2.71, iron)
      piece(0, -3.62, 0, 3.93, 0.16, 2.9, bone)
    })
    car.rotation.y = yaw
    jobs.push({
      mesh: car,
      update: (s) => cablePoint(a, b, side, 0.5 - 0.48 * side * Math.cos(s.time * 0.089), car.position),
    })
  }
  return jobs
}

function radar({ globe, drum, box, detail, light }, { x, y, z }) {
  drum(x, y + 6, z, 8.96, 12, 8.96, 0x817766)
  box(x, y + 1.29, z + 4.49, 1.93, 2.58, 0.23, iron)
  box(x, y + 2.74, z + 4.65, 2.34, 0.26, 0.85, ochre)
  for (let i = 0; i < 8; i++) {
    const angle = (i * quarter) / 2
    box(x + Math.sin(angle) * 4.45, y + 8.81, z + Math.cos(angle) * 4.45, 1.8, 1.36, 0.16, 0x344e59, 0, angle)
  }
  for (const dy of [1.22, 5.8, 10.86]) drum(x, y + dy, z, 9.23, 0.38, 9.23, iron)
  drum(x, y + 12, z, 11.44, 0.74, 11.44, 0x515756)
  globe(x, y + 16.28, z, 10.36, 10.36, 10.36, 0xe4ebe9)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    const px = x + Math.sin(a) * 5.45,
      pz = z + Math.cos(a) * 5.45
    detail(px, y + 12.85, pz, 0.085, 1.16, 0.096, iron)
    detail(px, y + 13.41, pz, 1.47, 0.089, 0.083, clay, 0, a)
  }
  box(x - 5.09, y + 10.41, z + 1, 0.13, 20.82, 0.13, iron)
  light(x - 5.09, y + 20.87, z + 1, 0.21, 0.33, 0.23, 0xff361b)
}

function portico(scene, { box, detail, drum, pane }, { x, y, z }) {
  const blue = 0x447275
  for (const k of [-1, 1]) {
    box(x + k * 7.38, y + 0.41, z, 1.44, 0.91, 10.58, iron)
    for (const d of [-1, 1]) {
      const zz = z + d * 3.93
      box(x + k * 7.38, y + 9.39, zz, 0.92, 18.55, 1.06, blue)
      for (const row of [4.57, 12.88]) box(x + k * 7.33, y + row, z, 0.52, 0.52, 11.51, blue, d * 0.795)
      drum(x + k * 7.38, y + 0.47, zz, 1.02, 1.55, 1.02, 0x242628, 0, 0, quarter)
      box(x + k * 7.38, y + 2.02, zz, 1, 1.99, 1.15, ochre)
    }
    box(x, y + 18.93, z + k * 2.92, 27.56, 1.13, 0.97, ochre)
    box(x, y + 22.68, z + k * 2.92, 27.56, 0.74, 0.68, blue)
    for (let i = -6; i <= 6; i++) {
      box(x + i * 2.08, y + 20.86, z + k * 2.92, 0.26, 4.35, 0.24, blue, 0, 0, i % 2 ? 0.512 : -0.512)
      detail(x + i * 2.08, y + 19.64, z + k * 3.49, 0.08, 1.13, 0.07, iron)
    }
    detail(x, y + 20.19, z + k * 3.49, 26.06, 0.08, 0.08, iron)
    box(x + k * 7.42, y + 18.13, z, 1.43, 1.26, 9.74, blue)
  }
  box(x + 7.44, y + 16.22, z + 2.9, 3.44, 2.98, 2.72, ochre)
  pane(x + 7.44, y + 16.66, z + 2.9, 3.62, 1.45, 2.86, 0x395967)
  for (const side of [-1, 1]) {
    box(x + side * 12.23, y + 18.88, z, 1.48, 1.29, 6.47, iron)
    box(x + side * 2.84, y + 1.53, z, 4.77, 3.02, 8.11, side === 1 ? 0x526d7e : 0x855144)
    for (let i = -7; i <= 7; i++)
      detail(x + side * 2.84 + i * 0.29, y + 1.53, z + 4.1, 0.16, 2.98, 0.11, iron)
  }
  const trolley = moving(scene, new T.Vector3(x, y + 18.21, z), 'Chariot du portique', (piece) => {
    piece(0, 0, 0, 2.16, 0.84, 6.3, iron)
    for (const k of [-1, 1]) piece(k * 0.49, -5.64, 0, 0.078, 11.11, 0.092, iron)
    piece(0, -11.33, 0, 1.41, 0.74, 0.81, ochre)
    piece(0, -12.01, 0, 0.22, 0.71, 0.24, iron)
    piece(0.23, -12.34, 0, 0.69, 0.19, 0.24, iron)
    piece(0.54, -12.21, 0, 0.17, 0.42, 0.24, iron)
  })
  return { mesh: trolley, update: (s) => (trolley.position.x = x + 4.4 * Math.sin(s.time * 0.21)) }
}

function beacon(scene, { tapered, drum, box, detail, spire, pane }, { x, y, z }) {
  tapered(x, y + 10.3, z, 7.27, 20.6, 7.27, bone)
  for (let i = 0; i < 3; i++) drum(x, y + 5.45 + i * 5.44, z, 7.04 - i * 0.605, 2.96, 7.04 - i * 0.605, clay)
  drum(x, y + 20.93, z, 7.82, 0.81, 7.82, iron)
  drum(x, y + 23.06, z, 4.67, 3.47, 4.67, 0x556871)
  spire(x, y + 25.37, z, 6.11, 1.93, 6.11, clay)
  box(x, y + 1.43, z + 3.64, 1.62, 2.93, 0.26, 0x36434b)
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    const px = x + 3.61 * Math.sin(a),
      pz = z + 3.61 * Math.cos(a)
    detail(px, y + 21.86, pz, 0.082, 1.16, 0.082, iron)
    detail(px, y + 22.44, pz, 1.31, 0.091, 0.092, iron, 0, a)
    if (i % 2 === 0) box(x + 2.34 * Math.sin(a), y + 23.06, z + 2.34 * Math.cos(a), 0.18, 3.66, 0.19, iron)
  }
  for (const dy of [2.4, 8.33, 13.68, 19.1])
    pane(x - 3.59 + dy * 0.049, y + dy, z, 0.24, 1.34, 0.86, 0x202c2f)
  const lens = new T.Mesh(
    new T.PlaneGeometry(1.51, 1.73).translate(0, 0, 2.58),
    new T.MeshBasicMaterial({ color: 0xffe287 }),
  )
  lens.name = 'Optique tournante'
  lens.position.set(x, y + 23.12, z)
  scene.add(lens)
  return { mesh: lens, update: (s) => (lens.rotation.y = s.time * 1.1) }
}

export function landmarks(scene, kit, terrain) {
  const jobs = []
  const sites = terrain.landmarks.map((site) => ({ ...site, ...foundation(site, terrain.height) }))
  for (const p of sites) {
    const { x, y, z, w, d, depth, kind, label } = p
    if (kind === 'pylon') abutment(kit, p)
    else kit.wall(x, y - depth * 0.5, z, w, depth, d, 0x786f62)
    switch (kind) {
      case 'mill':
        jobs.push(mill(scene, kit, p))
        break
      case 'silo':
        silos(kit, p)
        break
      case 'lift':
      case 'pylon':
        liftStation(kit, p)
        break
      case 'radar':
        radar(kit, p)
        break
      case 'crane':
        jobs.push(portico(scene, kit, p))
        break
      case 'beacon':
        jobs.push(beacon(scene, kit, p))
        break
    }
    const front = z + d * 0.5 + (kind === 'mill' ? 0.1 : 0)
    const door = kind === 'mill' || kind === 'beacon' || kind === 'radar'
    const width = door ? 3.1 : kind === 'pylon' ? 2.86 : 4.31
    const cx = door ? x - 2.77 : x
    for (const side of [-1, 1]) kit.box(cx + side * width * 0.37, y + 0.94, front, 0.11, 2.36, 0.129, iron)
    kit.box(cx, y + 1.82, front, width, 1.23, 0.14, iron)
    const plate = kit.plaque(cx, y + 1.82, front + 0.075, width - 0.1, 1.11, sign(label.toUpperCase()))
    plate.name = label
  }
  if (terrain.id === 'cimes')
    jobs.push(
      ...gondolas(
        scene,
        kit,
        sites.find((p) => p.kind === 'lift'),
        sites.find((p) => p.kind === 'pylon'),
      ),
    )
  const limit = kit.textures.low ? 540 : 780
  return (s, camera, indoors) => {
    for (const { mesh, update } of jobs) {
      if (!indoors) update(s)
      mesh.visible = !indoors && camera.position.distanceToSquared(mesh.position) < limit * limit
    }
  }
}
