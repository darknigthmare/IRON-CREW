import * as THREE from 'three'
import { height, roadX, route, trainingGoal, buildings, targets, trainingTargets } from './terrain.js'
import { foliage, grass, grain, paint, rng } from './world-art.js'

function dirt() {
  const rand = rng(8923)
  return paint(
    256,
    256,
    (c, w, h) => {
      c.fillStyle = '#f0eee3'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 800; i++) {
        c.fillStyle = '#2c241104'
        const x = rand() * w,
          y = rand() * h
        const a = rand() ** 3 * 29 + 1
        c.fillRect(x, y, a, 0.6 + rand() * a * 3)
      }
      grain(c, w, h, 34)
    },
    true,
  )
}

// Reuse geometry and a single weathered paint texture for many different static
// objects. Boxes, cylinders and panes batch separately by local visibility cell.
export function props(scene, low) {
  const tiles = []
  const textures = dirt()
  const makeMat = () => {
    const mat = new THREE.MeshLambertMaterial({ map: textures })
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
          vec3 posW = (instanceMatrix * vec4(position,1.)).xyz;
          vec3 normalW = normalize(mat3(instanceMatrix)*normal);
          vec3 axis = abs(normalW);
          vMapUv = (axis.y > .7 ? posW.xz : (axis.x > axis.z ? posW.zy : posW.xy))*.39;
        `,
      )
    }
    return mat
  }
  const opaque = makeMat()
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
      Math.floor((x + 120) / 240) + '-' + Math.floor((z + 120) / 240) + '-' + geo.id + '-' + material.id
    if (!batch.has(id)) batch.set(id, { geo, material, instances: [] })
    batch.get(id).instances.push([temp.matrix.clone(), new THREE.Color(color)])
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
  function bake() {
    for (const { geo, material, instances } of batch.values()) {
      const mesh = new THREE.InstancedMesh(geo, material, instances.length)
      for (let i = 0; i < instances.length; i++) {
        mesh.setMatrixAt(i, instances[i][0])
        mesh.setColorAt(i, instances[i][1])
      }
      mesh.castShadow = mesh.receiveShadow = material !== glow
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
    mesh.userData.cullSphere = mesh.geometry.boundingSphere.clone()
    mesh.userData.cullSphere.center.copy(mesh.position)
    tiles.push(mesh)
    scene.add(mesh)
    return mesh
  }
  function cull(camera) {
    for (const mesh of tiles) {
      const sphere = mesh.userData.cullSphere || mesh.boundingSphere
      const d = camera.position.distanceTo(sphere.center) - sphere.radius
      mesh.visible = d < (low ? 260 : 535)
    }
  }
  return { box, drum, light, plaque, bake, cull }
}

const vertical = new THREE.Vector3(0, 1, 0)

function leavesMaterial(map) {
  map.anisotropy = 1
  return new THREE.MeshBasicMaterial({
    map,
    side: THREE.DoubleSide,
    alphaTest: 0.44,
    transparent: false,
    forceSinglePass: true,
  })
}

function card() {
  const geo = new THREE.PlaneGeometry()
  return geo
}

const lanes = [...targets, ...trainingTargets]
const stops = [...route, trainingGoal]
function clearSight(x, z) {
  if (stops.some((p) => z > p.z - 14 && z < p.z + 66 && Math.abs(x - roadX(z)) < 16)) return true
  for (const target of lanes) {
    const from = target.stage ? route[target.stage] : trainingGoal
    const t = (z - from.z) / (target.z - from.z)
    if (t < -0.28 || t > 1.25) continue
    const center = from.x + (target.x - from.x) * t
    if (Math.abs(x - center) < 17) return true
  }
  return false
}

export function vegetation(scene, low) {
  const rand = rng(12345)
  const canopy = [leavesMaterial(foliage('oak')), leavesMaterial(foliage('poplar'))]
  const geometry = card()
  const groups = new Map()
  const tiles = []
  const transform = new THREE.Object3D()
  function tree(x, z, size, species, shrub = false) {
    if (
      Math.abs(x - roadX(z)) < (shrub ? 7 : 10) ||
      (z > 775 && Math.abs(x) < 27) ||
      Math.max(Math.abs(x), Math.abs(z)) > 1000 ||
      clearSight(x, z) ||
      buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 4 && Math.abs(z - b.z) < b.d / 2 + 4)
    )
      return
    const id = Math.floor((x + 80) / 160) + '-' + Math.floor((z + 80) / 160) + '-' + species
    if (!groups.has(id)) groups.set(id, { species, cards: [] })
    const cards = groups.get(id).cards
    const ratio = shrub ? 0.04 : 0.47
    const w = size * (species ? 0.31 : 1)
    const y = height(x, z) + size * ratio
    const a = rand() * Math.PI
    const tint = new THREE.Color().setHSL(0.16 + rand() * 0.04, 0.12 + rand() * 0.22, 0.56 + rand() * 0.31)
    const copies = low ? 2 : 3
    for (let i = 0; i < copies; i++) {
      transform.position.set(x, y, z)
      transform.scale.set(w, size, 1)
      transform.quaternion.setFromAxisAngle(vertical, a + (i * Math.PI) / copies)
      transform.updateMatrix()
      cards.push([transform.matrix.clone(), tint])
    }
  }
  // Coppices, windbreaks along field boundaries, fruit trees and hedgerows.
  for (let i = 0; i < 155; i++) {
    const x = rand() * 2100 - 1050,
      z = rand() * 2100 - 1050
    const species = rand() < 0.19 ? 1 : 0
    for (let j = 0; j < 52; j++) tree(x + rand() * 130 - 65, z + rand() * 112 - 56, 10 + rand() * 11, species)
  }
  for (let i = -6; i < 7; i++) {
    const x = i * 116 - 43
    for (let j = -11; j < 12; j++) {
      if (rand() < 0.52) continue
      const z = j * 84 - 43
      for (let k = 0; k < 8; k++) tree(x + rand() * 3, z + k * 10, 13 + rand() * 6, 1)
    }
  }
  for (let z = -965; z < 990; z += 7) {
    for (const side of [-1, 1]) {
      const x = roadX(z) + side * (10 + rand() * 3)
      if (Math.sin(z / 31 + side) > -0.2) tree(x, z, 3 + rand() * 4, 0, true)
      if (rand() < 0.43) tree(x + side * rand() * 12, z + rand() * 5, 10 + rand() * 9, rand() < 0.3 ? 1 : 0)
    }
  }
  // Deliberately frame the exit without hiding the range sign.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = 773 - i * 6
      tree(side * (18 + (i % 2) * 4), z, 12 + rand() * 5, 0)
      tree(side * 16.5, z, 4 + rand() * 2.5, 0, true)
    }
  }
  for (const { species, cards } of groups.values()) {
    const mesh = new THREE.InstancedMesh(geometry, canopy[species], cards.length)
    for (let i = 0; i < cards.length; i++) {
      mesh.setMatrixAt(i, cards[i][0])
      mesh.setColorAt(i, cards[i][1])
    }
    mesh.castShadow = true
    mesh.computeBoundingSphere()
    mesh.renderOrder = 30
    tiles.push(mesh)
    scene.add(mesh)
  }

  // Local grass recycles by ten-metre squares. Each square has its own seed
  // so overlapping tiles stay identical when the camera moves.
  const radius = low ? 2 : 3,
    density = low ? 32 : 56
  const blades = new THREE.InstancedMesh(geometry, leavesMaterial(grass()), (2 * radius + 1) ** 2 * density)
  blades.renderOrder = 31
  blades.material.color.setHex(0xaca268)
  blades.frustumCulled = false
  blades.receiveShadow = true
  blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(blades)
  let gx, gz
  return (camera) => {
    const cx = Math.floor(camera.position.x / 10),
      cz = Math.floor(camera.position.z / 10)
    if (cx === gx && cz === gz) return
    gx = cx
    gz = cz
    for (const mesh of tiles) {
      const sphere = mesh.boundingSphere
      const d = camera.position.distanceTo(sphere.center) - sphere.radius
      mesh.visible = d < (low ? 280 : 505)
      mesh.castShadow = d < 72
    }
    let index = 0
    for (let i = cx - radius; i <= cx + radius; i++)
      for (let j = cz - radius; j <= cz + radius; j++) {
        const point = rng((i * 89234721) ^ (j * 9375911))
        for (let k = 0; k < density; k++) {
          const x = i * 10 + point() * 10,
            z = j * 10 + point() * 10
          if (Math.abs(x - roadX(z)) < 5.9 || (z > 789 && z < 844 && Math.abs(x) < 16)) continue
          const s = 0.25 + point() * 0.58
          transform.position.set(x, height(x, z) + s * 0.28, z)
          transform.scale.set(1.7 + point(), s, 1)
          transform.quaternion.setFromAxisAngle(vertical, point() * Math.PI)
          transform.updateMatrix()
          blades.setMatrixAt(index++, transform.matrix)
        }
      }
    blades.count = index
    blades.instanceMatrix.needsUpdate = true
  }
}

export function hamlets({ box }) {
  const rand = rng(9966)
  for (const { x, z, w, d, h } of buildings) {
    const y = height(x, z)
    const wall = [0xe8c897, 0xd5ccab, 0xdab991, 0xac8c6f][Math.floor(rand() * 4)]
    const slate = rand() < 0.44 ? 0x585559 : 0x994e38
    box(x, y + h / 2 - 2, z, w, h + 4, d, wall)
    const tilt = 0.54
    const rise = Math.tan(tilt) * d * 0.25
    // Ridge runs east to west.
    for (const side of [-1, 1]) {
      box(
        x,
        y + h + rise,
        z + side * d * 0.25,
        w + 1,
        0.32,
        (d * 0.5 + 0.65) / Math.cos(tilt),
        slate,
        side * tilt,
      )
      box(x, y + 1.6, z + side * (d / 2 + 0.1), 2, 3.3, 0.27, 0x44332a)
      for (let k = -1; k <= 1; k += 2) {
        for (let l = 0; l < (h > 4 ? 2 : 1); l++) {
          box(x + k * w * 0.29, y + 1.56 + l * 2.7, z + side * (d / 2 + 0.1), 1.25, 1.56, 0.23, 0x313e42)
          box(x + k * w * 0.29, y + 0.72 + l * 2.7, z + side * (d / 2 + 0.12), 1.58, 0.18, 0.42, 0xcac1aa)
        }
        box(x + side * (w * 0.5 + 0.1), y + 1.62, z + k * d * 0.25, 0.26, 1.66, 1.36, 0x273238)
      }
    }
    for (let i = 0; i < 6; i++)
      box(x, y + h + ((i + 0.5) * rise) / 3, z, w, rise / 3, (d * (6 - i)) / 6, wall)
    box(x - w * 0.3, y + h + rise * 1.6, z + 0.5, 1.08, rise * 2.56, 1.08, 0x847361)
    box(x - w * 0.3, y + h + rise * 2.86, z + 0.5, 1.27, 0.23, 1.27, 0x47352c)
  }
}
