import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Scene } from 'three'
import { MAPS, terrainFor } from '../src/terrain.js'
import { landscape } from '../src/world-land.js'
import { weather } from '../src/world-weather.js'
import { tracks } from '../src/world-traces.js'
import { Suspension } from '../src/suspension.js'

// The geometry and visibility tests need the texture constructors but no GPU.
function withCanvas(t) {
  function noop() {}
  const ctx = {
    beginPath: noop,
    fillRect: noop,
    clearRect: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: noop,
  }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    delete globalThis.document
  })
}

for (const { id } of MAPS) {
  const region = terrainFor(id)
  const { height, branch, roadX } = region
  test(id + ' • relief, profils des deux pistes et réutilisation de la grille', (t) => {
    withCanvas(t)
    for (const low of [false, true]) {
      const scene = new Scene()
      const camera = new PerspectiveCamera()
      const mid = (branch.start + branch.end) / 2
      camera.position.set(branch.xAt(mid), 32, mid)
      let samples = 0
      const draw = landscape(scene, low, {}, null, {
        ...region,
        height(...args) {
          samples++
          return height(...args)
        },
      })
      draw(camera, 0.03, 'clear')
      const ground = scene.getObjectByName('Terrain ' + id)
      const { position, normal, uv } = ground.geometry.attributes
      assert.equal(samples, position.count)
      for (let k = 0; k < position.count; k++) {
        const x = position.getX(k),
          z = position.getZ(k)
        assert.ok(Math.abs(position.getY(k) - height(x, z)) < 0.0001)
        assert.ok(Math.abs(uv.getX(k) - (x - roadX(z))) < 0.0001)
        assert.ok(Math.abs(uv.getY(k) - (x - branch.xAt(z))) < 0.0001)
        assert.ok(normal.getY(k) > 0)
      }
      const water = scene.getObjectByName('Canaux de l’estuaire')
      assert.equal(!!water, id === 'delta')
      if (water) {
        assert.equal(water.geometry, ground.geometry)
        assert.equal(water.material.uniforms.level.value, region.waterLevel)
        assert.ok(water.visible)
      }
      draw(camera, 0.05, 'rain')
      assert.equal(samples, position.count)
      if (water) {
        assert.equal(water.material.uniforms.weather.value, 1)
        assert.equal(water.material.uniforms.clock.value, 0.08)
      }
      const knownZ = new Set(Array.from({ length: position.count }, (_, k) => position.getZ(k)))
      camera.position.z += 24
      draw(camera, 0.05, 'rain', true)
      assert.ok(!ground.visible && !water?.visible)
      assert.equal(samples, position.count)
      draw(camera, 0.05, 'clear')
      assert.ok(ground.visible && (!water || water.visible))
      // Le décalage se fait seulement selon Z. Chaque ligne commune
      // doit être réutilisée et chaque nouvelle altitude calculée une fois.
      let fresh = 0
      for (let k = 0; k < position.count; k++) {
        const x = position.getX(k)
        const z = position.getZ(k)
        if (!knownZ.has(z)) fresh++
        assert.equal(position.getY(k), Math.fround(height(x, z)))
      }
      assert.ok(fresh > 0 && fresh < position.count)
      assert.equal(samples, position.count + fresh)
    }
  })

  test(id + ' • précipitations locales et arrêt de la météo', () => {
    const scene = new Scene()
    const draw = weather(scene, true, region)
    const s = { x: 0, y: 0, z: 700, yaw: 0, time: 2 }
    draw({ ...s, weather: 'clear' })
    assert.equal(scene.children.length, 0)
    draw({ ...s, weather: 'rain' })
    const rain = scene.children[0]
    assert.ok(id === 'cimes' ? rain.isPoints : rain.isLineSegments)
    assert.ok(rain.visible)
    draw({ ...s, weather: 'clear' })
    assert.equal(rain.visible, false)
    draw({ ...s, weather: 'rain' })
    assert.equal(scene.children.length, 1)
    assert.ok(rain.visible)
  })
}

test('delta • aucune empreinte dans l’eau ni après rembobinage', (t) => {
  withCanvas(t)
  const scene = new Scene()
  const region = terrainFor('delta')
  const draw = tracks(scene, true, region)
  const { drawRange } = scene.children[0].geometry
  const tank = { x: 643, z: 62, yaw: 0, time: 1 }
  assert.ok(region.water(tank.x, tank.z))
  draw(tank)
  draw({ ...tank, z: 63, time: 2 })
  assert.equal(drawRange.count, 0)
  draw({ ...tank, x: 0, z: 753, time: 3 })
  draw({ ...tank, x: 0, z: 752, time: 4 })
  assert.equal(drawRange.count, 12)
  draw({ ...tank, time: 0 })
  assert.equal(drawRange.count, 0)
})

test('la vue aérienne conserve les ombres du sujet puis rétablit la précision du cockpit', (t) => {
  withCanvas(t)
  const scene = new Scene()
  const camera = new PerspectiveCamera()
  const terrain = terrainFor()
  const draw = landscape(scene, false, {}, null, terrain)
  const sun = scene.children.find((item) => item.isDirectionalLight)
  const vehicle = { x: 25, y: terrain.height(25, 577), z: 577 }
  camera.position.copy(vehicle).addScalar(3)
  draw(camera, 0.02, 'clear', false, vehicle)
  const original = sun.shadow.camera.projectionMatrix.clone()
  assert.equal(sun.shadow.camera.right, 36)
  assert.ok(sun.target.position.equals(camera.position))
  camera.position.z += 72
  draw(camera, 0.02, 'clear', false, vehicle)
  assert.equal(sun.shadow.camera.right, 75)
  assert.ok(sun.target.position.equals(vehicle))
  assert.ok(!sun.shadow.camera.projectionMatrix.equals(original))
  camera.position.z -= 72
  draw(camera, 0.02, 'clear', false, vehicle)
  assert.ok(sun.target.position.equals(camera.position))
  assert.ok(sun.shadow.camera.projectionMatrix.equals(original))
})

test('empreintes • quatre maillons par motif, pivot et marche arrière à longue distance', (t) => {
  withCanvas(t)
  const scene = new Scene()
  const draw = tracks(scene, true, terrainFor('orne'))
  const uv = scene.children[0].geometry.attributes.uv
  const d = 4 * new Suspension().pitch
  const sample = (time, yaw, z, left, right) =>
    draw({ time, yaw, x: 0, z, trackLeft: left + 41879.111, trackRight: right + 41879.111 })
  sample(0, 0, 750, 0, 0)
  sample(1, 0, 750 - d, d, d)
  sample(2, 0, 750, 0, 0)
  sample(3, 0.45, 750, d, -d)
  const repeat = (i) => uv.getY(i * 4 + 2) - uv.getY(i * 4)
  for (const [i, expected] of [1, 1, -1, -1, 1, -1].entries()) {
    assert.ok(Math.abs(repeat(i) - expected) < 1e-6)
    assert.ok(Math.abs(uv.getY(i * 4)) < 1)
  }
})
