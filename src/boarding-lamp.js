import * as T from 'three'
import { colors, group, quarter } from './forge.js'

// Baladeuse coudée de 17 cm. L'émetteur et la pince suivent la poignée,
// d'abord dans le gant droit puis au passant du gilet.
export function boardingLamp(f, person, scale) {
  const grip = group(person)
  grip.name = 'Baladeuse'
  grip.visible = false
  grip.scale.setScalar(1 / scale)
  f.round(grip, colors.rubber, 0, 0, 0, 0.023, 0.143, 0.023)
  for (const sign of [-1, 1]) {
    f.round(grip, colors.steel, 0, sign * 0.061, 0, 0.025, 0.011, 0.025)
    f.round(grip, colors.rubber, 0, sign * 0.071, 0, 0.025, 0.009, 0.025)
  }
  f.bevel(grip, colors.rim, 0, 0.022, 0.026, 0.015, 0.083, 0.004)
  f.round(grip, colors.rim, 0, 0.06, -0.023, 0.033, 0.067, 0.033, quarter)
  f.round(grip, colors.yellow, 0, 0.06, -0.057, 0.031, 0.012, 0.031, quarter)
  const glass = new T.Mesh(
    new T.CircleGeometry(0.026, 20),
    new T.MeshBasicMaterial({ color: 0xffe6bc, toneMapped: false }),
  )
  glass.rotation.y = Math.PI
  glass.position.set(0, 0.06, -0.064)
  grip.add(glass)
  const rest = new T.Vector3()
  const docked = new T.Quaternion()
  function update(time, torso, swing) {
    grip.visible = time != null
    if (!grip.visible) return 0
    const clip = T.MathUtils.smoothstep(time, 1.55, 2.26)
    rest.set(0.118, -0.364, -0.092).applyQuaternion(torso.quaternion).add(torso.position)
    grip.position.set(0.235, -0.484 + 0.023 * swing, -0.291).lerp(rest, clip)
    grip.rotation.set(-0.49 + 0.08 * swing, -0.1, 0.04 * swing)
    docked.setFromEuler(new T.Euler(-0.26, 0, 0)).premultiply(torso.quaternion)
    grip.quaternion.slerp(docked, clip)
    return 1 - T.MathUtils.smoothstep(time, 2.26, 2.68)
  }
  return { grip, glass, update }
}
