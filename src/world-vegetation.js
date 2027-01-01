import * as THREE from 'three'
import { bough, firCard } from './world-spruce.js'
import { rng, foliage } from './world-art.js'
import { reservation, vergeProfile, woodland, canopyShade } from './world-woodland.js'
import branchUrl from './textures/foliage.webp'

const tau = Math.PI * 2
const up = new THREE.Vector3(0, 1, 0)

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
function grownTree(low, alpine) {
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
    const u0 = alpine ? 0 : second ? 0.984 : 0.17,
      u1 = alpine ? 1 : second ? 0.255 : 0.98,
      v0 = alpine ? 0 : second ? 0.017 : 0.54,
      v1 = alpine ? 1 : second ? 0.406 : 0.98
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
  if (alpine) {
    branch(heel, vec(0, 1, 0), 0.029, 0.003, 8)
    const tiers = low ? 10 : 16
    for (let i = 0; i < tiers; i++) {
      const fraction = i / tiers
      const start = vec(0, 0.14 + 0.86 * fraction, 0)
      for (let j = 0; j < 6; j++) {
        const a = i * 2.39 + (j * tau) / 6 + rand() * 0.25
        const span = (0.4 + rand() * 0.1) * (1 - 0.88 * fraction)
        const slope = -0.18 + fraction * 0.43
        const tip = vec(Math.cos(a), slope, Math.sin(a))
          .multiplyScalar(span * 0.78)
          .add(start)
        branch(start, tip, 0.008 * (1 - fraction * 0.7), 0.002, 3)
        spray(start, a, span, slope, 0.78 + fraction * 0.52)
        const split = start.clone().lerp(tip, 0.42)
        for (const sign of [-1, 1])
          spray(split, a + sign * 0.45, span * 0.74, slope - 0.06, 0.75 + fraction * 0.6)
      }
    }
    return [geometry(bark), geometry(leaves)]
  }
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
function grassTuft(low, far = false, reeds = false) {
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
    const bend = 0.048 + rand() * (reeds ? 0.18 : 0.36)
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
    if (reeds) tuft.color.push(0.029, 0.026, 0.008, 0.038, 0.049, 0.021, 0.55, 0.44, 0.22)
    else tuft.color.push(0.026, 0.023, 0.009, 0.038, 0.041, 0.013, 0.32, 0.34, 0.122)
    tuft.index.push(k, k + 1, k + 2)
  }
  return geometry(tuft)
}

function swaying(options, time, kind) {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...options })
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
  mesh.boundingSphere = new THREE.Sphere()
  scene.add(mesh)
  return mesh
}

function add(mesh, pose, color) {
  if (mesh.count >= mesh.instanceMatrix.count) return
  // Compute a conservative bound from origins as they are written. Avoid
  // a second full pass transforming a bounding sphere per tuft or stone.
  const p = pose.position
  if (mesh.count === 0) mesh.boundingSphere.set(p, 0)
  else mesh.boundingSphere.expandByPoint(p)
  pose.updateMatrix()
  mesh.setMatrixAt(mesh.count, pose.matrix)
  mesh.setColorAt(mesh.count++, color)
}
function upload(mesh, radius) {
  mesh.visible = mesh.count > 0
  if (!mesh.visible) return
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, mesh.count * attr.itemSize)
    attr.needsUpdate = true
  }
  mesh.boundingSphere.radius += radius
}

export function vegetation(scene, low, region) {
  const { height, waterLevel } = region
  const alpine = region.id === 'cimes',
    delta = region.id === 'delta'
  const reserved = reservation(region)
  const cellsAround = woodland(region, reserved)
  const { texture: ao, refresh } = canopyShade(region)
  const time = { value: 0 }
  const atlas = alpine ? bough() : new THREE.TextureLoader().load(branchUrl, (texture) => texture.dispose())
  atlas.colorSpace = THREE.SRGBColorSpace
  const pose = new THREE.Object3D()
  const [branches, leaves] = grownTree(low, alpine)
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
    swaying(
      { map: atlas, alphaTest: 0.28, vertexColors: true, color: alpine ? 0xffffff : 0xfffbc3 },
      time,
      'leaves',
    ),
    bark.instanceMatrix.count,
    true,
  )
  // Mid/far crowns use cutouts, keeping the draw count stable even in woodland.
  const cards = ['oak', 'poplar'].map((name) => {
    const map = alpine ? firCard(atlas, name === 'poplar') : foliage(name)
    map.anisotropy = 1
    return pool(
      scene,
      new THREE.PlaneGeometry(),
      new THREE.MeshBasicMaterial({
        map,
        side: THREE.DoubleSide,
        alphaTest: 0.29,
        color: alpine ? 0xe5f2ff : delta ? 0xc2cbac : 0xbac5b9,
      }),
      low ? 2400 : 5700,
    )
  })
  if (!alpine) {
    atlas.image = cards[0].material.map.image
    atlas.needsUpdate = true
  }
  const meadow = pool(
    scene,
    grassTuft(low, true, delta),
    swaying({ vertexColors: true }, time, 'grass'),
    low ? 2150 : 6550,
  )
  const stalks = pool(
    scene,
    grassTuft(low, false, delta),
    swaying({ vertexColors: true }, time, 'grass'),
    low ? 1750 : 5700,
  )
  const rock = pool(
    scene,
    new THREE.IcosahedronGeometry(0.5, 1),
    new THREE.MeshLambertMaterial({
      color: alpine ? 0x92999d : delta ? 0x746e64 : 0x877862,
    }),
    low ? 96 : 340,
    true,
  )
  const canopy = [bark, sprays, ...cards]
  const undergrowth = [stalks, rock, meadow]
  const all = [...canopy, ...undergrowth]
  for (const mesh of all) mesh.name = 'Végétation ' + region.id
  // Les feuilles et les brins sont précalculés sans passe de lumière.
  // La luminosité du ciel influe aussi sur leurs silhouettes lointaines.
  const unlit = [sprays, ...cards, meadow, stalks].map(({ material }) => ({
    color: material.color,
    base: material.color.clone(),
  }))
  const tint = new THREE.Color()
  function trees(cx, cz, limit) {
    const near = []
    const remote = []
    const detailedRange = (low ? 51 : 83) ** 2
    const cells = cellsAround(cx, cz, limit)
    refresh(cells, cx, cz, limit)
    for (const cell of cells.values()) {
      for (const t of cell.trees) {
        const d = (t.x - cx) ** 2 + (t.z - cz) ** 2
        if (d > limit * limit) continue
        t.range = d
        if (d < detailedRange) near.push(t)
        else remote.push(t)
      }
    }
    // Reserve the closest trunks first. The many silhouettes in the distance
    // are opaque cutouts and need no depth sorting.
    if (near.length > bark.instanceMatrix.count) near.sort((a, b) => a.range - b.range)
    for (const t of near.concat(remote)) {
      const { x, y, z, w, h, yaw, species, shrub } = t
      if (t.range < detailedRange && bark.count < bark.instanceMatrix.count) {
        pose.position.set(x, y - (shrub ? h * 0.37 : 0), z)
        const crown = species && !alpine ? w * 0.75 : w
        pose.scale.set(crown, h, crown)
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
  const reach = low ? 30 : 52
  const profile = vergeProfile(region, reach)
  function verge(cx, cz) {
    profile.move(cz)
    for (let i = cx - reach; i < cx + reach; i += 2)
      for (let j = cz - reach; j < cz + reach; j += 2) {
        if (Math.abs(i) < 17 && j > 802 && j < 836) continue
        const rand = rng((i * 17791) ^ (j * 378963))
        const x = i + 3.64 * rand() - 0.82,
          z = j + 3.64 * rand() - 0.82
        const dist = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2)
        if (dist > reach || dist < 4 || reserved(x, z) || profile.distance(x, z) < 7.46) continue
        if (alpine && rand() > 0.23) continue
        const y = height(x, z)
        if (delta && y < waterLevel - 0.08) continue
        const slope = Math.min(1, (reach - dist) / 17, (dist - 4) / 8)
        const patch = Math.sin(x * 0.31) * Math.sin(z * 0.43) * 0.17 + rand() * 0.19 + 0.32
        const scale = alpine ? 0.57 : delta && y < -0.22 ? 3.36 : 1
        pose.position.set(x, y, z)
        pose.scale.set(1.15 + rand() * 1.24, Math.max(0.06, patch * slope * scale), 1.3 + rand() * 0.83)
        pose.quaternion.setFromAxisAngle(up, rand() * Math.PI)
        add(meadow, pose, tint.setHSL(0.154 + rand() * 0.07, 0.08 + rand() * 0.23, 0.46 + rand() * 0.21))
      }
    const radius = low ? 15 : 23
    for (let ix = cx - radius; ix <= cx + radius; ix++)
      for (let iz = cz - radius; iz <= cz + radius; iz++) {
        if (Math.abs(ix) < 13 && iz > 803 && iz < 836) continue
        if ((ix - cx) ** 2 + (iz - cz) ** 2 > (radius + 1.5) ** 2) continue
        const rand = rng((ix * 175933) ^ (iz * 716328))
        const dist = profile.distance(ix, iz)
        if (dist < 4.96 || reserved(ix, iz)) continue
        if (dist < 9 && rand() < 0.52) {
          const x = ix + rand(),
            z = iz + rand(),
            r = 0.043 + rand() ** 3 * 0.19
          const y = height(x, z)
          if (profile.distance(x, z) > 6.7 && (!delta || y > waterLevel)) {
            pose.position.set(x, y - r * 0.08, z)
            pose.rotation.set(rand() * 0.24, rand() * 4, rand() * 0.34)
            pose.scale.set(r, 0.45 * r, r * (rand() + 0.67))
            add(rock, pose, tint.setScalar(0.43 + rand() * 0.82))
          }
        }
        if (alpine && rand() > 0.19) continue
        const amount = (dist < 9 ? 7 : 3) * (low ? 0.56 : 1)
        for (let i = 0; i < amount; i++) {
          const x = ix + rand(),
            z = iz + rand()
          if (profile.distance(x, z) < 6.66 + rand() * 0.76) continue
          const d = Math.sqrt((cx - x) ** 2 + (cz - z) ** 2)
          const s = (0.19 + rand() ** 1.5 * 0.46) * Math.min(1, (radius - d) / 3.2)
          if (s < 0.062) continue
          const y = height(x, z)
          if (delta && y < waterLevel - 0.04) continue
          pose.position.set(x, y, z)
          const scale = alpine ? 0.58 : delta && y < -0.25 ? 3.55 : 1
          pose.scale.set(0.74, s * scale, 0.74)
          pose.quaternion.setFromAxisAngle(up, rand() * tau)
          add(stalks, pose, tint.setHSL(0.161 + rand() * 0.061, 0.16 + rand() * 0.23, 0.46 + rand() * 0.34))
        }
      }
  }
  let gx, gz, tx, tz, treeLimit
  return {
    ao,
    update(camera, dt, indoors) {
      time.value += dt
      const sky = scene.fog?.color
      if (sky) {
        const light = Math.min(1, 0.14 + (sky.r + sky.g + sky.b) * 0.5)
        for (const item of unlit) item.color.copy(item.base).multiplyScalar(light)
      }
      for (const mesh of all) mesh.visible = !indoors && mesh.count > 0
      if (indoors) return
      const cx = Math.round(camera.position.x / 6) * 6,
        cz = Math.round(camera.position.z / 6) * 6
      // Distant geometry changes more slowly than individual verge blades.
      // Keep the near tree geometry around the viewpoint for cast shadows.
      const ax = Math.round(cx / 18) * 18,
        az = Math.round(cz / 18) * 18
      // FogExp2 hides over 98% of a silhouette at two optical depths.
      // Refresh the canopy on weather changes even with a stationary camera.
      // During a gradual sky change, rebuild only when another 12 m band enters view.
      const distance = 2 / (scene.fog?.density || 0.0037)
      const limit = Math.min(low ? 285 : 525, 12 * Math.ceil(distance / 12))
      if (tx !== ax || tz !== az || treeLimit !== limit) {
        treeLimit = limit
        tx = ax
        tz = az
        for (const mesh of canopy) mesh.count = 0
        trees(ax, az, limit)
        for (const mesh of canopy) upload(mesh, 30)
      }
      if (gx === cx && gz === cz) return
      gx = cx
      gz = cz
      for (const mesh of undergrowth) mesh.count = 0
      verge(cx, cz)
      for (const mesh of undergrowth) upload(mesh, 4)
    },
  }
}
