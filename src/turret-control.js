import { Matrix4, Vector3, MathUtils } from 'three'

// Keep the calibrated turret rigid. A local Y rotation alone would shear
// the barrel when the exported parent has different X and Z scales.
export function turretControl(pivot) {
  if (!pivot) return null
  const origin = pivot.getWorldPosition(new Vector3())
  const rest = pivot.matrixWorld.clone()
  const parentInverse = pivot.parent.matrixWorld.clone().invert()
  const offset = new Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z)
  pivot.matrixAutoUpdate = false
  return (angle) => {
    pivot.matrix
      .makeTranslation(origin.x, origin.y, origin.z)
      .multiply(new Matrix4().makeRotationY(-MathUtils.degToRad(angle)))
      .multiply(offset)
      .multiply(rest)
      .premultiply(parentInverse)
    pivot.updateMatrixWorld(true)
  }
}
