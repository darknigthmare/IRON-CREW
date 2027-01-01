import * as THREE from 'three'
import { height, route } from './terrain.js'
import { contactPatch } from './world-shadow.js'

// Two mechanics of Iris, signalled by their work vests. The same simulation
// clock drives their walk on every client, including a late join.
export function irisCrew(scene) {
  const shadows = [contactPatch(scene, 0.87, 0.82, 0.59), contactPatch(scene, 0.87, 0.82, 0.59)]
  const cloth = 0x555849,
    shoe = 0x2a2924,
    vest = 0xd77423
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 7), new THREE.MeshLambertMaterial(), 72)
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(mesh)
  const base = new THREE.Object3D()
  const anchor = new THREE.Object3D()
  const part = new THREE.Object3D()
  const final = new THREE.Matrix4()
  const color = new THREE.Color()
  let counter = 0
  function pivot(x, y, z, rx = 0, rz = 0) {
    anchor.position.set(x, y, z)
    anchor.rotation.set(rx, 0, rz)
    anchor.updateMatrix()
    anchor.matrix.premultiply(base.matrix)
  }
  function sphere(x, y, z, w, h, d, c, rx = 0) {
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.x = rx
    part.updateMatrix()
    final.multiplyMatrices(anchor.matrix, part.matrix)
    mesh.setMatrixAt(counter, final)
    mesh.setColorAt(counter++, color.setHex(c))
  }
  function drawPerson(x, z, yaw, idx, wave, walking, time) {
    const step = Math.sin(time * 9.5 + idx) * walking
    const bob = 0.044 * Math.abs(step) + Math.sin(time * 2.7) * 0.006
    shadows[idx](x, z)
    base.position.set(x, height(x, z) + bob, z)
    base.rotation.y = yaw
    base.updateMatrix()
    pivot(0, 0, 0)
    const suit = idx === 1 ? 0x32424a : cloth
    const skin = idx === 1 ? 0x93603d : 0xc28b60
    sphere(0, 1.14, 0, 0.225, 0.379, 0.152, suit)
    sphere(0, 1.26, 0, 0.236, 0.297, 0.176, vest)
    sphere(0, 1.2, 0, 0.242, 0.062, 0.183, 0xe2dbb9)
    sphere(0, 0.965, 0, 0.218, 0.074, 0.154, shoe)
    sphere(0, 1.54, 0.015, 0.083, 0.167, 0.085, skin)
    sphere(0, 1.64, 0.015, 0.132, 0.179, 0.137, skin)
    sphere(0, 1.676, 0.045, 0.147, 0.053, 0.138, 0x263335)
    sphere(0, 1.747, 0.0, 0.144, 0.123, 0.155, idx === 1 ? 0xf8a728 : 0xf0e3c3)
    sphere(0, 1.727, 0.05, 0.162, 0.026, 0.186, idx === 1 ? 0xf8a728 : 0xf0e3c3)
    for (const dir of [-1, 1]) {
      const up = dir === 1 ? wave * (2.45 + 0.32 * Math.sin(5.8 * time)) : 0
      pivot(dir * 0.198, 1.409, 0, dir * 0.44 * step, dir * (0.12 + up))
      sphere(0, -0.139, 0, 0.086, 0.211, 0.086, suit)
      sphere(0, -0.431, 0.067, 0.068, 0.181, 0.067, suit, -0.43)
      sphere(0, -0.601, 0.141, 0.064, 0.095, 0.064, shoe, -0.45)
      pivot(dir * 0.119, 0.94, 0, -dir * 0.46 * step)
      sphere(0, -0.244, 0.03, 0.107, 0.301, 0.132, suit)
      sphere(0, -0.628, -0.009, 0.089, 0.264, 0.098, suit, 0.124)
      sphere(0, -0.842, 0.014, 0.101, 0.098, 0.165, shoe)
    }
  }
  const convoy = route[2],
    port = route[3]
  return (s) => {
    const leaving = s.stage === 3 && s.arrived
    mesh.visible = (s.stage === 2 || leaving) && s.mode === 'mission'
    if (!mesh.visible) {
      for (const shadow of shadows) shadow.hide()
      return
    }
    const moving = !!(s.rescued || leaving)
    counter = 0
    for (let i = 0; i < 2; i++) {
      const tx = leaving ? port.x - 12.5 : convoy.x + (i ? 7.22 : -7.3)
      const tz = leaving ? port.z + 1 + i * 1.6 : convoy.z + (i ? 11.2 : 3.85)
      const distance = Math.hypot(tx - s.x, tz - s.z)
      const angle = Math.atan2(tx - s.x, tz - s.z)
      const end = Math.min(distance, 2.1 + 1.6 * Math.abs(Math.cos(angle + s.yaw)))
      const t = Math.min(1, Math.max(0, (s.atStop - 0.36 * i) / 3.48))
      const q = moving ? (leaving ? t : 1 - t) : 1
      const x = s.x + Math.sin(angle) * (end + (distance - end) * q)
      const z = s.z + Math.cos(angle) * (end + (distance - end) * q)
      drawPerson(x, z, leaving ? angle : angle + Math.PI, i, moving ? 0 : 1, moving && t < 1 ? 1 : 0, s.time)
    }
    mesh.count = counter
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
  }
}
