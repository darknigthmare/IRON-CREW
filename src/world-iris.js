import * as THREE from 'three'
import { contactPatch } from './world-shadow.js'
import { walkingFeet } from './footwork.js'

// Le trajet finit pieds joints. Ajuster légèrement les foulées à la distance
// et réserver un demi-pas à chaque extrémité. Aucun état de pose à cumuler,
// même si un client arrive pendant un transfert ou si le replay recule.
function gait(distance, progress) {
  const count = Math.max(1, Math.round(distance / 0.62))
  const length = distance / count
  const phase = progress * (count + 1)
  const stride =
    phase < 1 ? (phase * phase) / 2 : phase > count ? count - (count + 1 - phase) ** 2 / 2 : phase - 0.5
  const feet = walkingFeet(phase * 0.62)
  for (let i = 0; i < 2; i++) {
    const f = feet[i]
    if (phase <= 1) f.offset = length * (stride - (i === 1 ? phase * phase * (3 - 2 * phase) : 0))
    else if (phase >= count) {
      const t = count + 1 - phase
      f.offset = length * (stride - count + (i === count % 2 ? 0 : t * t * (3 - 2 * t)))
    } else f.offset *= length / 0.62
    f.height *= Math.min(1, length / 0.62)
    f.roll *= Math.min(1, length / 0.62)
  }
  return { stride: length * stride, feet }
}

const thigh = 0.43,
  shin = 0.42,
  reach = thigh + shin - 0.005
export function irisCrew(scene, terrain) {
  const { height, route } = terrain
  const shadows = [
    contactPatch(scene, 0.87, 0.82, 0.59, terrain),
    contactPatch(scene, 0.87, 0.82, 0.59, terrain),
  ]
  const cloth = 0x555849,
    shoe = 0x2a2924,
    vest = 0xd77423
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 11, 9),
    new THREE.MeshLambertMaterial(),
    128,
  )
  const fabric = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.86, 2, 12), mesh.material, 72)
  for (const layer of [mesh, fabric]) {
    layer.castShadow = true
    layer.frustumCulled = false
    layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(layer)
  }
  const base = new THREE.Object3D()
  const anchor = new THREE.Object3D()
  const part = new THREE.Object3D()
  const final = new THREE.Matrix4()
  const color = new THREE.Color()
  let counter = 0,
    seams = 0
  function pivot(x, y, z, rx = 0, rz = 0) {
    anchor.position.set(x, y, z)
    anchor.rotation.set(rx, 0, rz)
    anchor.updateMatrix()
    anchor.matrix.premultiply(base.matrix)
  }
  function sphere(x, y, z, w, h, d, c, rx = 0, cloth = false) {
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.x = rx
    part.updateMatrix()
    final.multiplyMatrices(anchor.matrix, part.matrix)
    const layer = cloth ? fabric : mesh
    const index = cloth ? seams++ : counter++
    layer.setMatrixAt(index, final)
    layer.setColorAt(index, color.setHex(c))
  }
  function sleeve(x, y, z, w, h, d, c, rx = 0) {
    sphere(x, y, z, w, h, d, c, rx, true)
  }
  function drawPerson(x, z, yaw, idx, wave, feet, time) {
    // Ces silhouettes regardent vers +Z, à l'inverse des personnages du char.
    const step = (feet[1].offset - feet[0].offset) / 0.62
    shadows[idx](x, z)
    base.position.set(x, height(x, z), z)
    base.rotation.y = yaw
    base.updateMatrix()
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    let hipY = 0.94 - 0.012 * Math.abs(step)
    // Placer séparément les deux semelles sur la pente. Abaisser le bassin
    // si un appui est trop loin pour la longueur de jambe disponible.
    for (let i = 0; i < 2; i++) {
      const f = feet[i]
      const side = i ? 0.102 : -0.102
      const wx = x + side * cos - f.offset * sin
      const wz = z - side * sin - f.offset * cos
      const rise = height(wx + sin * 0.15, wz + cos * 0.15) - height(wx - sin * 0.15, wz - cos * 0.15)
      f.rx = -Math.atan2(rise, 0.3) - f.roll
      f.y = height(wx, wz) - base.position.y + f.height + 0.022 / Math.cos(f.rx)
      f.ankleY = f.y + 0.083 * Math.cos(f.rx) + 0.031 * Math.sin(f.rx)
      f.ankleZ = -f.offset + 0.083 * Math.sin(f.rx) - 0.031 * Math.cos(f.rx)
      hipY = Math.min(hipY, f.ankleY + Math.sqrt(Math.max(0, reach ** 2 - f.ankleZ ** 2)))
    }
    const bob = hipY - 0.94
    pivot(0, bob, 0)
    const suit = idx === 1 ? 0x32424a : cloth
    const skin = idx === 1 ? 0x93603d : 0xc28b60
    const shell = idx === 1 ? 0xf8a728 : 0xf0e3c3
    const strip = 0xdedbc3
    sphere(0, 0.944, 0, 0.187, 0.136, 0.137, suit)
    sleeve(0, 1.22, 0, 0.218, 0.221, 0.143, vest)
    sphere(0, 1.4, 0, 0.219, 0.091, 0.145, vest)
    sleeve(0, 1.126, 0, 0.218, 0.031, 0.146, strip)
    sleeve(0, 0.997, 0, 0.197, 0.038, 0.143, shoe)
    sleeve(0, 1.492, 0.013, 0.072, 0.089, 0.073, skin)
    sleeve(0, 1.462, 0.003, 0.109, 0.032, 0.093, suit)
    sphere(0, 1.61, 0.024, 0.104, 0.144, 0.123, skin)
    sphere(0, 1.599, 0.143, 0.018, 0.032, 0.034, skin)
    sphere(0, 1.549, 0.127, 0.038, 0.007, 0.011, 0x563930)
    sphere(0, 1.697, 0.002, 0.128, 0.104, 0.145, shell)
    sleeve(0, 1.689, 0.027, 0.136, 0.016, 0.164, shell)
    for (const dir of [-1, 1]) {
      // Revenir au buste après la jambe gauche avant de dessiner la
      // deuxième moitié des lunettes et les bandes du gilet.
      pivot(0, bob, 0)
      sphere(dir * 0.108, 1.61, 0.011, 0.029, 0.064, 0.043, shoe)
      sphere(dir * 0.105, 1.61, 0.011, 0.021, 0.081, 0.035, 0x656964)
      sphere(dir * 0.046, 1.636, 0.124, 0.06, 0.037, 0.036, 0x273337)
      sphere(dir * 0.044, 1.64, 0.148, 0.046, 0.023, 0.013, 0x475c63)
      sphere(dir * 0.123, 1.306, 0.107, 0.026, 0.153, 0.022, strip, -0.041)
      sphere(dir * 0.123, 1.306, -0.107, 0.026, 0.153, 0.022, strip, 0.041)
      sleeve(dir * 0.155, 1.032, 0.092, 0.057, 0.083, 0.05, shoe)
      const up = dir === 1 ? wave * (2.45 + 0.32 * Math.sin(5.8 * time)) : 0
      pivot(dir * 0.195, 1.399 + bob, 0, -dir * 0.44 * step, dir * (0.12 + up))
      sphere(0, 0, 0, 0.083, 0.078, 0.091, suit)
      sleeve(0, -0.139, 0, 0.083, 0.14, 0.088, suit)
      sleeve(0, -0.132, 0, 0.081, 0.021, 0.086, strip)
      sphere(0, -0.28, 0, 0.077, 0.081, 0.081, suit)
      sleeve(0, -0.411, 0.061, 0.071, 0.147, 0.072, suit, -0.43)
      sleeve(0, -0.531, 0.121, 0.064, 0.044, 0.065, shoe, -0.43)
      sphere(0, -0.602, 0.148, 0.048, 0.083, 0.057, shoe, -0.45)
      sphere(-dir * 0.042, -0.588, 0.168, 0.026, 0.048, 0.033, shoe, -0.45)
      // Intersection des deux segments dans le plan de marche, genou
      // vers l'avant du mécanicien. Ni le tibia ni la cuisse ne s'allongent.
      const f = feet[dir === 1 ? 1 : 0]
      const dy = f.ankleY - hipY,
        dz = f.ankleZ
      const d = Math.hypot(dy, dz)
      const along = (thigh ** 2 - shin ** 2 + d * d) / (2 * d)
      const bend = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2))
      const ky = hipY + (along * dy + bend * dz) / d
      const kz = (along * dz - bend * dy) / d
      pivot(dir * 0.102, hipY, 0, Math.atan2(-kz, hipY - ky))
      sleeve(0, -thigh / 2, 0, 0.104, thigh / 2 + 0.012, 0.116, suit)
      sleeve(dir * 0.069, -0.188, 0.013, 0.046, 0.091, 0.093, 0x434b41)
      pivot(dir * 0.102, ky, kz, Math.atan2(kz - f.ankleZ, ky - f.ankleY))
      sphere(0, 0, 0, 0.094, 0.102, 0.107, suit)
      sphere(0, 0, 0.094, 0.075, 0.09, 0.024, 0x3e403a)
      sleeve(0, -shin / 2, 0, 0.089, shin / 2, 0.099, suit)
      pivot(dir * 0.102, f.y, -f.offset, f.rx)
      sleeve(0, 0.109, -0.031, 0.094, 0.081, 0.1, shoe)
      sphere(0, 0.042, 0, 0.091, 0.071, 0.159, shoe)
      sleeve(0, 0, 0, 0.096, 0.022, 0.158, 0x1d1b19)
    }
  }
  const convoy = route[2],
    port = route[3]
  return (s) => {
    const leaving = s.goal.task === 'evac' && s.arrived && s.rescued
    const rescue = s.goal.task === 'rescue' || (s.operation === 'bastion' && s.goal.z === convoy.z)
    mesh.visible = fabric.visible =
      (rescue || leaving) && s.mode === 'mission' && Math.abs(s.z - s.goal.z) < 225
    if (!mesh.visible) {
      for (const shadow of shadows) shadow.hide()
      return
    }
    const moving = !!(s.rescued || leaving)
    counter = 0
    seams = 0
    for (let i = 0; i < 2; i++) {
      const tx = leaving ? port.x - 12.5 : convoy.x + (i ? 7.22 : -7.3)
      const tz = leaving ? port.z + 1 + i * 1.6 : convoy.z + (i ? 11.2 : 3.85)
      const distance = Math.hypot(tx - s.x, tz - s.z)
      const angle = Math.atan2(tx - s.x, tz - s.z)
      const end = Math.min(distance, 2.1 + 1.6 * Math.abs(Math.cos(angle + s.yaw)))
      const t = Math.min(1, Math.max(0, (s.atStop - 0.36 * i) / 3.48))
      const { stride, feet } = gait(distance - end, moving ? t : 0)
      const radius = leaving ? end + stride : distance - stride
      const x = s.x + Math.sin(angle) * radius
      const z = s.z + Math.cos(angle) * radius
      drawPerson(x, z, leaving ? angle : angle + Math.PI, i, moving ? 0 : 1, feet, s.time)
    }
    mesh.count = counter
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
    fabric.count = seams
    fabric.instanceMatrix.needsUpdate = true
    fabric.instanceColor.needsUpdate = true
  }
}
