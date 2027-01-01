import * as T from 'three'
import { gauge } from './ft-course.js'

// Même contour que scripts/vehicles/renault.py. Les patins de l'exposition
// sont fusionnés par matériau. Pendant l'essai chaque lien suit son propre
// segment entre deux axes mobiles au lieu de faire glisser la caisse.
function loop() {
  const path = []
  const point = (forward, y) => {
    const p = path.at(-1),
      z = -forward
    const length = p ? p.length + Math.hypot(y - p.y, z - p.z) : 0
    path.push({ y, z, length })
  }
  function arc(a, b, axis, h, r) {
    for (let i = 0; i <= 84; i++) {
      const u = a + ((b - a) * i) / 84
      point(axis + r * Math.sin(u), h + r * Math.cos(u))
    }
  }
  point(-1.448, 0.889)
  arc(-0.12, 2.5, 1.4, 0.725, 0.5)
  point(1.025, 0.033)
  point(-0.887, 0.033)
  arc(3.54, Math.PI * 2 - 0.12, -1.4, 0.47, 0.42)
  point(-1.448, 0.889)
  const total = path.at(-1).length
  function at(offset) {
    const d = ((offset % total) + total) % total
    let l = 0,
      r = path.length - 1
    while (r - l > 1) {
      const i = Math.floor((l + r) / 2)
      if (path[i].length < d) l = i
      else r = i
    }
    const a = path[l],
      b = path[r],
      f = (d - a.length) / (b.length - a.length)
    return { y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }
  }
  return { at, total }
}
const path = loop()

export function runningGear(vehicle) {
  const hull = vehicle.getObjectByName('EXTERIOR_HULL')
  const parts = ['Tuiles', 'Saillies des patins', 'Maillons intérieurs', 'Axes de patins']
  const originals = parts.map((name) => hull.getObjectByName(name.replaceAll(' ', '_')))
  if (originals.some((m) => !m?.material)) throw Error('Maillons du Renault FT introuvables')
  const box = new T.BoxGeometry()
  const pin = new T.CylinderGeometry(0.015, 0.015, 0.247, 10).rotateZ(Math.PI / 2)
  const track = originals.map((o, i) => {
    o.visible = false
    const m = new T.InstancedMesh(i === 3 ? pin : box, o.material, 64)
    m.frustumCulled = false
    m.castShadow = true
    hull.add(m)
    return m
  })
  const object = new T.Object3D()
  let previous
  function update(s) {
    if (previous?.left === s.left && previous?.right === s.right) return
    previous = { left: s.left, right: s.right }
    for (let i = 0; i < 64; i++) {
      const x = ((i < 32 ? -1 : 1) * gauge) / 2
      const d = (i < 32 ? s.left : s.right) + (i * path.total) / 32
      const a = path.at(d),
        b = path.at(d + path.total / 32)
      const length = Math.hypot(b.y - a.y, b.z - a.z)
      const dy = (b.y - a.y) / length,
        dz = (b.z - a.z) / length
      object.rotation.x = Math.atan2(dy, -dz)
      function shoe(index, along, h, w, height, len) {
        object.position.set(
          x,
          (a.y + b.y) * 0.5 + along * dy - h * dz,
          (a.z + b.z) * 0.5 + along * dz + h * dy,
        )
        object.scale.set(w, height, len)
        object.updateMatrix()
        track[index].setMatrixAt(i, object.matrix)
      }
      shoe(0, 0, 0, 0.34, 0.028, length - 0.006)
      shoe(1, -0.36 * length, 0.023, 0.334, 0.02, 0.025)
      shoe(2, 0, -0.025, 0.102, 0.027, length * 0.87)
      shoe(3, -0.5 * length, 0, 1, 1, 1)
    }
    for (const mesh of track) mesh.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    for (const mesh of track) mesh.dispose()
    box.dispose()
    pin.dispose()
  }
  return { update, dispose }
}
