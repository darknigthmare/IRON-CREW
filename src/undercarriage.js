import * as T from 'three'
import { colors, group, quarter } from './forge.js'

const { armor, olive, light, dark, black, rim, rubber, steel, tire } = colors
const PI = Math.PI
const halfGauge = 1.445

// Une seule matrice par patin et galet, partagée par les couches de matériaux.
function repeated(parent, f, count, label, build) {
  const part = group(parent)
  part.name = label
  part.userData.armor = true
  build(part)
  const meshes = f.build(part, count)
  const tmp = new T.Object3D()
  return {
    show(visible) {
      part.visible = visible
    },
    at(i, x, y, z, a, flipped = false) {
      tmp.position.set(x, y, z)
      tmp.rotation.set(a, flipped ? PI : 0, 0)
      tmp.updateMatrix()
      for (const mesh of meshes) mesh.setMatrixAt(i, tmp.matrix)
    },
    upload() {
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
    },
  }
}

function bogie(part, f, idler) {
  const { turn, nut, round, box } = f
  const r = idler ? 0.279 : 0.345
  const face = 0.26
  // Bandage, jante emboutie et moyeu concentrique. Axe local +X vers l'extérieur.
  if (!idler) {
    turn(
      part,
      tire,
      0,
      0,
      0,
      [
        [0.27, -0.233],
        [r, -0.198],
        [r, 0.217],
        [0.336, 0.248],
        [0.298, 0.247],
        [0.296, 0.223],
        [0.275, 0.22],
      ],
      0,
      -quarter,
      36,
    )
  } else {
    for (let i = 0; i < 13; i++) {
      const a = (i * 2 * PI) / 13
      box(part, rim, face - 0.041, Math.sin(a) * r, Math.cos(a) * r, 0.094, 0.064, 0.052, -a)
    }
  }
  round(part, black, 0, 0, 0, r * 0.88, 0.43, r * 0.88, 0, 0, quarter)
  turn(
    part,
    olive,
    face,
    0,
    0,
    [
      [r * 0.88, -0.078],
      [r * 0.88, 0],
      [r * 0.84, 0.014],
      [r * 0.81, 0.009],
      [r * 0.72, -0.011],
      [r * 0.67, -0.024],
      [0, -0.024],
    ],
    0,
    -quarter,
    36,
  )
  // Les flasques ont leur propre rotation, visible par les écrous et les reliefs.
  round(part, dark, face - 0.018, 0, 0, 0.218, 0.024, 0.218, 0, 0, quarter)
  round(part, armor, face, 0, 0, 0.136, 0.068, 0.136, 0, 0, quarter)
  round(part, rim, face + 0.034, 0, 0, 0.096, 0.024, 0.096, 0, 0, quarter)
  nut(part, light, face + 0.048, 0, 0, 0.061, 0.016, 0.061, 0, 0, quarter)
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4
    const y = Math.sin(a),
      z = Math.cos(a)
    nut(part, steel, 0.307, y * 0.111, z * 0.111, 0.014, 0.028, 0.014, 0, 0, quarter)
    if (!f.low) {
      round(part, black, 0.256, y * 0.18, z * 0.18, 0.032, 0.009, 0.032, 0, 0, quarter)
      round(part, rubber, 0.261, y * 0.18, z * 0.18, 0.023, 0.004, 0.023, 0, 0, quarter)
    }
  }
}

function shoe(part, f, step) {
  const { box, hose } = f
  box(part, 0x625746, 0, 0.008, 0, 0.568, 0.049, step - 0.009)
  for (const side of [-1, 1]) {
    box(part, rubber, side * 0.11, -0.019, 0, 0.195, 0.038, step * 0.69, 0, side * 0.085)
    box(part, rim, side * 0.26, -0.006, 0.03, 0.088, 0.065, step * 0.71)
    if (!f.low) {
      hose(part, steel, side * 0.286, -0.001, 0.057, 0.025, 0.078, 0.025, 0, 0, quarter)
      box(part, steel, side * 0.112, -0.028, -0.066, 0.207, 0.011, 0.018)
    }
  }
}

// Profil de la boucle, dans le plan longitudinal. Le pas est mesuré le long
// de la courbe, afin que le patin ne saute pas entre brin libre et barbotin.
export function runningGear(parent, f) {
  const { box, round } = f
  const points = [
    [-2.12, 0.039],
    [0, 0.039],
    [2.12, 0.039],
    [2.36, 0.121],
    [2.93, 0.465],
    [3.06, 0.595],
    [3.085, 0.775],
    [3.014, 0.92],
    [2.78, 1.022],
    [1.73, 1.02],
    [0, 1.01],
    [-1.73, 1.02],
    [-2.78, 1.022],
    [-3.014, 0.92],
    [-3.085, 0.775],
    [-3.06, 0.595],
    [-2.93, 0.465],
    [-2.36, 0.121],
  ].map(([z, y]) => new T.Vector3(0, y, z))
  const path = new T.CatmullRomCurve3(points, true, 'catmullrom', 0.25)
  const length = path.getLength()
  const count = 84
  const strips = repeated(parent, f, count * 2, 'Chenilles', (part) => shoe(part, f, length / count))
  const road = repeated(parent, f, 12, 'Galets', (part) => bogie(part, f, false))
  const ends = repeated(parent, f, 4, 'Barbotins', (part) => bogie(part, f, true))
  const offset = [0, 0]
  const angle = [0, 0]
  const pos = new T.Vector3(),
    tangent = new T.Vector3()
  let initialized = false
  for (const side of [-1, 1]) {
    const x = side * halfGauge
    box(parent, black, x, 0.662, 0, 0.305, 0.492, 5.436)
    for (let i = 0; i < 6; i++) {
      const z = i * 0.826 - 2.065
      box(parent, rim, x, 0.488, z - 0.148, 0.32, 0.133, 0.45, 0.474)
      round(parent, rubber, x, 0.836, z, 0.131, 0.438, 0.131, 0, 0, quarter)
    }
  }
  return (dt, speed, turn, visible) => {
    strips.show(visible)
    road.show(visible)
    ends.show(visible)
    if (!visible) return
    if (initialized && !speed && !turn) return
    initialized = true
    for (let j = 0; j < 2; j++) {
      const side = j * 2 - 1
      const x = halfGauge * side
      const delta = speed * dt - x * turn
      offset[j] = (offset[j] + delta / length) % 1
      angle[j] = (angle[j] - delta / 0.345) % (2 * PI)
      for (let i = 0; i < count; i++) {
        const t = (1 + i / count + offset[j]) % 1
        path.getPointAt(t, pos)
        path.getTangentAt(t, tangent)
        strips.at(j * count + i, x, pos.y, pos.z, -Math.atan2(tangent.y, tangent.z))
      }
      for (let i = 0; i < 6; i++) road.at(j * 6 + i, x, 0.414, i * 0.826 - 2.065, angle[j], j === 0)
      for (let i = 0; i < 2; i++) ends.at(j * 2 + i, x, 0.715, (i * 2 - 1) * 2.781, angle[j], j === 0)
    }
    strips.upload()
    road.upload()
    ends.upload()
  }
}
