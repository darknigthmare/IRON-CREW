import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { metering, photometry } from '../src/photometry.js'
import { pipeline } from '../src/render.js'
import { serviceLighting } from '../src/cabin-light.js'
import { createTank } from '../src/tank.js'
import { createSim, rolesFor } from '../src/sim.js'

test('l’iris respecte la météo, la sortie du chef et la visée', () => {
  const shot = (weather, hatch = 0, role = 'commander', view = {}) => metering({ weather, hatch }, role, view)
  assert.ok(shot('dusk').key < shot('rain').key)
  assert.ok(shot('rain').key < shot('clear').key)
  assert.ok(shot('clear').limit > shot('clear', 0.6).limit)
  assert.ok(shot('clear', 0.6).limit > shot('clear', 1).limit)
  assert.deepEqual(shot('clear', 1), shot('clear', 0, 'outside'))
  assert.deepEqual(shot('clear', 1), shot('clear', 0, 'gunner', { optic: true }))
  assert.equal(shot('clear', 0, 'driver', { ev: 1 }).gain, 2)
  assert.equal(shot('clear', 0, 'driver', { ev: -40 }).gain, 2 ** -1.5)
})

test('mesure HDR adaptative, remise à zéro sur coupure, alternance et libération des trois cibles', () => {
  const meter = photometry(new T.Texture())
  const targets = new Set(),
    disposed = new Set()
  let target, timing
  const renderer = {
    setRenderTarget(texture) {
      target = texture
      if (targets.has(texture)) return
      targets.add(texture)
      texture.addEventListener('dispose', () => disposed.add(texture))
    },
    render(mesh) {
      const uniforms = mesh.material.uniforms
      if (uniforms.elapsed) {
        timing = uniforms.elapsed.value
        assert.notEqual(uniforms.previous.value, target.texture)
      }
    },
  }
  function frame(time, role = 'gunner', view = {}, width = 961) {
    const s = { time, hatch: 0 }
    const ev = meter.measure(renderer, width, 501, s, role, view, 0.02, metering(s, role, view))
    assert.equal(ev.image.width, 1)
    assert.equal(ev.image.height, 1)
    return timing
  }
  assert.equal(frame(0), -1)
  assert.equal(meter.glow.image.width, 241)
  assert.equal(meter.glow.image.height, 126)
  assert.equal(frame(0.02), 0.02)
  assert.equal(frame(0.04, 'gunner', {}, 640), 0.02)
  assert.equal(meter.glow.image.width, 160)
  assert.equal(frame(0.08, 'gunner', { optic: true }), -1)
  assert.equal(frame(0.11, 'driver'), -1)
  assert.equal(frame(0.1, 'driver'), -1)
  assert.equal(frame(3.1, 'driver'), -1)
  assert.equal(frame(3.1, 'driver', { orbit: {} }), -1)
  meter.reset()
  assert.equal(frame(3.2, 'driver'), -1)
  assert.equal(targets.size, 3)
  disposed.clear()
  meter.dispose()
  assert.deepEqual(disposed, targets)
})

test('sans extension flottante, le rendu direct reste indépendant de la photométrie', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  let frames = 0
  const renderer = {
    domElement: { dataset: {} },
    extensions: { has: () => false },
    render(world, eye) {
      assert.equal(scene, world)
      assert.equal(camera, eye)
      frames++
    },
  }
  const post = pipeline(renderer, scene, camera, { low: false, cinematic: true })
  post.render({ x: 0, z: 810 })
  post.restore()
  post.render({ x: 0, z: 0 }, 'driver', { ev: 1 })
  assert.equal(frames, 2)
  assert.equal(renderer.domElement.dataset.metering, 'off')
  assert.equal(scene.environment, null)
  post.dispose()
})

test('les plafonniers signalent la panne, suivent la tourelle et restent visibles en mode économique', () => {
  const hull = new T.Group()
  const pane = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial())
  pane.position.set(1, 2, 0)
  pane.rotation.x = Math.PI / 2
  pane.userData.ceiling = 'gunner'
  hull.add(pane)
  const lamp = new T.PointLight()
  const light = serviceLighting(hull, lamp)
  light({ engine: true }, 'gunner', true)
  const normal = lamp.color.g
  assert.ok(lamp.intensity > 0)
  assert.ok(lamp.position.distanceTo(new T.Vector3(1, 1.926, 0)) < 1e-6)
  hull.rotation.y = Math.PI / 2
  light({ incident: true, repair: 0 }, 'gunner', true)
  const warning = lamp.color.g
  assert.ok(warning < normal)
  assert.ok(lamp.position.distanceTo(new T.Vector3(0, 1.926, -1)) < 1e-6)
  light({ incident: true, repair: 0.6 }, 'gunner', true)
  assert.ok(lamp.color.g > warning && lamp.color.g < normal)
  light({ engine: true }, 'outside', false)
  assert.equal(lamp.intensity, 0)
  const economy = serviceLighting(hull, null)
  economy({ incident: true }, 'gunner', true)
  assert.ok(pane.material.color.r > pane.material.color.g * 2)
})

test('les arcs de portrait restent dégagés en dévers et pendant la sortie du chef', () => {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(49, 16 / 9, 0.022, 2400)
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
  const state = { ...createSim(), time: 1, yaw: 0.42, turret: 0.4, pitch: 0.1, roll: -0.08 }
  const ray = new T.Raycaster()
  for (const role of rolesFor(state.vehicle)) {
    for (const hatch of role === 'commander' ? [0, 0.65, 1] : [0]) {
      for (const yaw of [-0.44, 0.44])
        for (const pitch of [-0.16, 0.23]) {
          tank.update({ ...state, hatch }, role, { yaw, pitch, stable: true, portrait: true }, 1 / 60, camera)
          scene.updateMatrixWorld()
          camera.updateMatrixWorld()
          const meshes = []
          scene.traverseVisible((mesh) => {
            if (mesh.isMesh && !mesh.material.transparent) meshes.push(mesh)
          })
          const member = scene.getObjectByName('crew-' + role)
          ray.setFromCamera({ x: 0, y: 0 }, camera)
          ray.far = 0.65
          const first = ray.intersectObjects(meshes, false)[0]
          assert.ok(first && member.getObjectById(first.object.id), role)
          ray.far = 0.055
          for (const x of [-0.9, 0.9])
            for (const y of [-0.9, 0.9]) {
              ray.setFromCamera({ x, y }, camera)
              assert.equal(ray.intersectObjects(meshes, false).length, 0, role)
            }
        }
    }
  }
})
