import * as T from 'three'
import { runningGear } from './ft-running-gear.js'

// Le générateur Blender fusionne les blocs biseautés dans l'ordre de la boucle.
// Reprendre leurs centres dans le GLB, y compris les corrections d'échelle du parent.
// Cette convention des exports est contrôlée pour les 30 fichiers par les tests.
const verticesPerBlock = 216
function trace(mesh) {
  const attr = mesh.geometry.attributes.position
  const count = attr.count / verticesPerBlock / 2
  if (!Number.isInteger(count) || count < 10) throw Error('Découpage des patins inconnu')
  const box = new T.Box3()
  const point = new T.Vector3()
  const nodes = [],
    size = new T.Vector3()
  let length = 0
  for (let i = 0; i <= count; i++) {
    box.makeEmpty()
    for (let j = 0; j < verticesPerBlock; j++)
      box.expandByPoint(point.fromBufferAttribute(attr, (i % count) * verticesPerBlock + j))
    if (!i) box.getSize(size)
    const p = box.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld)
    if (i) length += p.distanceTo(nodes[i - 1].p)
    nodes.push({ p, length })
  }
  const scale = mesh.getWorldScale(new T.Vector3())
  const gauge = Math.abs(nodes[0].p.x) * 2
  const width = size.x * scale.x
  const pitch = length / count
  // Les chenilles hautes et le Tiger I ont été tracés depuis le brin inférieur.
  const sign = mesh.name === 'Patins' ? 1 : -1
  const sample = (u, output) => {
    u = ((u % length) + length) % length
    let i = 0,
      j = count
    while (j - i > 1) {
      const k = (i + j) >> 1
      if (nodes[k].length <= u) i = k
      else j = k
    }
    const a = nodes[i],
      b = nodes[j]
    return output.lerpVectors(a.p, b.p, (u - a.length) / (b.length - a.length))
  }
  return { gauge, width, count, pitch, sign, sample }
}

export function historicalTracks(model) {
  const hull = model.getObjectByName('EXTERIOR_HULL')
  if (hull.getObjectByName('Tuiles')) return { ...runningGear(model), gauge: 1.4 }
  const base = hull.children.find((m) => m.isMesh && /^Patins(_|$)/.test(m.name))
  if (!base) throw Error('Train de roulement introuvable')
  model.updateMatrixWorld(true)
  const { gauge, width, count, pitch, sign, sample } = trace(base)
  const inverse = hull.matrixWorld.clone().invert()
  const tiger = base.name === 'Patins_de_combat'
  const rib = hull.getObjectByName(tiger ? 'Crampons' : 'Nervures_des_patins')
  const pins = hull.getObjectByName('Axes_des_maillons')
  const box = new T.BoxGeometry()
  const pin = new T.CylinderGeometry(0.017, 0.017, 1, 8).rotateZ(Math.PI / 2)
  const instances = [base, rib, pins].filter(Boolean).map((part) => {
    part.visible = false
    const mesh = new T.InstancedMesh(part === pins ? pin : box, part.material, count * 2)
    mesh.castShadow = true
    mesh.frustumCulled = false
    hull.add(mesh)
    return mesh
  })
  const a = new T.Vector3(),
    b = new T.Vector3()
  const block = new T.Object3D()
  let previousL, previousR
  function update(s) {
    if (s.left === previousL && s.right === previousR) return
    previousL = s.left
    previousR = s.right
    for (let i = 0; i < count * 2; i++) {
      const d = (i % count) * pitch + sign * (i < count ? s.left : s.right)
      sample(d - pitch / 2, a)
      sample(d + pitch / 2, b)
      const length = a.distanceTo(b)
      const dy = (b.y - a.y) / length
      const dz = (b.z - a.z) / length
      block.rotation.x = Math.atan2(dy, -dz)
      const place = (part, along, h, w, height, len) => {
        block.position.set(
          ((i < count ? -1 : 1) * gauge) / 2,
          (a.y + b.y) / 2 + along * dy - h * dz,
          (a.z + b.z) / 2 + along * dz + h * dy,
        )
        block.scale.set(w, height, len)
        block.updateMatrix()
        instances[part].setMatrixAt(i, block.matrix.premultiply(inverse))
      }
      place(0, 0, 0, width, tiger ? 0.034 : 0.058, length * 0.9)
      if (rib) place(1, 0, tiger ? -0.025 : 0.035, width * 0.85, 0.02, 0.032)
      if (pins) place(2, length * 0.45, 0, width * 0.96, 1, 1)
    }
    for (const mesh of instances) mesh.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    for (const mesh of instances) mesh.dispose()
    box.dispose()
    pin.dispose()
  }
  return { gauge, update, dispose }
}
