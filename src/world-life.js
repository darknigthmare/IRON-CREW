// Vie autour de la route : moutons, oiseaux, éoliennes et fanions de veille.
// Le troupeau suit l'état partagé de la partie. Le reste n'est que du décor.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from './world-art.js'
import { placeLevel } from './world-places.js'
import { HERD_MEADOW, HERD_SECONDS, roadside, roadSites } from './road-events.js'
import { signals, watchPosts } from './watch-posts.js'
import { lightCycle } from './sky-cycle.js'

const SHEEP = 18
const BIRDS = 11
const RANGE = 380
const CLOTH = 3.3

const dummy = new T.Object3D()

// Réunir des volumes simples en une géométrie colorée par sommet.
function build(parts) {
  return mergeGeometries(
    parts.map(([geometry, color, x, y, z, sx, sy, sz, rx = 0, rz = 0]) => {
      dummy.position.set(x, y, z)
      dummy.rotation.set(rx, 0, rz)
      dummy.scale.set(sx, sy, sz)
      dummy.updateMatrix()
      const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(dummy.matrix)
      const c = new T.Color(color)
      const colors = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
      g.setAttribute('color', new T.BufferAttribute(colors, 3))
      g.deleteAttribute('uv')
      return g
    }),
  )
}

function sheepShape() {
  const ball = new T.IcosahedronGeometry(0.5, 1)
  const leg = new T.CylinderGeometry(0.5, 0.35, 1, 5)
  const wool = 0xcfc6ae,
    face = 0x3a332c
  const parts = [
    [ball, wool, 0, 0.66, 0.03, 0.66, 0.62, 1.12],
    [ball, 0xdad2bd, 0, 0.78, 0.3, 0.58, 0.5, 0.56],
    [ball, 0xc4baa1, 0, 0.7, -0.36, 0.6, 0.55, 0.5],
    // L'avant regarde vers -z, comme les véhicules.
    [ball, wool, 0, 0.86, -0.56, 0.34, 0.36, 0.4, 0.5],
    [ball, face, 0, 0.9, -0.78, 0.21, 0.24, 0.42, 0.45],
    [ball, wool, 0, 0.72, 0.62, 0.13, 0.28, 0.13],
  ]
  for (const side of [-1, 1]) {
    parts.push([ball, face, side * 0.16, 0.95, -0.66, 0.2, 0.07, 0.1, 0, side * 0.35])
    for (const z of [-0.33, 0.35]) parts.push([leg, face, side * 0.17, 0.21, z, 0.1, 0.42, 0.1])
  }
  return build(parts)
}

function flock(scene, terrain) {
  const sites = roadSites(terrain).filter((p) => p.kind === 'herd')
  if (!sites.length) return () => {}
  const mesh = new T.InstancedMesh(sheepShape(), new T.MeshLambertMaterial({ vertexColors: true }), SHEEP)
  mesh.name = 'Troupeau'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  const rand = rng(905)
  const animals = Array.from({ length: SHEEP }, (_, i) => ({
    side: (rand() - 0.5) * 9,
    along: ((i + 0.5) / SHEEP - 0.5) * 13 + rand() * 0.8,
    size: 0.86 + rand() * 0.3,
    turn: rand() * 6.28,
    phase: rand() * 6.28,
    u: 0,
    w: 0,
    yaw: 0,
  }))
  const tint = new T.Color()
  animals.forEach((a, i) => mesh.setColorAt(i, tint.setHSL(0.1, 0.1, 0.8 + 0.2 * rand())))
  let current, lane

  // Pré de l'ouest à l'aller, chaussée à l'arrivée du char, pré de l'est ensuite.
  function goal(s, site, a, i) {
    const active = s.road?.active?.site === site.id ? s.road.active : undefined
    const met = s.road?.seen[site.id + 's']
    if (met && met !== 'avoided') return { u: HERD_MEADOW + a.side, w: a.along, run: met === 'scattered' }
    const back = s.road && s.goal.z > s.z
    if (active?.panic)
      return { u: (i % 2 ? 1 : -1) * (HERD_MEADOW - 3) + a.side, w: a.along * 1.5, run: true }
    if (active) {
      const start = a.side * 0.75 - 0.5
      const u = start + (HERD_MEADOW + a.side - start) * Math.min(1, active.time / HERD_SECONDS)
      // Dégager toute la chaussée au moment où la route est annoncée libre.
      return { u, w: a.along, run: false }
    }
    return back || met
      ? { u: a.side * 0.75 - 0.5, w: a.along, run: false }
      : { u: a.side - HERD_MEADOW, w: a.along, run: false }
  }

  return (s, camera, dt, indoors) => {
    const site = indoors ? undefined : sites.find((p) => Math.abs(p.z - camera.position.z) < RANGE)
    mesh.visible = !!site
    if (!site) return (current = undefined)
    const bis = !!terrain.branchAt(site.z) && !!(terrain.branchAt(s.z) ? s.branchActive : s.branch)
    const jump = current !== site || lane !== bis
    current = site
    lane = bis
    animals.forEach((a, i) => {
      const to = goal(s, site, a, i)
      const du = to.u - a.u,
        dw = to.w - a.w
      const left = Math.hypot(du, dw)
      const reach = jump || left > 45 ? left : Math.min(left, (to.run ? 7 : 2.6) * dt)
      if (left > 0.01) {
        a.u += (du / left) * reach
        a.w += (dw / left) * reach
      }
      const moving = !jump && left > 0.06
      const p = roadside(terrain, site, bis, a.w, a.u)
      // Un mouton en marche regarde devant lui, un mouton à l'arrêt garde sa pose.
      const heading = moving ? Math.atan2(du, dw) + Math.PI + p.yaw : a.turn
      const turn = Math.atan2(Math.sin(heading - a.yaw), Math.cos(heading - a.yaw))
      a.yaw += jump ? turn : turn * Math.min(1, dt * 5)
      const gait = moving ? Math.abs(Math.sin(s.time * (to.run ? 17 : 9) + a.phase)) : 0
      const graze = moving ? 0 : 0.05 * Math.sin(s.time * 0.7 + a.phase)
      dummy.position.set(p.x, p.y + gait * (to.run ? 0.16 : 0.05), p.z)
      dummy.rotation.set(graze, a.yaw, 0, 'YXZ')
      dummy.scale.setScalar(a.size)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}

// Oiseaux posés près d'un lieu-dit. Ils s'envolent au passage du char.
function birds(scene, terrain) {
  const perches = terrain.places.filter((p) => ['foin', 'ruine', 'croix', 'coupe', 'barque'].includes(p.kind))
  const wing = new T.BufferGeometry()
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, -0.16, 0, 0, 0.16, 0.5, 0, 0.1, 0, 0, -0.3, 0, 0.05, 0, 0, 0, 0.3],
      3,
    ),
  )
  wing.computeVertexNormals()
  const material = new T.MeshLambertMaterial({ color: 0x2b2a2c, side: T.DoubleSide })
  const mesh = new T.InstancedMesh(wing, material, BIRDS * 2)
  mesh.name = 'Oiseaux'
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  const rand = rng(77)
  const flight = Array.from({ length: BIRDS }, () => ({
    x: (rand() - 0.5) * 8,
    z: (rand() - 0.5) * 8,
    delay: rand() * 0.9,
    climb: 2.6 + rand() * 1.6,
    veer: (rand() - 0.5) * 0.9,
    beat: 13 + rand() * 5,
  }))
  let place, left
  return (s, camera, indoors) => {
    const near = indoors ? undefined : perches.find((p) => Math.abs(p.z - s.z) < 260)
    if (near !== place) {
      place = near
      left = undefined
    }
    // Pas de vol sous une forte pluie ni en pleine nuit.
    const { night } = lightCycle(s)
    mesh.visible = !!place && s.weather !== 'rain' && night < 0.5
    if (!mesh.visible) return
    if (left !== undefined && s.time < left) left = undefined
    if (left === undefined && Math.abs(s.speed) > 2 && Math.hypot(place.x - s.x, place.z - s.z) < 52)
      left = s.time
    const ground = placeLevel(place, terrain)
    flight.forEach((b, i) => {
      const t = left === undefined ? 0 : Math.max(0, s.time - left - b.delay)
      const away = place.yaw + (place.side > 0 ? 0 : Math.PI) + b.veer
      const far = 9 * t
      const gone = t > 14
      const flap = t ? Math.sin(s.time * b.beat + i) * 0.85 : 1.25
      for (const side of [0, 1]) {
        dummy.position.set(
          place.x + b.x + Math.cos(away) * far,
          ground + 0.3 + b.climb * t,
          place.z + b.z - Math.sin(away) * far,
        )
        dummy.rotation.set(0, away - Math.PI / 2, side ? -flap : flap, 'YXZ')
        dummy.scale.set(side ? -1 : 1, 1, 1).multiplyScalar(gone ? 0 : 1)
        dummy.updateMatrix()
        mesh.setMatrixAt(i * 2 + side, dummy.matrix)
      }
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}

function windmills(scene, terrain) {
  const mills = terrain.places.filter((p) => p.kind === 'eolienne')
  if (!mills.length) return () => {}
  const blade = new T.BoxGeometry(1, 1, 1)
  const geometry = build(
    Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6
      return [blade, 0xc8c3b4, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0, 1.15, 0.34, 0.04, 0.35, a]
    }),
  )
  const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }), mills.length)
  mesh.name = 'Roues d’éolienne'
  mesh.castShadow = true
  scene.add(mesh)
  let angle = 0
  return (s, dt) => {
    // Le vent forcit avec la pluie.
    angle = (angle + dt * (s.weather === 'rain' ? 4.2 : 1.7)) % (Math.PI * 2)
    mills.forEach((p, i) => {
      dummy.position.set(
        p.x - 0.5 * Math.sin(p.yaw),
        placeLevel(p, terrain) + 9.1,
        p.z - 0.5 * Math.cos(p.yaw),
      )
      dummy.rotation.set(0, p.yaw, angle + i, 'YXZ')
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}

// Mât clair et grand fanion. Sa couleur dépend de la route devant le char.
function flags(scene, terrain) {
  const posts = watchPosts(terrain)
  if (!posts.length) return () => {}
  const pole = new T.InstancedMesh(
    new T.CylinderGeometry(0.09, 0.13, 6.2, 7),
    new T.MeshLambertMaterial({ color: 0xe6e1cf }),
    posts.length,
  )
  pole.name = 'Mâts de veille'
  pole.castShadow = true
  posts.forEach((p, i) => pole.setMatrixAt(i, dummy.matrix.makeTranslation(p.x, p.y + 2.8, p.z)))
  scene.add(pole)
  const shape = new T.PlaneGeometry(CLOTH, 2, 12, 1).translate(CLOTH / 2, 0, 0)
  const rest = shape.attributes.position.array.slice()
  const cloth = new T.Mesh(shape, new T.MeshLambertMaterial({ side: T.DoubleSide, emissiveIntensity: 0.4 }))
  cloth.name = 'Fanion de veille'
  cloth.castShadow = true
  scene.add(cloth)
  return (s, camera, indoors) => {
    const post =
      !indoors && s.road
        ? posts.reduce((a, b) => (Math.abs(a.at - s.z) < Math.abs(b.at - s.z) ? a : b))
        : undefined
    pole.visible = !!s.road && !indoors
    cloth.visible = !!post && Math.abs(post.at - s.z) < RANGE
    if (!cloth.visible) return
    const color = signals(s, terrain) ? 0xf07a1a : 0x2f9a4c
    cloth.material.color.setHex(color)
    cloth.material.emissive.setHex(color)
    cloth.position.set(post.x, post.y + 4.7, post.z)
    // La toile reste face à la route, quel que soit le sens de passage.
    cloth.rotation.y = post.yaw + 0.35
    const wave = shape.attributes.position
    for (let i = 0; i < wave.count; i++) {
      const x = rest[3 * i]
      wave.setZ(i, 0.14 * x * Math.sin(x * 3.1 - s.time * 6.5))
      wave.setY(i, rest[3 * i + 1] * (1 - 0.3 * (x / CLOTH)) + 0.05 * x * Math.sin(s.time * 4 + x))
    }
    wave.needsUpdate = true
    shape.computeVertexNormals()
  }
}

export function worldLife(scene, terrain) {
  const updateFlock = flock(scene, terrain)
  const updateBirds = birds(scene, terrain)
  const updateMills = windmills(scene, terrain)
  const updateFlags = flags(scene, terrain)
  return (s, camera, dt, indoors) => {
    updateFlock(s, camera, dt, indoors)
    updateBirds(s, camera, indoors)
    updateMills(s, dt)
    updateFlags(s, camera, indoors)
  }
}
