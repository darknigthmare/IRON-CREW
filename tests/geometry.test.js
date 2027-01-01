import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createTank } from '../src/tank.js'
import { aimAt, createSim, step } from '../src/sim.js'

// Les géométries, matrices et caméras restent celles de Three.js. Seule la
// peinture des textures est neutralisée ici, hors navigateur et sans WebGL.
function fixture() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(73, 16 / 9, 0.022, 2400)
  const brushes = new Proxy({}, { get: () => () => brushes })
  const original = globalThis.document
  let tank
  try {
    globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
    tank = createTank(scene)
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
  const state = createSim()
  function update(role, view = {}) {
    tank.update(state, role, { yaw: 0, pitch: 0, optic: false, ...view }, 1 / 60, camera)
    camera.updateMatrixWorld()
    return camera.position.clone()
  }
  return { scene, state, update, camera, tank }
}

test('quatre sièges distincts, châssis indépendant de la tourelle et caméra libre à pied', () => {
  const { scene, state, update, camera } = fixture()
  const driver = update('driver')
  const commander = update('commander')
  const gunner = update('gunner')
  const loader = update('loader')
  assert.ok(driver.y < gunner.y && driver.z < gunner.z)
  assert.ok(gunner.y < commander.y && gunner.z < commander.z)
  assert.ok(loader.x < state.x && gunner.x > state.x)
  state.turret = Math.PI / 2
  assert.ok(gunner.distanceTo(update('gunner')) > 1)
  assert.ok(driver.distanceTo(update('driver')) < 1e-10)
  camera.position.set(6, 1.7, -3)
  camera.rotation.set(0.1, -0.4, 0)
  const orientation = camera.quaternion.clone()
  assert.deepEqual(update('outside', { vacant: 'driver' }), new THREE.Vector3(6, 1.7, -3))
  assert.ok(camera.quaternion.equals(orientation))
  scene.updateMatrixWorld()
  scene.traverse((object) => assert.ok(object.matrixWorld.elements.every(Number.isFinite)))
})

test('le chef se lève et redescend avec l’ouverture de la trappe', () => {
  const { state, update } = fixture()
  const closed = update('commander')
  let previous = closed.y
  for (let i = 0; i < 60; i++) {
    state.hatch = i / 59
    const eye = update('commander')
    assert.ok(eye.y >= previous)
    previous = eye.y
  }
  assert.ok(previous > closed.y + 0.6)
  state.hatch = 0
  assert.deepEqual(update('commander'), closed)
})

test('l’axe de l’optique reste aligné avec la simulation sur 96 poses inclinées', () => {
  const { state, update, camera } = fixture()
  for (let i = 0; i < 96; i++) {
    const target = { x: 66 * Math.sin(i), z: state.z - 113 * Math.cos(i), y: 1.65 }
    state.pitch = Math.sin(i) * 0.27
    state.roll = Math.cos(i) * 0.21
    state.yaw = i * 0.649
    const { turn, lift } = aimAt(state, target)
    state.turret += turn
    state.elevation += lift
    update('gunner', { optic: true })
    const p = new THREE.Vector3(target.x, target.y + 2, target.z).project(camera)
    assert.ok(Math.hypot(p.x, p.y) < 1e-10 && p.z > -1 && p.z < 1, 'pose ' + i)
  }
})

test('les trois livrées changent la peinture et préservent les composants du véhicule', () => {
  const { scene, state, update } = fixture()
  const paints = new Set()
  const steel = new Set()
  const consoles = new Set()
  for (const livery of ['olive', 'ardoise', 'sable']) {
    state.livery = livery
    update('outside')
    scene.traverse((object) => {
      if (object.material?.name === 'Peinture du blindage') paints.add(object.material.color.getHex())
      if (object.material?.name === 'Acier patiné') steel.add(object.material.color.getHex())
      if (object.userData.console) consoles.add(object.userData.console)
    })
  }
  assert.equal(paints.size, 3)
  assert.equal(steel.size, 1)
  assert.deepEqual([...consoles].sort(), ['commander', 'driver', 'gunner', 'loader'])
})

test('chenilles solidaires en ligne droite, en sens inverse au pivot et immobiles au repos', () => {
  const { scene, state, update } = fixture()
  const tracks = scene.getObjectByName('Chenilles')
  const shoes = tracks.children[0]
  assert.ok(shoes.isInstancedMesh)
  function read() {
    update('outside')
    // Un patin à mi-longueur du brin au sol sur chaque chenille.
    return [8, shoes.count / 2 + 8].map((i) => {
      const matrix = new THREE.Matrix4()
      shoes.getMatrixAt(i, matrix)
      return matrix.elements[14]
    })
  }
  const rest = read()
  assert.deepEqual(read(), rest)
  state.engine = true
  state.speed = 3
  step(state, { driver: { drive: 1 } }, 1 / 60)
  // Neutraliser le roulis de caisse pour comparer deux rubans de même forme.
  state.roll = 0
  const straight = read()
  assert.deepEqual(read(), straight, 'photo figée à vitesse non nulle')
  assert.ok(straight[0] > rest[0] && straight[0] === straight[1])
  state.speed = 0
  state.steering = 1
  step(state, { driver: { steer: 1 } }, 1 / 30)
  const pivot = read()
  assert.ok(pivot[0] > straight[0] && pivot[1] < straight[1])
  update('driver')
  assert.equal(tracks.visible, false)
  assert.deepEqual(read(), pivot)
})

test('le 04 A substitue le mécanisme au chargeur sans reconstruire la scène', () => {
  const { scene, state, update } = fixture()
  const actor = scene.getObjectByName('loader')
  const sensor = scene.getObjectByName('Bloc optique 04 A')
  const arm = scene.getObjectByName('Berceau de transfert')
  const drum = scene.getObjectByName('Barillet')
  function visibleMeshes() {
    const meshes = new Set()
    scene.traverseVisible((object) => meshes.add(object))
    return meshes
  }
  update('gunner')
  const manual = visibleMeshes()
  assert.ok(manual.has(actor) && !manual.has(arm) && !manual.has(sensor))
  state.vehicle = 'belierA'
  state.carried = 'HE'
  state.round = ''
  state.shots = 1
  state.loading = 0.001
  update('gunner')
  const automatic = visibleMeshes()
  assert.ok(!automatic.has(actor) && automatic.has(arm) && automatic.has(sensor))
  for (const obj of automatic) assert.notEqual(obj.userData.console, 'loader')
  const start = arm.position.clone()
  const angle = drum.rotation.z
  for (let i = 1; i < 90; i++) {
    state.loading = i / 100
    update('gunner')
    assert.ok(arm.position.toArray().every(Number.isFinite))
  }
  assert.ok(start.distanceTo(arm.position) > 1)
  assert.ok(Math.abs(drum.rotation.z - angle) > 1)
  state.vehicle = 'belier'
  state.loading = 0
  state.carried = ''
  update('gunner')
  const restored = visibleMeshes()
  assert.ok(restored.has(actor) && !restored.has(arm) && !restored.has(sensor))
})

test('le centre des quatre sabords reste dégagé pour les deux variantes', () => {
  const { scene, camera, update, state } = fixture()
  const ray = new THREE.Raycaster()
  for (const vehicle of ['belier', 'belierA']) {
    state.vehicle = vehicle
    for (const role of ['driver', 'commander', 'gunner', 'loader']) {
      if (vehicle === 'belierA' && role === 'loader') continue
      update(role)
      scene.updateMatrixWorld()
      ray.setFromCamera({ x: 0, y: 0 }, camera)
      const opaque = []
      scene.traverseVisible((obj) => {
        if (obj.isMesh && !obj.material.transparent) opaque.push(obj)
      })
      const hits = ray.intersectObjects(opaque, false)
      assert.equal(hits.length, 0, vehicle + ' • ' + role)
    }
  }
})

test('puits conducteur fermé et panier dégagé jusqu’aux repose-pieds sur un tour complet', () => {
  const { scene, state, update } = fixture()
  const hull = scene.getObjectByName('VBC Bélier 04')
  const basket = scene.getObjectByName('Panier de tourelle')
  const turret = basket.parent
  const plates = [...hull.children, ...turret.children].filter((obj) => obj.isMesh)
  const deck = []
  basket.traverse((obj) => {
    if (obj.isMesh) deck.push(obj)
  })
  const ray = new THREE.Raycaster()
  function top(frame, x, y, z, surfaces) {
    ray.set(
      frame.localToWorld(new THREE.Vector3(x, y, z)),
      new THREE.Vector3(0, -1, 0).transformDirection(frame.matrixWorld),
    )
    const [hit] = ray.intersectObjects(surfaces, false)
    assert.ok(hit, 'aucune plaque sous les pieds en ' + [x, y, z])
    return y - hit.distance
  }
  update('driver')
  scene.updateMatrixWorld()
  for (const x of [-0.54, -0.139, 0, 0.139, 0.54]) {
    for (const z of [-3.16, -2.84, -2.33, -2.14]) {
      const footwell = top(hull, x, 1.04, z, plates)
      assert.ok(footwell >= 0.429 && footwell <= 0.441, 'plancher à ' + footwell)
    }
  }
  for (let i = 0; i < 12; i++) {
    state.turret = (i * Math.PI) / 6
    update('gunner')
    scene.updateMatrixWorld()
    const edge = top(turret, 1.355, 1.49, 0, plates)
    assert.ok(Math.abs(edge - 1.022) < 1e-5, 'fond de couronne à ' + edge)
    for (const k of [-1, 1]) {
      const chassis = top(turret, k * 0.55, 1.87, -0.905, plates)
      assert.ok(Math.abs(chassis - 1.008) < 1e-5, 'passage de la couronne obstrué à ' + chassis)
      const floor = top(turret, k * 0.55, 1.61, -0.905, deck)
      assert.ok(Math.abs(floor - (k > 0 ? 1.21 : 1.16)) < 0.01, 'appui à ' + floor)
    }
  }
})

test('photo • orbite solidaire du châssis et mains au braquage enregistré après un saut de replay', () => {
  const { tank, state, update, scene } = fixture()
  state.steering = 0.73
  const hand = scene.getObjectByName('driver').getObjectByName('Gant gauche')
  const rotation = 0.78
  state.turret = rotation
  update('driver')
  scene.updateMatrixWorld()
  const pose = hand.matrixWorld.clone()
  for (const yaw of [1, 2.4, Math.PI, -Math.PI, -1, 0]) {
    state.yaw = yaw
    update('driver')
    scene.updateMatrixWorld()
    const { heading, lead } = tank.orbit(state, rotation)
    assert.equal(lead, 0)
    const dir = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading))
    dir.applyQuaternion(tank.root.quaternion.clone().invert())
    assert.ok(dir.distanceTo(new THREE.Vector3(Math.sin(rotation), 0, -Math.cos(rotation))) < 1e-8)
  }
  assert.ok(pose.equals(hand.matrixWorld))
  state.steering = 0
  update('driver')
  scene.updateMatrixWorld()
  assert.ok(!pose.equals(hand.matrixWorld))
})
