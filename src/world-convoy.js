import * as THREE from 'three'
import { truckPose } from './convoy.js'
import { props } from './world-props.js'
import { transport } from './world-logistics.js'
import { contactPatch } from './world-shadow.js'
import { sign } from './world-art.js'

// Même camion que le transport stationné à l’académie. On fabrique les lots
// en coordonnées locales une seule fois à sa première entrée dans la scène.
function build(scene, terrain, textures) {
  const root = new THREE.Group()
  root.name = 'Aurore • camion de liaison'
  scene.add(root)
  const kit = props(root, textures.low, textures)
  const wheels = new Map()
  function axle(row) {
    if (!wheels.has(row)) {
      const axle = new THREE.Group()
      axle.position.set(0, 0.553, row)
      root.add(axle)
      const batch = props(axle, textures.low, textures)
      const local =
        (key) =>
        (x, y, z, ...args) =>
          batch[key](x, y - 0.553, z - row, ...args)
      wheels.set(row, { axle, batch, drum: local('drum'), detail: local('detail') })
    }
    return wheels.get(row)
  }
  transport(root, kit, 0, 0, { height: () => 0 }, { axle })
  kit.box(0, 2.95, 2.12, 1.55, 0.36, 0.17, 0x29302a)
  kit.plaque(0, 2.95, 2.22, 1.47, 0.324, sign('AURORE', { font: 102, bg: '#26372a', fg: '#ffeabe' }))
  for (const dir of [-1, 1]) {
    kit.drum(dir * 1.03, 2.87, 2.16, 0.25, 0.16, 0.25, 0x342f22)
    kit.light(dir * 1.03, 3, 2.16, 0.173, 0.16, 0.173, 0xffad25)
  }
  kit.bake()
  for (const w of wheels.values()) w.batch.bake()
  // Les lots fixes du paysage gèlent normalement leurs matrices mondiales.
  root.traverse((obj) => {
    obj.visible = true
    obj.matrixWorldAutoUpdate = true
  })
  const pulse = new THREE.MeshBasicMaterial({ color: 0xffae33, transparent: true, depthWrite: false })
  const bulb = new THREE.SphereGeometry(0.16, 10, 6)
  for (const dir of [-1, 1]) {
    const lamp = new THREE.Mesh(bulb, pulse)
    lamp.position.set(dir * 1.03, 3, 2.16)
    root.add(lamp)
  }
  const shade = contactPatch(scene, 4.4, 8.6, 0.8, terrain)
  const { height } = terrain
  return (s, pose) => {
    root.visible = !!pose
    if (!pose) return shade.hide()
    const { x, z, yaw } = pose
    const c = Math.cos(yaw),
      sin = Math.sin(yaw)
    const ground = (u, v) => height(x - c * u + sin * v, z - sin * u - c * v)
    const front = ground(0, 2.37),
      rear = ground(0, -2.31)
    const pitch = -Math.atan2(front - rear, 4.68)
    const roll = Math.atan2(ground(1, 0) - ground(-1, 0), 2)
    root.position.set(x, (front + rear) / 2, z)
    root.rotation.set(pitch, Math.PI - yaw, roll, 'YXZ')
    for (const { axle } of wheels.values()) axle.rotation.x = s.truckDistance / 0.58
    pulse.opacity = 0.16 + 0.84 * Math.pow(Math.max(0, Math.cos(s.time * 8)), 4)
    shade(x, z, yaw)
  }
}

export function convoyVehicle(scene, terrain, textures) {
  let draw
  return (s, camera) => {
    const pose = truckPose(s, terrain)
    const visible =
      pose && Math.hypot(pose.x - camera.position.x, pose.z - camera.position.z) < (textures.low ? 260 : 495)
    if (visible) draw ??= build(scene, terrain, textures)
    draw?.(s, visible ? pose : null)
  }
}
