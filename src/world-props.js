import * as THREE from 'three'
import { height, buildings } from './terrain.js'
import { rng } from './world-art.js'
import { siding } from './world-materials.js'

// Projected, metre-scale surface maps. Each material family shares geometry
// per cell, with detail groups only visible inside their draw distance.
export function props(scene, low, textures) {
  const tiles = []
  const opaque = siding(textures, 'steel')
  const cement = siding(textures, 'concrete')
  const terra = siding(textures, 'tiles')
  const glass = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.52 })
  const wedge = new THREE.BoxGeometry().toNonIndexed()
  const vertices = wedge.attributes.position
  for (let i = 0; i < vertices.count; i++) if (vertices.getY(i) > 0) vertices.setZ(i, 0)
  wedge.computeVertexNormals()
  const arch = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, false, -Math.PI / 2, Math.PI)
  const glow = new THREE.MeshBasicMaterial()
  const cube = new THREE.BoxGeometry()
  const pipe = new THREE.CylinderGeometry(0.5, 0.5, 1, 16)
  const temp = new THREE.Object3D()
  const batch = new Map()
  function shape(geo, material, x, y, z, w, h, d, color, rx = 0, ry = 0, rz = 0) {
    temp.position.set(x, y, z)
    temp.scale.set(w, h, d)
    temp.rotation.set(rx, ry, rz, 'YXZ')
    temp.updateMatrix()
    const id =
      Math.floor((x + 60) / 120) + '-' + Math.floor((z + 60) / 120) + '-' + geo.id + '-' + material.id
    if (!batch.has(id)) batch.set(id, { geo, material, instances: [] })
    batch.get(id).instances.push([temp.matrix.clone(), new THREE.Color(color)])
  }
  function wall(...args) {
    shape(cube, cement, ...args)
  }
  function gable(...args) {
    shape(wedge, cement, ...args)
  }
  function roof(...args) {
    shape(cube, terra, ...args)
  }
  function pane(...args) {
    shape(cube, glass, ...args)
  }
  function cover(x, y, z, w, h, d, ...args) {
    shape(arch, opaque, x, y, z, w, d, h, ...args)
  }
  function box(...args) {
    shape(cube, opaque, ...args)
  }
  function drum(...args) {
    shape(pipe, opaque, ...args)
  }
  function light(...args) {
    shape(cube, glow, ...args)
  }
  function bake(workshop = false) {
    for (const { geo, material, instances } of batch.values()) {
      const mesh = new THREE.InstancedMesh(geo, material, instances.length)
      for (let i = 0; i < instances.length; i++) {
        mesh.setMatrixAt(i, instances[i][0])
        mesh.setColorAt(i, instances[i][1])
      }
      mesh.userData.workshop = workshop
      mesh.castShadow = mesh.receiveShadow = material !== glow
      if (material === trim) mesh.userData.limit = low ? 75 : 165
      mesh.renderOrder = 10
      mesh.computeBoundingSphere()
      scene.add(mesh)
      tiles.push(mesh)
    }
    batch.clear()
  }
  function plaque(x, y, z, w, h, map, ry = 0, rx = 0, emissive = 0x171717) {
    const material = new THREE.MeshLambertMaterial({ map, emissive, emissiveMap: map })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, 0, 'YXZ')
    mesh.receiveShadow = true
    mesh.renderOrder = 11
    mesh.geometry.computeBoundingSphere()
    mesh.userData.workshop = z >= 804 && z < 835 && Math.abs(x) < 11
    mesh.userData.cullSphere = mesh.geometry.boundingSphere.clone()
    mesh.userData.cullSphere.center.copy(mesh.position)
    tiles.push(mesh)
    scene.add(mesh)
    return mesh
  }
  function cull(camera, indoors) {
    for (const mesh of tiles) {
      if (indoors && !mesh.userData.workshop) {
        mesh.visible = false
        continue
      }
      const sphere = mesh.userData.cullSphere || mesh.boundingSphere
      const d = camera.position.distanceTo(sphere.center) - sphere.radius
      mesh.visible = d < (mesh.userData.limit || (low ? 260 : 535))
    }
  }
  const detail = (...args) => shape(cube, trim, ...args)
  const trim = opaque.clone()
  trim.onBeforeCompile = opaque.onBeforeCompile
  trim.customProgramCacheKey = opaque.customProgramCacheKey
  return { box, drum, light, plaque, bake, cull, wall, roof, gable, pane, cover, detail, textures }
}

export function hamlets({ box, wall, gable, roof, pane, detail }) {
  const rand = rng(9966)
  for (const { x, z, w, d, h } of buildings) {
    const y = height(x, z)
    const facade = [0xefd5b6, 0xc3b9a2, 0xf2e5c4, 0xc59169][Math.floor(rand() * 4)]
    const slate = rand() < 0.44 ? 0x8996a3 : 0xf9e4ca
    const trim = [0x2c4537, 0x354854, 0x6a4830, 0x494638][Math.floor(rand() * 4)]
    const plinth = 0x93806c
    const tilt = 0.54,
      rise = Math.tan(tilt) * d * 0.25
    wall(x, y + h / 2 - 2, z, w, h + 4, d, facade)
    wall(x, y - 0.24, z, w + 0.14, 1.43, d + 0.14, plinth)
    gable(x, y + h + rise, z, w, 2 * rise, d, facade)
    box(x, y + h + rise * 2 + 0.1, z, w + 1, 0.31, 0.33, 0x744d39)
    for (const side of [-1, 1]) {
      const zz = z + side * d * 0.5,
        xx = x + side * w * 0.5
      roof(
        x,
        y + h + rise,
        z + side * d * 0.25,
        w + 1,
        0.23,
        (d * 0.5 + 0.65) / Math.cos(tilt),
        slate,
        side * tilt,
      )
      box(x, y + h - 0.29, zz + side * 0.37, w + 0.94, 0.22, 0.21, trim)
      box(x, y + 1.49, zz + side * 0.097, 1.67, 3.05, 0.27, trim)
      detail(x, y + 0.13, zz + side * 0.32, 1.9, 0.26, 0.7, plinth)
      detail(x, y + 2.42, zz + side * 0.245, 1.26, 0.69, 0.07, 0x1d2d31)
      detail(x, y + 1.41, zz + side * 0.29, 0.14, 2.4, 0.11, 0x463c2d)
      pane(xx + side * 0.08, y + h + rise * 0.66, z, 0.14, 1.24, 1.12, 0x4c5c61)
      for (const sign of [-1, 1]) {
        const col = x + sign * w * 0.29
        detail(x + sign * (w * 0.5 - 0.28), y + (h - 0.2) * 0.5, zz + side * 0.13, 0.09, h - 0.2, 0.09, trim)
        for (let l = 0; l < (h > 4 ? 2 : 1); l++) {
          const row = y + 1.66 + l * 2.7
          pane(col, row, zz + side * 0.067, 1.27, 1.56, 0.156, 0x42565b)
          detail(col, row, zz + side * 0.17, 0.08, 1.6, 0.096, 0xc7beab)
          detail(col, row + 0.17, zz + side * 0.17, 1.26, 0.069, 0.096, 0xc7beab)
          detail(col, row - 0.82, zz + side * 0.17, 1.57, 0.14, 0.42, 0xcac1aa)
          for (const dir of [-1, 1]) detail(col + dir * 0.94, row, zz + side * 0.11, 0.57, 1.6, 0.18, trim)
          pane(xx + side * 0.1, row, z + sign * d * 0.25, 0.26, 1.56, 1.36, 0x42565b)
          detail(xx + side * 0.26, row, z + sign * d * 0.25, 0.084, 1.56, 0.09, 0xbfb8a6)
        }
      }
    }
    wall(x - w * 0.3, y + h + rise * 1.6, z + 0.5, 1.08, rise * 2.56, 1.08, 0x94735a)
    box(x - w * 0.3, y + h + rise * 2.86, z + 0.5, 1.27, 0.23, 1.27, 0x47352c)
  }
}
