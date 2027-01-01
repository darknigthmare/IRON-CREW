import * as THREE from 'three'
import { height, roadX, route, trainingGoal, buildings, targets, trainingTargets } from './terrain.js'
import { paint, rng, foliage } from './world-art.js'
import branchUrl from './textures/foliage.webp'

const tau = Math.PI * 2
const up = new THREE.Vector3(0, 1, 0)
const lanes = [...targets, ...trainingTargets]
const stops = [...route, trainingGoal]

function inSightline(x, z) {
  for (const p of stops) {
    const dist = p.z - z
    if (dist >= -68 && dist <= 14 && Math.abs(x - roadX(z)) < 16) return true
    if (dist >= 0 && dist < 147 && Math.abs(x - p.x) < 14 + dist * 0.385) return true
  }
  for (const t of lanes) {
    const from = t.stage ? route[t.stage] : trainingGoal
    const a = (z - from.z) / (t.z - from.z)
    if (a >= -0.24 && a <= 1.26 && Math.abs(x - from.x - (t.x - from.x) * a) < 15) return true
  }
  return false
}

// The cell index and the occlusion texture share a seed, so that the canopy
// still shades the ground when the renderer has no shadow map.
function woodland() {
  const rand = rng(12345)
  const cells = new Map()
  const ao = paint(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    const blot = paint(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 1, 32, 32, 32)
      g.addColorStop(0, '#1d211754')
      g.addColorStop(0.63, '#1d211733')
      g.addColorStop(1, '#1d211700')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    })
    for (const b of buildings)
      ctx.drawImage(blot.image, (b.x - b.w) * 0.5 + 512, (b.z - b.d) * 0.5 + 512, b.w, b.d)
    function add(x, z, size, species, shrub = false) {
      if (
        Math.abs(x - roadX(z)) < (shrub ? 7.9 : 10.45) ||
        (z > 775 && Math.abs(x) < 27) ||
        Math.max(Math.abs(x), Math.abs(z)) > 1000 ||
        inSightline(x, z) ||
        buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 4 && Math.abs(z - b.z) < b.d / 2 + 4)
      )
        return
      const id = Math.floor((x + 40) / 80) * 64 + Math.floor((z + 40) / 80)
      if (!cells.has(id)) cells.set(id, { x: Math.round(x / 80) * 80, z: Math.round(z / 80) * 80, trees: [] })
      const tint = new THREE.Color().setHSL(
        0.151 + rand() * 0.067,
        0.14 + rand() * 0.27,
        0.54 + rand() * 0.31,
      )
      const w = size * (species ? 0.51 : 1) * (0.73 + 0.34 * rand())
      const h = size * (shrub ? 0.44 : 1)
      cells.get(id).trees.push({ x, y: height(x, z), z, w, h, species, shrub, tint, yaw: rand() * tau })
      const radius = w * 0.32 + h * 0.092
      ctx.drawImage(blot.image, x * 0.5 + 512 - radius, z * 0.5 + 512 - radius, 2 * radius, 2 * radius)
      if (!shrub)
        ctx.drawImage(
          blot.image,
          x * 0.5 + 512 - radius * 0.7,
          z * 0.5 + 512 - radius * 0.7,
          2 * radius,
          2 * radius,
        )
    }
    for (let i = 0; i < 155; i++) {
      const x = rand() * 2100 - 1050,
        z = rand() * 2100 - 1050,
        species = rand() < 0.19 ? 1 : 0
      for (let j = 0; j < 52; j++)
        add(x + rand() * 130 - 65, z + rand() * 112 - 56, 10 + rand() * 11, species)
    }
    for (let i = -6; i < 7; i++)
      for (let j = -11; j < 12; j++) {
        if (rand() < 0.52) continue
        for (let k = 0; k < 8; k++) add(i * 116 - 43 + rand() * 3, j * 84 - 43 + k * 10, 13 + rand() * 6, 1)
      }
    for (let z = -965; z < 990; z += 6)
      for (const side of [-1, 1]) {
        const x = roadX(z) + side * (10 + rand() * 3)
        if (Math.sin(z / 31 + side) > -0.2) add(x, z, 3 + rand() * 4, 0, true)
        if (rand() < 0.43) add(x + side * rand() * 12, z + rand() * 5, 10 + rand() * 9, rand() < 0.3 ? 1 : 0)
      }
    for (const side of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const z = 773 - i * 6
        add(side * (18 + (i % 2) * 4), z, 12 + rand() * 5, 0)
        add(side * 16.5, z, 4 + rand() * 2.5, 0, true)
      }
  })
  ao.anisotropy = 1
  ao.colorSpace = THREE.NoColorSpace
  return { cells, ao }
}

function geometry(parts) {
  const g = new THREE.BufferGeometry()
  for (const [key, size] of [
    ['position', 3],
    ['uv', 2],
    ['color', 3],
  ]) {
    if (parts[key]?.length) g.setAttribute(key, new THREE.Float32BufferAttribute(parts[key], size))
  }
  g.setIndex(parts.index)
  g.computeVertexNormals()
  return g
}

// Build a single reusable tree in local coordinates. Its branches taper from
// ring to ring. Each fork carries several angled, independently shaded sprays.
function grownTree(low) {
  const bark = { position: [], color: [], index: [] }
  const leaves = { position: [], color: [], uv: [], index: [] }
  const rand = rng(2974)
  const vec = (x, y, z) => new THREE.Vector3(x, y, z)
  function branch(a, b, r0, r1, sides = low ? 3 : 6) {
    const axis = b.clone().sub(a).normalize()
    const right = vec(1, 0, 0).cross(axis).normalize()
    const across = right.clone().cross(axis).normalize()
    const first = bark.position.length / 3
    for (let i = 0; i < sides; i++) {
      const v = right
        .clone()
        .multiplyScalar(Math.cos((tau * i) / sides))
        .addScaledVector(across, Math.sin((tau * i) / sides))
      const shade = 0.43 + rand() * 0.57
      for (const [center, r] of [
        [a, r0],
        [b, r1],
      ]) {
        bark.position.push(...center.clone().addScaledVector(v, r).toArray())
        bark.color.push(shade, shade, shade)
      }
      const j = first + i * 2,
        k = first + ((i + 1) % sides) * 2
      bark.index.push(j, j + 1, k, k, j + 1, k + 1)
    }
  }
  function spray(center, a, len, slope, shade) {
    const forward = vec(Math.cos(a), slope, Math.sin(a)).multiplyScalar(len)
    const side = vec(-Math.sin(a), rand() * 0.66 + 0.32, Math.cos(a))
      .normalize()
      .multiplyScalar(len * 0.32)
    const first = leaves.position.length / 3
    const end = center.clone().add(forward)
    const second = rand() > 0.42
    const u0 = second ? 0.984 : 0.17,
      u1 = second ? 0.255 : 0.98,
      v0 = second ? 0.017 : 0.54,
      v1 = second ? 0.406 : 0.98
    for (const [p, u, light] of [
      [center, u0, 0.39],
      [end, u1, 1],
    ]) {
      for (const [s, v] of [
        [-1, v0],
        [1, v1],
      ]) {
        leaves.position.push(...p.clone().addScaledVector(side, s).toArray())
        leaves.uv.push(u, v)
        const value = shade * light * (s > 0 ? 1 : 0.68)
        leaves.color.push(value * 0.94, value, value * 0.93)
      }
    }
    leaves.index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3)
  }
  const heel = vec(0, -0.045, 0),
    crotch = vec(0.009, 0.32, -0.011)
  branch(heel, crotch, 0.028, 0.018, 8)
  for (let i = 0; i < 5; i++) {
    const a = 1.27 * i
    branch(vec(0.002, 0.085, -0.002), vec(Math.cos(a) * 0.065, -0.016, Math.sin(a) * 0.065), 0.012, 0.013, 4)
  }
  branch(crotch, vec(0.02, 0.91, -0.01), 0.019, 0.005)
  for (let i = 0; i < (low ? 11 : 15); i++) {
    const a = i * 2.39
    const t = i / (low ? 11 : 15)
    const start = crotch.clone().add(vec(0.009 * t, 0.42 * t, 0.001 * t))
    const elbow = start.clone().add(vec(Math.cos(a) * 0.116, 0.073 + rand() * 0.077, Math.sin(a) * 0.116))
    branch(start, elbow, 0.014 * (1 - 0.5 * t), 0.007)
    for (const j of [-1, 1]) {
      const dir = a + j * 0.56
      const len = (0.16 + rand() * 0.076) * (1 - t * 0.76)
      const p = elbow.clone().add(vec(Math.cos(dir) * len, 0.071 + rand() * 0.103, Math.sin(dir) * len))
      branch(elbow, p, 0.007, 0.002, 3)
      const cluster = p.clone().lerp(elbow, 0.24)
      const n = low ? 5 : 12
      for (let k = 0; k < n; k++) {
        spray(
          cluster,
          dir + (k / n - 0.5) * 5.5,
          (0.113 + rand() * 0.108) * (low ? 1.37 : 1),
          rand() * 0.95 - 0.48,
          0.47 + p.y * 0.85,
        )
      }
    }
  }
  return [geometry(bark), geometry(leaves)]
}

// Two densities of individual tapered blades. Random rotations, height,
// spacing and varying slopes keep the transition to pasture irregular.
function grassTuft(low, far = false) {
  const rand = rng(8424)
  const tuft = { position: [], color: [], index: [] }
  for (let i = 0; i < (far ? 5 : low ? 7 : 13); i++) {
    const x = rand() - 0.5,
      z = rand() - 0.5,
      a = rand() * tau
    const w = (rand() * 0.015 + 0.012) * (far ? 1.35 : 1)
    const sideX = w * Math.cos(a),
      sideZ = w * Math.sin(a)
    const h = 0.26 + rand() ** 1.5 * 0.74
    const bend = 0.048 + rand() * 0.36
    const k = tuft.position.length / 3
    tuft.position.push(
      x - sideX,
      -0.12,
      z - sideZ,
      x + sideX,
      -0.12,
      z + sideZ,
      x - (sideZ / w) * bend,
      h,
      z + (sideX / w) * bend,
    )
    tuft.color.push(0.026, 0.023, 0.009, 0.038, 0.041, 0.013, 0.32, 0.34, 0.122)
    tuft.index.push(k, k + 1, k + 2)
  }
  return geometry(tuft)
}

function swaying(options, time, kind) {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...options })
  material.userData.vegetation = true
  material.customProgramCacheKey = () => kind
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = time
    shader.vertexShader =
      'uniform float uWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec3 anchor = instanceMatrix[3].xyz;
      float breeze = sin(anchor.x*.54 + anchor.z*.31 + uWind*1.72) + .36*sin(uWind*3.4+anchor.z);
      ${
        kind === 'leaves'
          ? 'transformed.x += breeze*.008*position.y*position.y;'
          : 'transformed.x += breeze*.095*max(position.y,0.);'
      }
    `,
      )
  }
  return material
}

function pool(scene, geo, material, size, shadow = false) {
  const mesh = new THREE.InstancedMesh(geo, material, size)
  mesh.count = 0
  mesh.renderOrder = 30
  mesh.castShadow = shadow
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}

function add(mesh, pose, color) {
  if (mesh.count >= mesh.instanceMatrix.count) return
  pose.updateMatrix()
  mesh.setMatrixAt(mesh.count, pose.matrix)
  mesh.setColorAt(mesh.count++, color)
}
function upload(mesh) {
  mesh.visible = mesh.count > 0
  if (!mesh.visible) return
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
}

export function vegetation(scene, low) {
  const { cells, ao } = woodland()
  const time = { value: 0 }
  const atlas = new THREE.TextureLoader().load(branchUrl)
  atlas.colorSpace = THREE.SRGBColorSpace
  const pose = new THREE.Object3D()
  const [branches, leaves] = grownTree(low)
  const bark = pool(
    scene,
    branches,
    new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x66503e, side: THREE.DoubleSide }),
    low ? 58 : 176,
    true,
  )
  const sprays = pool(
    scene,
    leaves,
    swaying({ map: atlas, alphaTest: 0.28, vertexColors: true }, time, 'leaves'),
    bark.instanceMatrix.count,
    true,
  )
  // Mid/far crowns use cutouts, keeping the draw count stable even in woodland.
  const cards = ['oak', 'poplar'].map((name) => {
    const map = foliage(name)
    map.anisotropy = 1
    return pool(
      scene,
      new THREE.PlaneGeometry(),
      new THREE.MeshBasicMaterial({
        map,
        side: THREE.DoubleSide,
        alphaTest: 0.29,
        color: 0xbacba4,
      }),
      low ? 2400 : 5700,
    )
  })
  const meadow = pool(
    scene,
    grassTuft(low, true),
    swaying({ vertexColors: true }, time, 'grass'),
    low ? 2150 : 6550,
  )
  const stalks = pool(
    scene,
    grassTuft(low),
    swaying({ vertexColors: true }, time, 'grass'),
    low ? 1750 : 5700,
  )
  const rock = pool(
    scene,
    new THREE.IcosahedronGeometry(0.5, 1),
    new THREE.MeshLambertMaterial({
      color: 0x877862,
    }),
    low ? 96 : 340,
    true,
  )
  const all = [bark, sprays, ...cards, stalks, rock, meadow]
  const tint = new THREE.Color()
  function trees(cx, cz) {
    const limit = low ? 285 : 525
    const candidates = []
    for (const cell of cells.values()) {
      if (Math.hypot(cell.x - cx, cell.z - cz) > limit + 57) continue
      for (const t of cell.trees) {
        const d = (t.x - cx) ** 2 + (t.z - cz) ** 2
        if (d > limit * limit) continue
        t.range = d
        candidates.push(t)
      }
    }
    candidates.sort((a, b) => a.range - b.range)
    for (const t of candidates) {
      const { x, y, z, w, h, yaw, species, shrub } = t
      if (t.range < (low ? 51 : 83) ** 2 && bark.count < bark.instanceMatrix.count) {
        pose.position.set(x, y - (shrub ? h * 0.37 : 0), z)
        pose.scale.set(w, h, w)
        pose.quaternion.setFromAxisAngle(up, yaw)
        add(bark, pose, t.tint)
        add(sprays, pose, t.tint)
        continue
      }
      const sides = t.range < 195 ** 2 ? 2 : 1
      pose.position.set(x, y + (shrub ? 0.07 : 0.47) * h, z)
      pose.scale.set(w, h, 1)
      for (let i = 0; i < sides; i++) {
        pose.quaternion.setFromAxisAngle(
          up,
          sides === 1 ? Math.atan2(cx - x, cz - z) : yaw + (i * Math.PI) / 2,
        )
        add(cards[species], pose, t.tint)
      }
    }
  }
  function verge(cx, cz) {
    const reach = low ? 30 : 52
    for (let i = cx - reach; i < cx + reach; i += 2)
      for (let j = cz - reach; j < cz + reach; j += 2) {
        if (Math.abs(i) < 17 && j > 802 && j < 836) continue
        const rand = rng((i * 17791) ^ (j * 378963))
        const x = i + 3.64 * rand() - 0.82,
          z = j + 3.64 * rand() - 0.82
        const dist = Math.hypot(x - cx, z - cz)
        const verge = Math.abs(x - roadX(z))
        if (verge < 6.56 || dist > reach || dist < 4) continue
        const slope = Math.min(1, (reach - dist) / 17, (dist - 4) / 8)
        const patch = Math.sin(x * 0.31) * Math.sin(z * 0.43) * 0.17 + rand() * 0.19 + 0.32
        pose.position.set(x, height(x, z), z)
        pose.scale.set(1.15 + rand() * 1.24, Math.max(0.06, patch * slope), 1.3 + rand() * 0.83)
        pose.quaternion.setFromAxisAngle(up, rand() * Math.PI)
        add(meadow, pose, tint.setHSL(0.154 + rand() * 0.07, 0.08 + rand() * 0.23, 0.46 + rand() * 0.21))
      }
    const radius = low ? 15 : 23
    for (let ix = cx - radius; ix <= cx + radius; ix++)
      for (let iz = cz - radius; iz <= cz + radius; iz++) {
        if (Math.abs(ix) < 13 && iz > 803 && iz < 836) continue
        const rand = rng((ix * 175933) ^ (iz * 716328))
        const center = roadX(iz)
        const dist = Math.abs(ix - center)
        if (dist < 4.96) continue
        if (dist < 9 && rand() < 0.52) {
          const x = ix + rand(),
            z = iz + rand(),
            r = 0.043 + rand() ** 3 * 0.19
          pose.position.set(x, height(x, z) - r * 0.08, z)
          pose.rotation.set(rand() * 0.24, rand() * 4, rand() * 0.34)
          pose.scale.set(r, 0.45 * r, r * (rand() + 0.67))
          add(rock, pose, tint.setScalar(0.43 + rand() * 0.82))
        }
        const amount = (dist < 9 ? 7 : 3) * (low ? 0.56 : 1)
        for (let i = 0; i < amount; i++) {
          const x = ix + rand(),
            z = iz + rand()
          if (Math.abs(x - center) < 5.42 + rand() * 0.76) continue
          const d = Math.hypot(cx - x, cz - z)
          const s = (0.19 + rand() ** 1.5 * 0.46) * Math.min(1, (radius - d) / 3.2)
          if (s < 0.062) continue
          pose.position.set(x, height(x, z), z)
          pose.scale.set(0.74, s, 0.74)
          pose.quaternion.setFromAxisAngle(up, rand() * tau)
          add(stalks, pose, tint.setHSL(0.161 + rand() * 0.061, 0.16 + rand() * 0.23, 0.46 + rand() * 0.34))
        }
      }
  }
  let gx, gz
  return {
    ao,
    update(camera, dt, indoors) {
      time.value += dt
      for (const mesh of all) mesh.visible = !indoors && mesh.count > 0
      if (indoors) return
      const cx = Math.round(camera.position.x / 6) * 6,
        cz = Math.round(camera.position.z / 6) * 6
      if (gx === cx && gz === cz) return
      gx = cx
      gz = cz
      for (const mesh of all) mesh.count = 0
      trees(cx, cz)
      verge(cx, cz)
      for (const mesh of all) upload(mesh)
    },
  }
}
