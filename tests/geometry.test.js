import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createTank } from '../src/tank.js'
import { aimAt, createSim } from '../src/sim.js'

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
  return { scene, state, update, camera }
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
