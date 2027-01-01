import * as T from 'three'
import { consoleArc } from './crew-fit.js'
import { colors, group, quarter } from './forge.js'

const { cloth, hide, rubber, steel, black, rim, red, tire } = colors
const { smoothstep, lerp } = T.MathUtils
const TAU = Math.PI * 2

// Patron par sections ovales, cotes en mm. Les coutures, les renforts et
// l'ombrage des plis sont intégrés aux maillages, sans décalque supplémentaire.
function skin(f, parent, material, rows, sides, circumference, length, point) {
  const pos = [],
    tint = [],
    uv = [],
    indices = []
  const step = sides + 1
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= sides; j++) {
      const [x, y, z, light = 1] = point(i, (j / sides) * TAU)
      pos.push(x * 0.001, y * 0.001, z * 0.001)
      tint.push(light, light, light)
      uv.push((j / sides) * circumference * 0.001, (i / rows) * length * 0.001)
      if (i && j) {
        const d = i * step + j
        indices.push(d - step - 1, d - step, d, d - step - 1, d, d - 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // Le dépliage UV est ouvert, mais le tissu est continu à la jonction.
  const n = geo.attributes.normal,
    avg = new T.Vector3(),
    other = new T.Vector3()
  for (let i = 0; i <= rows; i++) {
    const a = i * step,
      b = a + sides
    avg.fromBufferAttribute(n, a).add(other.fromBufferAttribute(n, b)).normalize()
    n.setXYZ(a, avg.x, avg.y, avg.z)
    n.setXYZ(b, avg.x, avg.y, avg.z)
  }
  f.part(geo, parent, material)
}

// Une couture en relief suit le galbe du gant, y compris dans sa pose ouverte.
function stitching(f, hand, points) {
  if (f.low) return
  const path = new T.CatmullRomCurve3(
    points.map(([x, y, z]) => new T.Vector3(x * 0.001, y * 0.001, z * 0.001)),
  )
  const rows = 54,
    sides = 5
  const seam = new T.TubeGeometry(path, rows, 0.00091, sides)
  const tone = []
  for (let i = 0; i <= rows; i++) {
    const strand = i % 4 < 2 ? 3.9 : 0.16
    for (let j = 0; j <= sides; j++) tone.push(strand, strand, strand)
  }
  seam.setAttribute('color', new T.Float32BufferAttribute(tone, 3))
  f.part(seam, hand, hide)
}

// Main droite. La gauche partage les mêmes tampons de sommets par symétrie.
// Deux galbes de paume et deux enroulements des phalanges partagent la
// topologie afin d'interpoler la prise entre levier et objet porté.
function gauntlet(f, open) {
  const hand = new T.Group()
  // Bornes dans le tampon de cuir fusionné. Les surpiqûres du pouce
  // suivent son mouvement, la bride et les coutures de paume restent libres.
  const digits = (hand.userData.digits = [])
  let count = 0
  const part = f.part
  f = {
    ...f,
    part(geometry, parent, material) {
      if (material === hide) count += geometry.attributes.position.count
      part(geometry, parent, material)
    },
  }
  const shift = open ? 29 : 0
  const palm = [
    // z, centre x et y, rayons horizontal et vertical
    [130, 43, -30, 3, 4],
    [124, 43, -28, 28, 30],
    [110, 44, -25, 33, 36],
    [96, 45, -20, 32, 36],
    [88, 45, -16, 33, 39],
    [76, 45, -12, 34, 45],
    [68, 46, -8, 32, 47],
    [60, 46, -6, 32, 50],
    [52, 46, -5, 30, 51],
    [44, 47, -4, 27, 51],
    [34, 48, -3, 24, 52],
    [26, 49, -2, 21, 52],
    [16, 49, -1, 20, 52],
    [5, 49, 0, 20, 51],
    [-6, 49, 0, 19, 50],
    [-13, 49, 0, 16, 46],
    [-18, 48, 0, 11, 40],
    [-21, 48, 0, 2, 22],
  ]
  function palmSurface(i, a) {
    const [z, x, y, w, h] = palm[i]
    const c = Math.cos(a),
      s = Math.sin(a)
    const fold = Math.sin(i * 2.9 + c * 3) * Math.max(0, 1 - Math.abs(i - 6) * 0.18)
    const patch = smoothstep(s, 0.44, 0.68) * smoothstep(i, 2, 6)
    const wear = 1.16 + 0.26 * fold + 0.12 * c - 0.64 * patch
    const base = smoothstep(i, 4, 8)
    return [
      x + shift * (0.52 + 0.48 * base) + s * (w + fold + 2 * patch),
      y + c * (h + fold),
      z + shift * (0.47 - 0.43 * base) + 8 * c,
      wear,
    ]
  }
  skin(f, hand, hide, palm.length - 1, f.low ? 16 : 32, 215, 165, palmSurface)
  stitching(
    f,
    hand,
    Array.from({ length: 11 }, (_, i) => palmSurface(i + 3, 0.58)),
  )
  stitching(
    f,
    hand,
    Array.from({ length: 13 }, (_, i) => palmSurface(4, (i - 6) * 0.23)),
  )
  // Les doigts ne suivent pas un tore complet. Leur longueur reste presque
  // constante sur le gros diamètre et l'auriculaire s'arrête le premier.
  const rows = f.low ? 14 : 26
  for (let j = 0; j < 4; j++) {
    digits.push(count)
    const r = 13 - j * 0.64
    const radius = 30 + shift + r
    const length = [109, 114, 106, 91][j]
    const height = 35 - j * 24
    skin(f, hand, hide, rows, f.low ? 10 : 18, 80, length, (i, a) => {
      const t = i / rows,
        u = (t * length) / radius - 0.064
      const end = smoothstep(t, 0.89, 1)
      const crease = Math.exp(-((t - 0.38) ** 2) * 720) + Math.exp(-((t - 0.69) ** 2) * 920)
      const pad = Math.max(0, Math.sin(t * 9.6)) ** 2
      const c = Math.cos(a),
        s = Math.sin(a)
      const radial = (1 - crease * 0.119 - t * 0.11) * Math.sqrt(1 - end * end)
      const out = radius + s * radial * (r + Math.max(0, s) * pad * 2.1)
      const seam = Math.max(0, 1 - Math.abs(s - 0.41) * 14)
      const val = (0.8 + 0.38 * s - 0.36 * crease + 0.28 * seam) * (s > 0.56 && t < 0.69 ? 0.46 : 1)
      return [
        Math.cos(u) * out,
        height + 2.6 * Math.sin(t * 4.3 - j * 0.14) + c * r * radial,
        -Math.sin(u) * out,
        val,
      ]
    })
  }
  // Opposabilité du pouce, éminence thénar, insert caoutchouc et double piqûre.
  digits.push(count)
  const thumb = [
    [48, -18, 79, 20, 20],
    [37, -12, 76, 25, 24],
    [29, -5, 73, 25, 23],
    [22, 1, 69, 23, 22],
    [15, 8, 66, 21, 20],
    [10, 14, 65, 21, 20],
    [6, 18, 64, 19, 19],
    [3, 20, 63, 18, 18],
    [0, 23, 62, 20, 20],
    [-4, 27, 61, 20, 19],
    [-9, 31, 60, 19, 18],
    [-13, 35, 59, 18, 18],
    [-15, 37, 58, 16, 17],
    [-17, 39, 57, 17, 18],
    [-19, 41, 56, 17, 18],
    [-21, 43, 54, 17, 17],
    [-23, 45, 52, 16, 17],
    [-25, 47, 50, 16, 16],
    [-27, 49, 47, 15, 16],
    [-28, 50, 44, 13, 14],
    [-29, 51, 41, 10, 11],
    [-30, 52, 39, 6, 7],
    [-31, 53, 38, 0, 0],
  ]
  const path = thumb.map(([x, y, z], i) => {
    const forward = smoothstep(i, 2, 20)
    const trigger = open ? 0 : (48 - x) / 79
    return new T.Vector3(
      x + shift * (0.62 - 0.16 * forward) + 25 * trigger,
      y - 13 * forward * Number(open) + 17 * trigger,
      z + shift * (0.52 + 0.31 * forward) + (open ? 0 : (78 - z) * 0.63),
    )
  })
  // Axe oblique pour éviter un retournement de couture lorsque le pouce
  // devient vertical sur le bouton de la manette.
  const up = new T.Vector3(0.69, 0.72, 0)
  const frames = path.map((p, i) => {
    const axis = (path[i + 1] || p)
      .clone()
      .sub(path[i - 1] || p)
      .normalize()
    const normal = new T.Vector3().crossVectors(up, axis).normalize()
    return [new T.Vector3().crossVectors(axis, normal), normal]
  })
  const pt = new T.Vector3()
  function thumbSurface(i, a) {
    const [, , , h, w] = thumb[i]
    const [vertical, back] = frames[i]
    const c = Math.cos(a),
      s = Math.sin(a)
    const edge = Math.min(1, (s - 0.42) * 8, i - 6, 20 - i)
    const patch = smoothstep(edge, -1, 1)
    const inset = i === 7 || i === 12 ? 0.57 : 1
    pt.copy(path[i])
      .addScaledVector(vertical, c * h)
      .addScaledVector(back, s * (w + patch * 1.6))
    return [pt.x, pt.y, pt.z, (1.3 - patch * 0.78) * inset]
  }
  skin(f, hand, hide, thumb.length - 1, f.low ? 14 : 32, 115, 130, thumbSurface)
  for (const a of [0.55, Math.PI - 0.55])
    stitching(
      f,
      hand,
      Array.from({ length: 13 }, (_, i) => thumbSurface(i + 7, a)),
    )
  stitching(
    f,
    hand,
    Array.from({ length: 9 }, (_, i) => thumbSurface(7, 0.55 + i * 0.253)),
  )
  digits.push(count)
  // Bride de poignet et surpiqûres claires. Axe +z vers le coude.
  const band = [
    [92, 29],
    [94, 35],
    [96, 36],
    [98, 36],
    [99, 35],
    [101, 37],
    [106, 36],
    [112, 37],
    [117, 36],
    [119, 37],
    [121, 35],
    [122, 36],
    [124, 35],
    [125, 26],
  ]
  skin(f, hand, rubber, band.length - 1, f.low ? 20 : 52, 221, 33, (i, a) => {
    const [z, r] = band[i],
      c = Math.cos(a),
      s = Math.sin(a)
    const thread = (i === 3 || i === 11) && Math.cos(a * 17) > 0.06
    return [
      44 + shift * 0.52 - r * s,
      -26 + (r + 3) * c - (z - 109) * 0.25,
      z + shift * 0.47 + 10 * c,
      thread ? 9 : 1.52 + 0.35 * Math.cos(a * 14),
    ]
  })
  f.build(hand)
  return hand
}

// Manches en sergé. Chaque tronçon garde sa longueur en mètres, avec un
// soufflet sur le coude et des plis transversaux plus fins près du poignet.
function jacket(f, forearm, length) {
  const segment = new T.Group()
  const stations = forearm
    ? [
        [-0.18, 1],
        [-0.12, 47],
        [-0.02, 65],
        [0.23, 74],
        [0.52, 66],
        [0.79, 53],
        [0.94, 43],
        [1, 30],
        [1.02, 1],
      ]
    : [
        [-0.23, 1],
        [-0.19, 63],
        [-0.09, 84],
        [0.1, 89],
        [0.35, 84],
        [0.68, 71],
        [0.91, 63],
        [1, 64],
        [1.11, 53],
        [1.17, 1],
      ]
  const rows = f.low ? 24 : 52
  skin(f, segment, cloth, rows, f.low ? 14 : 30, 430, length * 1000, (i, a) => {
    const t = lerp(stations[0][0], stations.at(-1)[0], i / rows)
    const idx = stations.findIndex(([y], j) => j > 0 && y >= t - 1e-6)
    const [y0, r0] = stations[idx - 1],
      [y1, r1] = stations[idx]
    const base = lerp(r0, r1, (t - y0) / (y1 - y0))
    const fold =
      Math.sin(t * 34 + Math.sin(a * 2 + t * 7) * 1.3) + 0.49 * Math.sin(t * 67 + Math.cos(a * 3) * 2.1)
    const underCuff = forearm ? smoothstep(t, 0.68, 0.81) : 0
    const pleat = fold * Math.min(1, base / 36) * (1 + 0.25 * Math.cos(6 * a)) * (1 - underCuff)
    const seam = Math.cos(2 * a) > 0.99
    const radius = Math.max(0.1, base + 3.75 * pleat + Math.sin(5 * a + 2 * t) * 2 + Number(seam))
    const color = (seam ? 0.58 : 1) + 0.17 * pleat + 0.11 * Math.cos(5 * a + 2 * t)
    return [Math.cos(a) * radius, t * length * 1000, -Math.sin(a) * radius * 0.94, color]
  })
  if (forearm) {
    const cuff = [
      [0.79, 54],
      [0.798, 60],
      [0.81, 60],
      [0.82, 58],
      [0.9, 54],
      [0.91, 55],
      [0.926, 54],
      [0.931, 49],
      [0.94, 49],
      [0.988, 42],
      [0.996, 41],
      [1, 29],
    ]
    skin(f, segment, rubber, cuff.length - 1, f.low ? 20 : 52, 360, 61, (i, a) => {
      const [t, r] = cuff[i]
      const thread = i === 2 || i === 5
      const rib = Math.sin(a * 21)
      return [
        Math.cos(a) * (r + rib),
        length * 1000 * t,
        -Math.sin(a) * (r + rib),
        thread && rib > 0 ? 7 : i > 6 ? 1.65 + 0.74 * rib : 2.2 + 0.22 * rib,
      ]
    })
  }
  f.build(segment)
  return segment
}

const arm = 0.309,
  forearm = 0.273
const cache = new WeakMap()

export function models(f) {
  if (!cache.has(f)) {
    const hand = gauntlet(f, false)
    const cargo = gauntlet(f, true)
    const grasp = hand.clone()
    grasp.children.forEach((mesh, i) => {
      const geo = (mesh.geometry = mesh.geometry.clone())
      for (const key of ['position', 'normal'])
        geo.morphAttributes[key] = [cargo.children[i].geometry.attributes[key]]
      mesh.updateMorphTargets()
      geo.computeBoundingSphere()
    })
    const articulated = grasp.clone()
    const bounds = hand.userData.digits
    for (const mesh of articulated.children) {
      if (mesh.geometry.attributes.position.count !== bounds.at(-1)) continue
      const geo = (mesh.geometry = mesh.geometry.clone())
      for (const key of ['position', 'normal']) {
        const open = geo.morphAttributes[key][0]
        for (let i = 0; i < 5; i++) {
          const digit = geo.attributes[key].clone()
          digit.array.set(open.array.subarray(bounds[i] * 3, bounds[i + 1] * 3), bounds[i] * 3)
          geo.morphAttributes[key].push(digit)
        }
      }
      mesh.updateMorphTargets()
    }
    cache.set(f, { hand, grasp, articulated, upper: jacket(f, false, arm), lower: jacket(f, true, forearm) })
  }
  return cache.get(f)
}

// Fermeture successive du majeur, des doigts voisins et enfin du pouce.
// Chaque cible locale corrige le poids global de la paume pour son doigt.
export function wrapFingers(hand, close) {
  const opening = 1 - smoothstep(close, 0, 1)
  for (const part of hand.children) {
    const weights = part.morphTargetInfluences
    if (!weights) continue
    weights[0] = opening
    if (weights.length === 1) continue
    for (const [i, delay] of [0.12, 0, 0.06, 0.18, 0.29].entries()) {
      weights[i + 1] = 1 - smoothstep(close, delay, 0.71 + delay) - opening
    }
  }
}

function sleeve(k, seat, upper, lower, basket) {
  const shoulder = new T.Vector3(seat.x + k * 0.19, 0, seat.z + 0.105)
  const elbow = new T.Vector3(),
    wrist = new T.Vector3()
  const axis = new T.Vector3(),
    bend = new T.Vector3(),
    normal = new T.Vector3()
  const basis = new T.Matrix4(),
    goal = new T.Vector3()
  const q = new T.Quaternion(),
    frame = new T.Quaternion()
  function segment(obj, a, b) {
    obj.position.copy(a)
    axis.subVectors(b, a).normalize()
    if (Math.abs(axis.x) < 0.999) normal.set(0, -axis.z, axis.y).normalize()
    else normal.set(-axis.y, axis.x, 0).normalize()
    bend.crossVectors(axis, normal)
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(bend, axis, normal))
  }
  return (grip, lift, target, torso, release) => {
    lower.visible = upper.visible = grip.visible
    if (!grip.visible) return
    const weight = target?.userData.weight || 0
    grip.position.set(0, 0, 0)
    grip.quaternion.identity()
    if (weight) {
      // De l'objet dans le repère du mécanisme à la commande dans le repère du siège.
      const pivot = grip.parent
      pivot.worldToLocal(target.getWorldPosition(goal))
      grip.position.lerp(goal, weight)
      const arc = weight * (1 - weight) * 4
      grip.position.y += 0.079 * arc
      grip.position.z += 0.048 * arc
      frame.copy(pivot.getWorldQuaternion(q)).invert().multiply(target.getWorldQuaternion(q))
      grip.quaternion.slerp(frame, weight)
    }
    const model = grip.children[0]
    // Les doigts quittent le levier avant le retrait du poignet et se
    // referment après le retour. Le pivot reste commandé par la conduite.
    if (!weight && release > 0) {
      const away = smoothstep(release, 0.24, 1)
      grip.position.set(-k * 0.042 * away, 0.066 * away, 0.082 * away)
      grip.rotation.set(0.09 * away, 0, k * 0.3 * away)
    }
    const opening = weight ? (target.userData.closed ? 0 : weight) : release
    if (release > 0) wrapFingers(model, 1 - opening)
    else
      for (const mesh of model.children)
        if (mesh.morphTargetInfluences) {
          mesh.morphTargetInfluences.fill(0)
          mesh.morphTargetInfluences[0] = opening
        }
    const scale = torso?.userData.bodyScale ?? 1
    upper.scale.setScalar(scale)
    lower.scale.setScalar(scale)
    model.scale.set(k * scale, scale, scale)
    shoulder.set(k * 0.19, -0.21, 0.105).multiplyScalar(scale)
    if (torso) shoulder.applyQuaternion(torso.quaternion).add(torso.position)
    shoulder.x += seat.x
    shoulder.y += seat.y + lift
    shoulder.z += seat.z
    wrist
      .set(k * (0.044 + 0.015 * opening), -0.026, 0.109 + 0.014 * opening)
      .multiplyScalar(scale)
      .applyQuaternion(grip.quaternion)
      .add(grip.position)
      .applyQuaternion(grip.parent.quaternion)
      .add(grip.parent.position)
    // Intersection des sphères épaule/coude et coude/poignet. Les deux os
    // ont des longueurs fixes, même en braquage maximal ou au recul.
    const d = T.MathUtils.clamp(
      axis.subVectors(wrist, shoulder).length(),
      (arm - forearm) * scale + 0.001,
      (arm + forearm) * scale - 0.001,
    )
    axis.normalize()
    bend.set(-k * (basket ? 0.37 : 0.15), -1, 0.01)
    bend.addScaledVector(axis, -axis.dot(bend)).normalize()
    const along = ((arm * arm - forearm * forearm) * scale * scale + d * d) / (2 * d)
    elbow
      .copy(shoulder)
      .addScaledVector(axis, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, arm * arm * scale * scale - along * along)))
    segment(upper, shoulder, elbow)
    segment(lower, elbow, wrist)
  }
}
function handle(f, control, k) {
  const { turn, round, nut, bevel } = f
  round(control, steel, 0, -0.17, 0, 0.015, 0.319, 0.015)
  turn(
    control,
    tire,
    0,
    0,
    0,
    [
      [0.018, -0.095],
      [0.039, -0.093],
      [0.042, -0.078],
      [0.028, -0.059],
      [0.031, 0.041],
      [0.043, 0.061],
      [0.041, 0.083],
      [0.028, 0.09],
      [0, 0.09],
    ],
    0,
    0,
    22,
  )
  for (const y of [-0.082, 0.072]) round(control, rim, 0, y, 0, 0.044, 0.007, 0.044)
  nut(control, steel, 0, 0.09, 0, 0.026, 0.011, 0.026)
  round(control, k > 0 ? red : black, 0, 0.098, 0, 0.019, 0.016, 0.019)
  bevel(control, rubber, 0, 0.066, 0.037, 0.039, 0.037, 0.023, -0.113)
  round(control, k > 0 ? black : red, 0, 0.068, 0.05, 0.011, 0.009, 0.011, quarter - 0.113)
  const boot = [[0.063, -0.268]]
  for (let i = 0; i < 5; i++) {
    boot.push([0.073 - i * 0.009, -0.26 + i * 0.017], [0.054 - i * 0.009, -0.25 + i * 0.017])
  }
  turn(control, rubber, 0, 0, 0, boot, 0, 0, 16)
}

const pivot = 0.252

// Carter fixe et console latérale du pilote. Le centre du soufflet se trouve
// sur le tourillon de chaque manette, même en butée.
function socket(f, parent, k, x, y, z) {
  const { round, bevel, nut, cable } = f
  const mount = y - pivot
  round(parent, rubber, x, mount, z, 0.078, 0.033, 0.078)
  round(parent, rim, x, mount - 0.023, z, 0.095, 0.021, 0.095)
  round(parent, colors.panel, x, mount - 0.051, z, 0.092, 0.04, 0.092)
  for (let i = 0; i < 6; i++) {
    const phi = (TAU * i) / 6
    nut(
      parent,
      steel,
      x + 0.085 * Math.cos(phi),
      mount - 0.012,
      z + 0.085 * Math.sin(phi),
      0.007,
      0.008,
      0.007,
    )
  }
  const centre = x + k * 0.126
  bevel(parent, colors.panel, centre, mount - 0.09, z, 0.34, 0.07, 0.179)
  bevel(parent, rim, centre, mount - 0.09, z + 0.092, 0.303, 0.028, 0.009)
  bevel(parent, colors.panel, x + k * 0.256, mount + 0.023, z, 0.087, 0.211, 0.143)
  for (const sign of [-1, 1]) {
    nut(parent, steel, centre + sign * 0.118, mount - 0.09, z + 0.105, 0.009, 0.017, 0.009, quarter)
    if (!f.low)
      cable(
        parent,
        black,
        [
          [x + k * 0.106, mount - 0.051, z + sign * 0.044],
          [x + k * 0.135, mount + 0.008, z + sign * 0.046],
          [x + k * 0.202, mount + 0.018, z + sign * 0.039],
          [x + k * 0.235, mount + 0.071, z + sign * 0.039],
        ],
        0.01,
      )
  }
}

// Les pièces rigides sont partagées entre les postes. Seules la pose de
// chaque bras et l'ouverture de la main du chargeur varient à chaque image.
export function glove(f, parent, k, x, y, z, seat) {
  const basket = parent.name === 'loader' || parent.name === 'gunner'
  const slide = (parent.name === 'driver' && k < 0) || basket ? group(parent) : null
  if (slide && !basket) {
    slide.name = slide.userData.contactPart = 'Console articulée'
    f.round(parent, colors.rim, x - 0.352, y - pivot - 0.09, z, 0.058, 0.107, 0.058)
    f.bevel(slide, colors.panel, x - 0.302, y - pivot - 0.09, z, 0.105, 0.049, 0.068)
  }
  const control = group(slide ?? parent, x, y, z)
  control.name = control.userData.contactPart = k < 0 ? 'Levier gauche' : 'Levier droit'
  handle(f, control, k)
  if (parent.name === 'driver') socket(f, slide ?? parent, k, x, y, z)
  if (basket) {
    slide.name = slide.userData.contactPart = 'Console sur glissière'
    f.bevel(slide, colors.panel, x, y - 0.209, z - 0.04, 0.177, 0.054, 0.286)
    f.round(slide, rim, x, y - 0.177, z, 0.076, 0.019, 0.076)
    f.round(slide, rubber, x, y - 0.166, z, 0.051, 0.014, 0.051)
    for (const sign of [-1, 1])
      f.nut(slide, steel, x + sign * 0.062, y - 0.18, z + 0.068, 0.008, 0.012, 0.008)
  }
  const grip = group(control)
  const template = models(f)
  const hand = (
    (parent.name === 'loader' && k > 0) || (parent.name === 'commander' && k < 0)
      ? template.grasp
      : parent.name === 'driver' && seat.dash
        ? template.articulated
        : template.hand
  ).clone()
  hand.scale.x = k
  hand.name = k > 0 ? 'Gant droit' : 'Gant gauche'
  grip.add(hand)
  const upper = template.upper.clone(),
    lower = template.lower.clone()
  upper.name = 'Bras'
  lower.name = 'Avant-bras'
  parent.add(upper, lower)
  const solve = sleeve(k, seat, upper, lower, basket)
  // Les manettes du chef montent avec leur support télescopique.
  const shaft = parent.name === 'commander' ? group(parent, x, y - 0.297, z) : null
  if (shaft) f.round(shaft, steel, 0, 0.5, 0, 0.019, 1, 0.019)
  function pose(grip, lift, target, torso, sequence, s) {
    if (basket) slide.position.set(k * 0.137 * (sequence?.fold ?? 0), 0, -0.164 * (sequence?.fold ?? 0))
    else if (slide) {
      const arc = consoleArc(sequence?.fold ?? 0)
      slide.rotation.y = arc.theta
      slide.position.set(x, 0, z).applyQuaternion(slide.quaternion).negate()
      slide.position.x += x + arc.x
      slide.position.z += z + arc.z
    }
    const travel = shaft ? lift * 0.72 : 0
    control.position.z = z + pivot * Math.sin(control.rotation.x)
    control.position.y = y + travel + pivot * (Math.cos(control.rotation.x) - 1)
    if (shaft) {
      shaft.visible = lift > 0
      shaft.scale.y = Math.max(0.001, travel)
    }
    let release = 0
    if (parent.name === 'driver' && s?.wheel && !sequence) {
      const { phase, at } = s.wheel
      if (phase === 'manual' || phase === 'accepted') {
        const elapsed = s.time - at - (k > 0 ? 0.064 : 0)
        release = smoothstep(elapsed, 0, 0.19) * (1 - smoothstep(elapsed, 0.205, 0.487))
      }
    }
    solve(grip, lift, target, torso, release)
  }
  return { control, grip, pose }
}
