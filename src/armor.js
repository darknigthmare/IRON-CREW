// Géométrie procédurale originale du Bélier. Unités en mètres, nez vers -Z.
// Les instances d'une pièce rigide partagent le même matériau et la même géométrie.
import * as T from 'three'

const PI = Math.PI
export const quarter = PI / 2
export const colors = {
  armor: 0x66694d,
  olive: 0x51573e,
  light: 0x858365,
  dark: 0x383f33,
  rubber: 0x1e2221,
  tire: 0x2d2c28,
  steel: 0x6a6e66,
  steelLight: 0xaaa695,
  rim: 0x48483c,
  cream: 0xd7d1b3,
  paint: 0x858b7c,
  panel: 0x39413f,
  black: 0x141a19,
  yellow: 0xe2a843,
  red: 0xc74a35,
  cloth: 0x465241,
}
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

// Pigments, usure en bordure, coulures et poussière sur acier.
function patina() {
  let seed = 41
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  return paintSurface(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f5f5ec'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 7500; i++) {
      const r = 1 + random() ** 3 * 28
      ctx.fillStyle = random() > 0.5 ? '#5648380b' : '#ffffff1a'
      ctx.beginPath()
      ctx.ellipse(random() * w, random() * h, r, r * (0.3 + random()), 0, 0, 2 * PI)
      ctx.fill()
    }
    for (let i = 0; i < 30000; i++) {
      ctx.fillStyle = random() > 0.5 ? '#352f2233' : '#ffffff80'
      ctx.fillRect(random() * w, random() * h, 1 + random(), 1 + random())
    }
    for (let side = 0; side < 4; side++) {
      ctx.translate(w, 0)
      ctx.rotate(quarter)
      const grad = ctx.createLinearGradient(0, 0, 0, 46)
      grad.addColorStop(0, '#1e191250')
      grad.addColorStop(1, '#64594000')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, 46)
      ctx.fillStyle = '#ffffffa0'
      ctx.fillRect(2, 1, w - 4, 3)
      for (let i = 0; i < 170; i++) {
        const x = random() * w
        const y = random() ** 4 * 25
        ctx.fillStyle = random() > 0.5 ? '#524b3e50' : '#ffffff'
        ctx.fillRect(x, y, 1 + random() * 7, 1 + random() * 2)
      }
    }
  }).map
}

export function forge() {
  const shapes = {
    box: new T.BoxGeometry(),
    round: new T.CylinderGeometry(1, 1, 1, 20),
    nut: new T.CylinderGeometry(1, 1, 1, 6),
    ball: new T.SphereGeometry(1, 12, 8),
    cone: new T.CylinderGeometry(0.28, 1, 1, 16),
  }
  const metal = new T.MeshPhongMaterial({
    map: patina(),
    specular: 0x1b1b19,
    shininess: 12,
    emissive: 0x080a09,
  })
  const tmp = new T.Object3D()
  const batches = new Map()
  function part(type, parent, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    tmp.position.set(x, y, z)
    tmp.scale.set(w, h, d)
    tmp.rotation.set(rx, ry, rz)
    tmp.updateMatrix()
    if (!batches.has(parent)) batches.set(parent, {})
    const batch = batches.get(parent)
    batch[type] ??= []
    batch[type].push([tmp.matrix.clone(), new T.Color(color)])
  }
  function finish() {
    for (const [parent, batch] of batches) {
      for (const [type, instances] of Object.entries(batch)) {
        const mesh = new T.InstancedMesh(shapes[type], metal, instances.length)
        instances.forEach(([matrix, tint], index) => {
          mesh.setMatrixAt(index, matrix)
          mesh.setColorAt(index, tint)
        })
        mesh.castShadow = parent.userData.armor === true
        parent.add(mesh)
      }
    }
    batches.clear()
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
  return {
    box: part.bind(null, 'box'),
    round: part.bind(null, 'round'),
    nut: part.bind(null, 'nut'),
    ball: part.bind(null, 'ball'),
    cone: part.bind(null, 'cone'),
    sign,
    finish,
  }
}

const {
  armor,
  olive,
  light,
  dark,
  rubber,
  tire,
  steel,
  steelLight,
  rim,
  cream,
  paint,
  panel,
  black,
  yellow,
  red,
} = colors

// Les 2 brins et les 2 demi-cercles constituent une boucle fermée. Les tuiles
// suivent le déplacement du châssis, y compris les rotations sur place.
function tracks(parent, f) {
  const { box, round, nut } = f
  const radius = 0.445
  const half = 2.67
  const straight = 2 * half
  const bend = PI * radius
  const length = 2 * (straight + bend)
  const count = 80
  const strips = new T.InstancedMesh(
    new T.BoxGeometry(0.61, 0.075, length / count - 0.009),
    new T.MeshPhongMaterial({ color: 0x443f38, specular: 0x171718 }),
    count * 2,
  )
  strips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  strips.castShadow = true
  parent.add(strips)
  const tmp = new T.Object3D()
  const offset = [0, 0]
  for (const side of [-1, 1]) {
    const x = side * 1.445
    box(parent, black, x, 0.48, 0, 0.35, 0.39, 5.34)
    for (let i = 0; i < 7; i++) {
      const z = i * 0.89 - half
      round(parent, tire, x, 0.485, z, 0.405, 0.53, 0.405, 0, 0, quarter)
      round(parent, olive, x + side * 0.246, 0.485, z, 0.346, 0.064, 0.346, 0, 0, quarter)
      round(parent, dark, x + side * 0.284, 0.485, z, 0.263, 0.028, 0.263, 0, 0, quarter)
      round(parent, armor, x + side * 0.31, 0.485, z, 0.13, 0.07, 0.13, 0, 0, quarter)
      nut(parent, rim, x + side * 0.347, 0.485, z, 0.079, 0.02, 0.079, 0, 0, quarter)
      for (let j = 0; j < 8; j++) {
        const a = (j * PI) / 4
        nut(
          parent,
          steel,
          x + side * 0.296,
          0.485 + Math.sin(a) * 0.19,
          z + Math.cos(a) * 0.19,
          0.024,
          0.023,
          0.024,
          0,
          0,
          quarter,
        )
      }
    }
  }
  let initialized = false
  return (dt, speed, turn) => {
    if (initialized && !speed && !turn) return
    initialized = true
    for (let j = 0; j < 2; j++) {
      const sign = 2 * j - 1
      offset[j] = (offset[j] + speed * dt - sign * 1.445 * turn) % length
      for (let i = 0; i < count; i++) {
        const d = (length + (i * length) / count + offset[j]) % length
        const a =
          d < straight
            ? 0
            : d < straight + bend
              ? (d - straight) / radius
              : d < length - bend
                ? PI
                : (d - 2 * straight) / radius
        const z =
          d < straight
            ? d - half
            : d < straight + bend
              ? half + Math.sin(a) * radius
              : d < length - bend
                ? half - (d - straight - bend)
                : -half + Math.sin(a) * radius
        tmp.position.set(sign * 1.445, 0.485 - radius * Math.cos(a), z)
        tmp.rotation.x = -a
        tmp.updateMatrix()
        strips.setMatrixAt(j * count + i, tmp.matrix)
      }
    }
    strips.instanceMatrix.needsUpdate = true
  }
}

// Le puits du conducteur est en avant du panier de tourelle.
export function makeHull(root, f) {
  root.userData.armor = true
  const { box, round, nut, sign } = f
  const roll = tracks(root, f)
  box(root, dark, 0, 0.674, 0.12, 2.24, 0.544, 6.46)
  box(root, armor, 0, 1.16, 0.78, 2.55, 0.74, 5.38)
  box(root, olive, 0, 0.815, -3.27, 2.4, 0.782, 0.255, -0.32)
  box(root, armor, 0, 1.13, -3.225, 2.77, 0.12, 0.28, -0.135)
  box(root, olive, 0, 1.47, 3.405, 3.33, 0.18, 0.2)
  for (const side of [-1, 1]) {
    box(root, olive, side * 1.346, 1.16, -2.43, 0.954, 0.4, 1.58)
    box(root, dark, side * 1.46, 1.12, 0.48, 0.688, 0.28, 5.74)
    box(root, armor, side * 1.475, 1.37, 0.1, 0.71, 0.198, 6.49)
    box(root, rubber, side * 1.48, 0.964, -3.16, 0.58, 0.63, 0.084, -0.12)
    box(root, dark, side * 1.48, 1.15, -3.21, 0.614, 0.31, 0.05)
    // Patins de rechange, prises de remorquage et bandes de reconnaissance.
    for (let i = 0; i < 4; i++) {
      const x = side * (0.564 + 0.17 * i)
      box(root, rim, x, 0.821, -3.426, 0.145, 0.467, 0.05, -0.32)
      box(root, dark, x, 0.829, -3.46, 0.104, 0.257, 0.065, -0.32)
      for (const k of [-1, 1]) {
        nut(root, steel, x, 0.811 + k * 0.179, -3.458 - k * 0.054, 0.023, 0.034, 0.023, quarter - 0.32)
      }
    }
    box(root, black, side * 0.342, 0.656, -3.37, 0.268, 0.145, 0.104, -0.32)
    round(root, steel, side * 0.342, 0.65, -3.482, 0.047, 0.194, 0.047, 0, 0, quarter)
    for (const k of [-1, 1]) {
      box(root, olive, side * 0.342 + k * 0.096, 0.654, -3.444, 0.052, 0.134, 0.198, -0.32)
    }
    box(root, light, side * 1.48, 1.146, -3.243, 0.46, 0.084, 0.013)
    box(root, yellow, side * 1.624, 1.146, -3.253, 0.061, 0.082, 0.01, 0, 0, -0.338)
    for (let i = 0; i < 7; i++) {
      const z = i * 0.87 - 2.54
      box(root, i % 3 ? olive : armor, 1.766 * side, 1.03, z, 0.085, 0.63, 0.843, 0, 0, 0.05 * side)
      box(root, dark, 1.809 * side, 1.245, z, 0.037, 0.065, 0.718)
      box(root, rim, 1.821 * side, 1.041, z, 0.024, 0.142, 0.596)
      box(root, dark, 1.828 * side, 1.063, z, 0.033, 0.031, 0.623)
      for (const offset of [-0.32, 0.32]) {
        nut(root, steel, side * 1.839, 1.245, z + offset, 0.032, 0.027, 0.032, 0, 0, quarter)
      }
    }
    box(root, dark, side * 1.521, 1.486, -2.863, 0.38, 0.258, 0.277)
    round(root, steel, side * 1.521, 1.508, -3.03, 0.122, 0.172, 0.122, quarter)
    round(root, cream, side * 1.521, 1.508, -3.127, 0.101, 0.025, 0.101, quarter)
    for (let i = -1; i < 2; i++) {
      box(root, dark, side * 1.521, 1.5 + 0.058 * i, -3.146, 0.24, 0.012, 0.013)
    }
    // Caisses et poignées sur le capot moteur.
    for (let i = 0; i < 2; i++) {
      const z = 2.35 + i * 0.59
      box(root, dark, side * 1.45, 1.58, z, 0.55, 0.28, 0.55)
      box(root, armor, side * 1.45, 1.75, z, 0.57, 0.063, 0.565)
      round(root, steel, side * 1.73, 1.64, z, 0.021, 0.24, 0.021, quarter)
    }
    box(root, dark, side * 0.542, 1.55, 2.669, 1.036, 0.107, 1.182)
    for (let i = 0; i < 14; i++) {
      box(root, rim, side * 0.542, 1.62, 2.16 + i * 0.078, 0.93, 0.046, 0.044, -0.35)
    }
    round(root, black, side * 0.805, 1.09, 3.53, 0.143, 0.143, 0.143, quarter)
    round(root, steel, side * 0.805, 1.09, 3.535, 0.155, 0.112, 0.155, quarter)
    box(root, red, side * 1.46, 1.292, 3.484, 0.242, 0.101, 0.06)
    // Encadrement du pare-brise du conducteur.
    box(root, armor, side * 0.824, 1.452, -2.55, 0.14, 0.706, 1.138)
    box(root, rubber, side * 0.729, 1.497, -3.048, 0.11, 0.562, 0.173)
    box(root, paint, side * 0.709, 1.497, -2.987, 0.08, 0.58, 0.077)
    box(root, dark, side * 0.478, 1.476, -3.073, 0.045, 0.515, 0.074, 0, 0, -0.16 * side)
  }
  box(root, armor, 0, 1.787, -2.54, 1.765, 0.12, 1.188)
  box(root, panel, 0, 1.702, -3.054, 1.46, 0.061, 0.167)
  box(root, rubber, 0, 1.204, -3.087, 1.56, 0.075, 0.132)
  box(root, dark, 0, 1.505, -1.96, 1.93, 0.67, 0.156)
  const serial = paintSurface(512, 96, (c) => {
    c.fillStyle = '#181a16'
    c.fillRect(0, 0, 512, 96)
    c.fillStyle = '#e6e5d4'
    c.fillRect(10, 10, 80, 76)
    c.fillStyle = '#304d6b'
    c.fillRect(10, 10, 26, 76)
    c.fillStyle = '#c85439'
    c.fillRect(64, 10, 26, 76)
    c.fillStyle = '#ecead5'
    c.font = 'bold 73px monospace'
    c.fillText('IC-004-BL', 107, 74)
  })
  sign(root, serial, 0, 0.905, -3.443, 0.845, 0.154, -0.32, PI)
  sign(root, serial, 0, 1.08, 3.481, 0.845, 0.154)
  return roll
}

export function makeTurret(turret, f) {
  turret.userData.armor = true
  const { box, round, nut, sign } = f
  const sideNumber = paintSurface(512, 214, (c) => {
    c.fillStyle = '#e0dbc1'
    c.font = '900 224px monospace'
    c.fillText('04', 16, 189)
    c.translate(349, 105)
    c.rotate(PI / 4)
    c.lineWidth = 13
    c.strokeStyle = '#e0dbc1'
    c.strokeRect(-56, -56, 112, 112)
    c.fillRect(-18, -18, 36, 36)
  })
  round(turret, black, 0, 1.596, 0, 1.249, 0.18, 1.248)
  box(turret, olive, 0, 1.702, 0.133, 2.63, 0.189, 3.424)
  box(turret, olive, 0, 2.228, 1.628, 2.295, 0.6, 0.275)
  box(turret, dark, 0, 2.212, -1.533, 0.794, 0.529, 0.335)
  box(turret, dark, 0, 2.544, -0.652, 2.652, 0.133, 1.862)
  box(turret, armor, 0, 2.544, 1.513, 2.655, 0.133, 0.501)
  box(turret, armor, -0.782, 2.544, 0.753, 1.076, 0.133, 1.069)
  box(turret, armor, 1.013, 2.544, 0.753, 0.638, 0.133, 1.069)
  for (const side of [-1, 1]) {
    box(turret, armor, side * 1.295, 2.122, 0.06, 0.259, 0.912, 3.253, 0, 0, side * 0.17)
    box(turret, olive, side * 1.376, 2.112, 0.02, 0.087, 0.663, 3.21, 0, 0, side * 0.17)
    sign(turret, sideNumber, side * 1.46, 2.174, 0.37, 1.071, 0.435, 0, side * quarter, true)
    box(turret, dark, side * 1.089, 2.224, -1.516, 0.129, 0.605, 0.207)
    box(turret, rubber, side * 0.699, 2.462, -1.526, 0.84, 0.102, 0.178)
    for (let i = 0; i < 10; i++) {
      nut(turret, rim, side * 1.46, 1.868, -1.337 + 0.299 * i, 0.032, 0.046, 0.032, 0, 0, quarter)
    }
    for (let i = 0; i < 4; i++) {
      round(
        turret,
        olive,
        side * 1.481,
        2.281,
        -0.789 - i * 0.193,
        0.087,
        0.44,
        0.087,
        -0.39,
        0,
        -side * 0.67,
      )
      round(
        turret,
        dark,
        side * 1.621,
        2.445,
        -0.854 - i * 0.193,
        0.072,
        0.023,
        0.072,
        -0.39,
        0,
        -side * 0.67,
      )
    }
    // Rail, sangles et paquetage.
    round(turret, steel, side * 1.466, 2.453, 0.134, 0.018, 1.064, 0.018, quarter)
    for (const z of [-0.382, 0.651]) {
      round(turret, dark, side * 1.384, 2.453, z, 0.031, 0.182, 0.031, 0, 0, quarter)
    }
    box(turret, dark, side * 1.468, 2.177, 1.21, 0.173, 0.521, 0.547)
    box(turret, armor, side * 1.527, 2.31, 1.21, 0.118, 0.225, 0.575)
    for (const z of [1.052, 1.368]) {
      box(turret, rim, side * 1.52, 2.177, z, 0.164, 0.541, 0.041)
      box(turret, steel, side * 1.61, 2.178, z, 0.021, 0.042, 0.06)
    }
    round(turret, rim, side * 1.051, 2.677, 1.515, 0.076, 0.256, 0.076)
    round(turret, dark, side * 1.051, 3.488, 1.515, 0.012, 1.549, 0.012)
    box(turret, dark, side * 0.721, 2.222, 1.913, 1.37, 0.649, 0.552)
    box(turret, olive, side * 0.721, 2.527, 1.913, 1.418, 0.107, 0.584)
    for (let i = 0; i < 3; i++) {
      box(turret, rim, side * (0.207 + i * 0.503), 2.239, 1.919, 0.067, 0.706, 0.603)
    }
    box(turret, armor, side * 0.721, 1.882, -1.59, 0.862, 0.241, 0.045)
  }
  // Trappe articulée et coupole du chef, réellement ouvertes sur la tourelle.
  const ring = group(turret, 0.23, 0, 0.767)
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    const x = 0.486 * Math.sin(a)
    const z = 0.486 * Math.cos(a)
    box(ring, olive, x, 2.69, z, 0.476, 0.249, 0.131, 0, a)
    box(ring, dark, x, 3.241, z, 0.457, 0.138, 0.135, 0, a)
    box(ring, dark, x, 2.981, z, 0.043, 0.463, 0.124, 0, a)
    nut(ring, steel, x, 2.799, z, 0.031, 0.05, 0.031)
  }
  // Décaler les montants pour dégager la vue dans l'axe du char.
  ring.rotation.y = PI / 8
  const hatch = group(turret, 0.23, 3.359, 1.274)
  hatch.userData.armor = true
  round(hatch, armor, 0, 0, -0.507, 0.538, 0.112, 0.538)
  round(hatch, rim, 0, -0.066, -0.507, 0.424, 0.058, 0.424)
  round(hatch, dark, 0, 0.101, -0.507, 0.111, 0.133, 0.111)
  box(hatch, olive, 0, 0.17, -0.507, 0.417, 0.071, 0.067)
  box(hatch, cream, 0, -0.142, -0.507, 0.39, 0.041, 0.047)
  for (const side of [-1, 1]) {
    box(hatch, olive, side * 0.184, -0.103, -0.507, 0.048, 0.11, 0.047)
    round(hatch, steel, side * 0.191, 0, 0, 0.072, 0.251, 0.072, 0, 0, quarter)
  }
  const pitch = group(turret, 0, 2.23, 0)
  const gun = group(pitch)
  gun.userData.armor = true
  round(gun, olive, 0, 0, -1.686, 0.316, 0.552, 0.316, quarter)
  round(gun, dark, 0, 0, -2.356, 0.192, 1.066, 0.192, quarter)
  round(gun, armor, 0, 0, -3.705, 0.122, 3.566, 0.122, quarter)
  for (const z of [-2.125, -2.284, -2.443, -2.602, -2.766]) {
    round(gun, olive, 0, 0, z, 0.202, 0.088, 0.202, quarter)
  }
  for (const z of [-3.264, -3.783, -4.559, -4.755]) {
    round(gun, dark, 0, 0, z, 0.143, 0.095, 0.143, quarter)
  }
  round(gun, olive, 0, 0, -4.659, 0.166, 0.172, 0.166, quarter)
  round(gun, steel, 0, 0, -5.427, 0.146, 0.338, 0.146, quarter)
  round(gun, black, 0, 0, -5.599, 0.115, 0.01, 0.115, quarter)
  // Culasse fictive animée, visible des deux côtés.
  box(gun, panel, 0, -0.026, -0.65, 0.585, 0.469, 1.337)
  box(gun, steel, 0, -0.026, -0.134, 0.617, 0.493, 0.274)
  round(gun, rubber, 0, -0.043, 0.014, 0.147, 0.046, 0.147, quarter)
  round(gun, black, 0, -0.043, 0.042, 0.098, 0.017, 0.098, quarter)
  for (const side of [-1, 1]) {
    round(gun, rim, side * 0.294, 0.064, -0.832, 0.072, 0.801, 0.072, quarter)
    round(gun, steelLight, side * 0.294, 0.064, -0.404, 0.036, 0.535, 0.036, quarter)
    box(gun, yellow, side * 0.313, -0.107, -0.332, 0.018, 0.075, 0.403)
  }
  return { hatch, gun, pitch }
}
