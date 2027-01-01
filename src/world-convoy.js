import * as THREE from 'three'
import { truckPose, truckTravel } from './convoy.js'
import { props } from './world-props.js'
import { transport } from './world-logistics.js'
import { contactPatch } from './world-shadow.js'
import { sign } from './world-art.js'

// Trappe de visite de la cabine avancée. La pression retombe après
// resserrage et la buée cesse dès le redémarrage, même en relecture.
function overheated(root) {
  const hatch = new THREE.Group()
  hatch.name = 'Capot de visite'
  hatch.position.set(0, 1.868, 3.251)
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.61, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x5c6546, roughness: 0.72 }),
  )
  lid.position.y = -0.305
  hatch.add(lid)
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.075, 0.032),
    new THREE.MeshBasicMaterial({ color: 0xffae24 }),
  )
  strip.position.set(0, -0.5, 0.05)
  hatch.add(strip)
  root.add(hatch)
  const plume = new THREE.Group()
  const steam = new THREE.SphereGeometry(1, 8, 6)
  for (let i = 0; i < 8; i++) {
    const puff = new THREE.Mesh(
      steam,
      new THREE.MeshBasicMaterial({ color: 0xd9d8ce, transparent: true, depthWrite: false }),
    )
    plume.add(puff)
  }
  root.add(plume)
  return (s) => {
    hatch.visible = plume.visible = !!s.truckFault
    if (!s.truckFault) return
    const lift = s.inspection === null ? 0.31 : Math.min(1, 0.31 + 1.6 * (s.time - s.inspection))
    const pressure = s.repairStart === null ? 1 : Math.max(0, 1 - (s.time - s.repairStart) / 3)
    hatch.rotation.x = -1.52 * lift * pressure
    for (const [i, puff] of plume.children.entries()) {
      const t = (s.time * 0.49 + i / 8) % 1
      puff.position.set(-0.49 - 0.7 * t * t + Math.sin(7 * t + i) * 0.07, 1.52 + 2.94 * t, 3.36 + 0.65 * t)
      puff.scale.setScalar(0.055 + 0.62 * t)
      puff.material.opacity = 0.36 * pressure * (1 - t)
    }
  }
}

// Repère du plateau partagé avec les passagers, y compris en dévers.
export function placeTruck(root, { x, z, yaw }, height) {
  const c = Math.cos(yaw),
    sin = Math.sin(yaw)
  const ground = (u, v) => height(x - c * u + sin * v, z - sin * u - c * v)
  const front = ground(0, 2.37),
    rear = ground(0, -2.31)
  const pitch = -Math.atan2(front - rear, 4.68)
  const roll = Math.atan2(ground(1, 0) - ground(-1, 0), 2)
  root.position.set(x, (front + rear) / 2, z)
  root.rotation.set(pitch, Math.PI - yaw, roll, 'YXZ')
}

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
  // Collier de durite et traverse de prise sous le capot de visite.
  kit.drum(0.165, 1.36, 3.257, 0.16, 0.085, 0.16, 0x353934, Math.PI / 2)
  kit.drum(0.165, 1.36, 3.296, 0.077, 0.028, 0.077, 0xe3b453, Math.PI / 2)
  kit.box(-0.22, 1.48, 3.279, 0.28, 0.044, 0.062, 0xa0a38e)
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
  let hood
  const shade = contactPatch(scene, 4.4, 8.6, 0.8, terrain)
  const { height } = terrain
  return (s, pose) => {
    root.visible = !!pose
    if (!pose) return shade.hide()
    if (s.truckFault) hood ??= overheated(root)
    hood?.(s)
    const { x, z, yaw } = pose
    placeTruck(root, pose, height)
    for (const { axle } of wheels.values()) axle.rotation.x = truckTravel(s) / 0.58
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
