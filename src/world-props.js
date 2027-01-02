import * as THREE from 'three'
import { rng } from './world-art.js'
import { foundation } from './world-placement.js'
import { siding } from './world-materials.js'
import { Residency } from './streaming.js'

// Projected, metre-scale surface maps. Each material family shares geometry
// per cell, with detail groups only visible inside their draw distance.
export function props(scene, low, textures) {
  // Une cellule couvre quatre lots de 120 m. Son volume de réveil englobe
  // chaque sphère, augmentée de sa distance d'affichage propre. Un repère
  // lointain peut ainsi émerger avant les premières maisons du même secteur.
  const cells = new Map()
  const corner = new THREE.Vector3()
  function register(mesh) {
    const sphere = mesh.userData.cullSphere || mesh.boundingSphere
    const { x, z } = sphere.center
    const key = mesh.userData.workshop ? 'atelier' : Math.floor(x / 240) + '/' + Math.floor(z / 240)
    let cell = cells.get(key)
    if (!cell) {
      const group = new THREE.Group()
      group.name = 'Décor · ' + key
      group.visible = false
      scene.add(group)
      cell = { group, bounds: new THREE.Box3(), workshop: !!mesh.userData.workshop }
      cells.set(key, cell)
    }
    const distance = sphere.radius + (mesh.userData.limit || (low ? 260 : 535))
    mesh.userData.rangeSq = distance * distance
    cell.bounds.expandByPoint(corner.copy(sphere.center).addScalar(distance))
    cell.bounds.expandByPoint(corner.copy(sphere.center).addScalar(-distance))
    // Le décor ne se déplace pas. Les transformées en coordonnées mondiales
    // et l'orientation des plaques restent fixes pendant toute la sortie.
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    mesh.matrixWorld.copy(mesh.matrix)
    mesh.matrixWorldAutoUpdate = false
    cell.group.add(mesh)
  }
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
  const cone = new THREE.ConeGeometry(0.5, 1, 24)
  const tower = new THREE.CylinderGeometry(0.343, 0.5, 1, 28)
  const dome = new THREE.IcosahedronGeometry(0.5, 2)
  const scree = new THREE.DodecahedronGeometry(0.5)
  const matte = low ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.84 })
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
  const spire = (...args) => shape(cone, opaque, ...args)
  const tapered = (...args) => shape(tower, cement, ...args)
  const globe = (...args) => shape(dome, matte, ...args)
  const rock = (...args) => shape(scree, cement, ...args)
  const snow = (...args) => shape(cube, matte, ...args)
  function bake(workshop = false, limit) {
    for (const { geo, material, instances } of batch.values()) {
      const mesh = new THREE.InstancedMesh(geo, material, instances.length)
      for (let i = 0; i < instances.length; i++) {
        mesh.setMatrixAt(i, instances[i][0])
        mesh.setColorAt(i, instances[i][1])
      }
      mesh.userData.workshop = workshop
      mesh.castShadow = mesh.receiveShadow = material !== glow
      mesh.userData.limit = material === trim ? (low ? 75 : 165) : limit
      mesh.renderOrder = 10
      mesh.computeBoundingSphere()
      // The box is much tighter than a sphere around elongated road furniture.
      // Keep off-screen shadow casters for the separate light frustum.
      if (low || !mesh.castShadow) mesh.computeBoundingBox()
      register(mesh)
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
    if (w >= 3 && !mesh.userData.workshop) mesh.userData.limit = 540
    mesh.userData.face = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion),
      mesh.position,
    )
    mesh.userData.cullSphere = mesh.geometry.boundingSphere.clone()
    mesh.userData.cullSphere.center.copy(mesh.position)
    register(mesh)
    return mesh
  }
  // Three.js applique FogExp2 à la profondeur dans la vue. Une distance
  // radiale ferait disparaître des façades encore lisibles au bord de l’écran.
  const forward = new THREE.Vector3()
  function cull(camera, indoors, view) {
    const fog = scene.fog
    // À 2,35 profondeurs optiques il reste moins de 0,4 % de contraste.
    const cutoff = fog?.isFogExp2 && fog.density > 0 ? 2.35 / fog.density : Infinity
    forward.setFromMatrixColumn(camera.matrixWorld, 2).negate()
    const plane = forward.dot(camera.position) + cutoff
    for (const { group, bounds, workshop } of cells.values()) {
      group.visible = (!indoors || workshop) && bounds.containsPoint(camera.position)
      if (!group.visible) continue
      for (const mesh of group.children) {
        const { face, cullSphere, rangeSq } = mesh.userData
        const sphere = cullSphere || mesh.boundingSphere
        // Préserver les vitrages double face et les objets hors champ dont
        // l'ombre peut rester visible à l'intérieur du champ de la caméra.
        mesh.visible =
          camera.position.distanceToSquared(sphere.center) < rangeSq &&
          (cutoff === Infinity || forward.dot(sphere.center) - sphere.radius <= plane) &&
          (!mesh.boundingBox || !view || view.intersectsBox(mesh.boundingBox)) &&
          (!face || mesh.material.side !== THREE.FrontSide || face.distanceToPoint(camera.position) >= -0.001)
      }
    }
  }
  // Les plaques portent une texture propre à leur lieu. Les autres matières
  // sont communes à tout le secteur et restent résidentes.
  let residency
  function stream(camera, dt, upload) {
    if (!residency) {
      residency = new Residency(upload)
      for (const { group, bounds } of cells.values()) {
        const maps = group.children.filter((mesh) => mesh.userData.face).map((mesh) => mesh.material.map)
        if (maps.length) residency.add(bounds, maps)
      }
    }
    residency.update(camera.position, dt)
    return residency
  }
  const detail = (...args) => shape(cube, trim, ...args)
  const trim = siding(textures, 'steel')
  return {
    box,
    drum,
    light,
    plaque,
    spire,
    tapered,
    globe,
    rock,
    snow,
    bake,
    cull,
    stream,
    wall,
    roof,
    gable,
    pane,
    cover,
    detail,
    textures,
  }
}

function warehouse({ box, drum, detail, pane, wall }, { x, z, w, h, d }, y, depth, trim) {
  const roof = y + h + 0.92
  wall(x, y - depth * 0.5 + 0.32, z, w, depth + 0.64, d, 0x867c69)
  box(x, y + h * 0.5 + 0.58, z, w - 0.08, h + 0.52, d - 0.08, trim)
  box(x, roof, z, w + 0.38, 0.21, d + 0.31, 0x41494a)
  for (const side of [-1, 1]) {
    const front = z + side * d * 0.5
    const xx = x + side * w * 0.5
    box(x, roof - 0.29, front, w, 0.29, 0.26, 0xd5a548)
    box(x, y + 2, front, w * 0.46, 3.8, 0.21, 0x263336)
    box(x, y + 2, front + side * 0.12, w * 0.42, 3.57, 0.14, 0x859391)
    for (let i = 0; i < 8; i++)
      detail(x, y + 0.48 + i * 0.422, front + side * 0.195, w * 0.42, 0.042, 0.042, 0x47535b)
    for (const dir of [-1, 1]) {
      const col = x + dir * w * 0.235
      box(col, y + 1.93, front, 0.18, 4, 0.36, 0xd79231)
      box(col, y + 0.39, front + side * 0.33, 0.164, 0.88, 0.17, 0x1e3336)
      pane(x + dir * w * 0.367, y + 2.32, front, 0.18 * w, 1.31, 0.097, 0x3f5154)
      detail(x + dir * w * 0.367, y + 2.32, front + side * 0.079, 0.073, 1.34, 0.097, 0xbbbfb0)
    }
    for (let i = 0; i <= 6; i++) {
      detail(xx, y + 2.34, z + ((i - 3) * (d - 0.18)) / 6, 0.135, 4.41, 0.112, 0x3c474e)
    }
    box(xx, roof - 0.8, z, 0.118, 0.54, d, 0x354447)
    pane(xx, roof - 0.81, z, 0.15, 0.41, d - 0.29, 0x56676b)
    drum(xx + 0.174 * side, y + h * 0.51, z - 0.24 * d, 0.24, h + 0.82, 0.24, 0x9ea5a1)
  }
  for (const sign of [-1, 1]) {
    drum(x + w * 0.33 * sign, roof + 0.63, z - 0.21 * d, 0.54, 1.15, 0.54, 0x9e9a8b)
    drum(x + w * 0.33 * sign, roof + 1.22, z - 0.21 * d, 0.74, 0.15, 0.74, 0x3c3934)
  }
  box(x, roof + 0.26, z + 0.16 * d, w * 0.49, 0.51, 1.81, 0xa5a591)
}

export function hamlets(kit, { height, buildings, id }) {
  const { box, wall, gable, roof, pane, detail, snow } = kit
  const rand = rng(9966)
  const alpine = id === 'cimes'
  const palette = alpine ? [0xb39772, 0x9e815f, 0xdbc398, 0x977257] : [0xefd5b6, 0xc3b9a2, 0xf2e5c4, 0xc59169]
  for (const [index, building] of buildings.entries()) {
    const { x, z, w, d, h } = building
    const { y, depth } = foundation(building, height)
    if (id === 'delta' && index % 4 !== 3) {
      warehouse(kit, building, y, depth, [0x617c83, 0x86625a, 0x79867e][index % 3])
      continue
    }
    const facade = palette[Math.floor(rand() * 4)]
    const slate = rand() < 0.44 ? 0x8996a3 : 0xf9e4ca
    const trim = [0x2c4537, 0x354854, 0x6a4830, 0x494638][Math.floor(rand() * 4)]
    const plinth = 0x93806c
    const tilt = alpine ? 0.78 : 0.54,
      rise = Math.tan(tilt) * d * 0.25
    wall(x, y + h * 0.5, z, w, h, d, facade)
    wall(x, y + (0.48 - depth) * 0.5, z, w + 0.14, depth + 0.48, d + 0.14, plinth)
    gable(x, y + h + rise, z, w, 2 * rise, d, facade)
    box(x, y + h + rise * 2 + 0.1, z, w + 1, 0.31, 0.33, 0x744d39)
    for (const side of [-1, 1]) {
      const zz = z + side * d * 0.5,
        xx = x + side * w * 0.5
      if (alpine) {
        snow(
          x,
          y + h + rise + 0.2,
          z + side * d * 0.25,
          w + 1.15,
          0.235,
          (d * 0.5 + 0.69) / Math.cos(tilt),
          0xf0f6ff,
          side * tilt,
        )
        for (let i = -2; i <= 2; i++) {
          const beam = x + i * w * 0.232
          box(beam, y + h * 0.5, zz + side * 0.075, 0.21, h, 0.18, 0x594431)
        }
        if (h > 4) {
          box(x, y + 3.26, zz + side * 0.61, w * 0.86, 0.23, 1.43, 0x66442d)
          box(x, y + 4.24, zz + side * 1.23, w * 0.88, 0.123, 0.119, 0x654734)
          snow(x, y + 4.34, zz + side * 1.23, w * 0.88, 0.09, 0.13, 0xe9eff5)
          for (let j = -9; j <= 9; j++)
            detail(x + j * w * 0.047, y + 3.78, zz + side * 1.23, 0.118, 0.9, 0.09, 0x614836)
        }
      }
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
