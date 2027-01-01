import * as T from 'three'
import { colors, group, quarter } from './forge.js'
import { terrainFor } from './terrain.js'
import {
  Suspension,
  halfGauge,
  shoeCount,
  armHeight,
  armLength,
  pivotZ,
  wheelRadius,
  endHeight,
  endRadius,
  endZ,
} from './suspension.js'

const { armor, olive, light, dark, black, rim, rubber, steel, tire } = colors
const PI = Math.PI

// Une seule matrice par patin et galet, partagée par les couches de matériaux.
function repeated(parent, f, count, label, build) {
  const part = group(parent)
  part.name = label
  part.userData.armor = true
  build(part)
  const meshes = f.build(part, count)
  // Les matrices changent après la première visibilité. La sphère doit
  // englober aussi les positions de butée des deux trains de roulement.
  for (const mesh of meshes) mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.5, 0), 3.9)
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
  const r = idler ? 0.279 : wheelRadius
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

export function runningGear(parent, f) {
  const { box, round } = f
  const belt = new Suspension()
  const strips = repeated(parent, f, shoeCount * 2, 'Chenilles', (part) => shoe(part, f, belt.pitch))
  const road = repeated(parent, f, 12, 'Galets', (part) => bogie(part, f, false))
  const ends = repeated(parent, f, 4, 'Barbotins', (part) => bogie(part, f, true))
  const arms = repeated(parent, f, 12, 'Bras de suspension', (part) => {
    box(part, rim, 0, 0, armLength / 2, 0.13, 0.09, armLength)
    for (const z of [0, armLength]) round(part, rim, 0, 0, z, 0.078, 0.18, 0.078, 0, 0, quarter)
  })
  for (const side of [-1, 1]) {
    const x = side * halfGauge
    box(parent, black, x, 0.662, 0, 0.305, 0.492, 5.436)
    for (let i = 0; i < 6; i++) {
      round(parent, rubber, x, 0.836, belt.wheelZ[i], 0.131, 0.438, 0.131, 0, 0, quarter)
    }
  }

  const rotation = new T.Matrix4()
  const previous = {}
  const pose = ['mapId', 'x', 'y', 'z', 'yaw', 'roll', 'pitch', 'trackLeft', 'trackRight']
  return (s, visible) => {
    strips.show(visible)
    road.show(visible)
    ends.show(visible)
    arms.show(visible)
    // Aucun calcul du train roulant depuis la cabine. Une photo figée ne
    // renouvelle pas les buffers, même si la vitesse mémorisée est non nulle.
    if (!visible || pose.every((k) => previous[k] === s[k])) return
    for (const k of pose) previous[k] = s[k]
    const { height } = terrainFor(s.mapId)
    rotation.makeRotationFromQuaternion(parent.quaternion)
    for (let j = 0; j < 2; j++) {
      const side = j * 2 - 1
      const x = halfGauge * side
      const travel = (j ? s.trackRight : s.trackLeft) ?? s.distance
      belt.sample(s, rotation.elements, height, x)
      belt.shoes(travel, x, j * shoeCount, strips)
      const wheelAngle = -travel / wheelRadius
      for (let i = 0; i < 6; i++) {
        const y = belt.wheelY[i],
          z = belt.wheelZ[i]
        road.at(j * 6 + i, x, y, z, wheelAngle, j === 0)
        arms.at(j * 6 + i, side * 1.215, armHeight, pivotZ(i), Math.atan2(armHeight - y, z - pivotZ(i)))
      }
      for (let i = 0; i < 2; i++)
        ends.at(j * 2 + i, x, endHeight, (i * 2 - 1) * endZ, -travel / endRadius, j === 0)
    }
    strips.upload()
    road.upload()
    ends.upload()
    arms.upload()
  }
}
