import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { metering } from '../src/photometry.js'
import { lightCycle, lightDirection, shedCover } from '../src/sky-cycle.js'
import { stabilizeShadow } from '../src/world-shadow.js'
import { dippedBeam, weather } from '../src/world-weather.js'
import { serviceLighting } from '../src/cabin-light.js'

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' ≠ ' + y)

test('Éclairage • la neige nocturne garde ses précipitations et le crépuscule ne compte jamais deux fois', () => {
  const change = { departureWeather: 'rain', weather: 'dusk', skyStart: 30 }
  for (const time of [15, 30, 31, 75, 119, 120, 150]) {
    const s = { ...change, time }
    const { day, overcast, dusk, night, rain } = lightCycle(s)
    near(day + overcast + dusk + night, 1)
    near(rain, overcast)
    const n = lightCycle({ ...s, night: true })
    assert.deepEqual(n, { day: 0, overcast: 0, dusk: 0, night: 1, rain })
    assert.deepEqual(n, lightCycle({ ...s, trial: { weather: 'night' } }))
  }
  assert.equal(lightCycle({ ...change, time: 75 }).rain, 0.5)
  assert.equal(lightCycle({ ...change, time: 120 }).rain, 0)
  assert.equal(lightCycle({ ...change, time: 30 }).rain, 1)
})

test('Éclairage • la direction est unitaire et la hauteur du soleil varie avec le terrain et l’heure', () => {
  const direction = (region, weather, night = false) =>
    lightDirection(new T.Vector3(), region, lightCycle({ weather, night }))
  const midday = direction('orne', 'clear')
  const twilight = direction('orne', 'dusk')
  const moon = direction('orne', 'rain', true)
  for (const d of [midday, twilight, moon]) {
    near(d.length(), 1)
    near(d.x / d.z, midday.x / midday.z)
    assert.ok(d.y > 0)
  }
  assert.ok(twilight.y < moon.y && moon.y < midday.y)
  assert.ok(direction('cimes', 'clear').y > midday.y)
  assert.ok(direction('delta', 'clear').y < midday.y)
  assert.equal(shedCover(0, 821), 1)
  assert.equal(shedCover(0, 795), 0)
  assert.equal(shedCover(15, 821), 0)
  near(shedCover(0, 806.5), 0.5)
})

test('Éclairage • la mesure traverse le changement de temps, la trappe et les jumelles', () => {
  const change = { departureWeather: 'clear', weather: 'rain', skyStart: 50 }
  const sample = (time) => 2 ** metering({ ...change, time }, 'outside', {}).key
  near(sample(95), (sample(50) + sample(140)) / 2)
  const open = metering({ hatch: 1 }, 'commander', {})
  const closed = metering({ hatch: 0 }, 'commander', {})
  const middle = metering({ hatch: 0.63 }, 'commander', {})
  assert.ok(closed.key < middle.key && middle.key < open.key)
  assert.ok(closed.limit > open.limit)
  assert.deepEqual(open, metering({}, 'commander', { optic: true }))
  assert.deepEqual(open, metering({}, 'outside', {}))
  assert.ok(metering({ night: true }, 'outside', {}).key < closed.key)
})

test('Éclairage • un déplacement inférieur au demi-texel ne décale pas la projection de l’ombre', () => {
  const source = new T.DirectionalLight()
  source.shadow.mapSize.set(1024, 1024)
  const camera = source.shadow.camera
  Object.assign(camera, { left: -36, right: 36, top: 36, bottom: -36 })
  const direction = lightDirection(new T.Vector3(), 'orne', lightCycle({ weather: 'clear' }))
  const lateral = new T.Vector3().crossVectors(camera.up, direction).normalize()
  const vertical = new T.Vector3().crossVectors(direction, lateral)
  const projection = (x, y) => {
    source.target.position
      .copy(lateral)
      .multiplyScalar((x * 72) / 1024)
      .addScaledVector(vertical, (y * 72) / 1024)
    source.position.copy(source.target.position).addScaledVector(direction, 120)
    source.target.updateMatrixWorld()
    source.updateMatrixWorld()
    stabilizeShadow(source, direction)
    source.shadow.updateMatrices(source)
    return new T.Vector3(10, 4, 0).project(camera).multiplyScalar(512)
  }
  const anchor = projection(0, 0)
  const small = projection(0.39, -0.45)
  near(small.x, anchor.x)
  near(small.y, anchor.y)
  const across = projection(0.72, -0.65)
  near(across.x - anchor.x, -1)
  near(across.y - anchor.y, 1)
})

test('Éclairage • faisceau coupé vers le haut, lentilles jumelées et feux de freinage sur la caisse', (t) => {
  assert.ok(dippedBeam(0, 0) > 0.88)
  assert.equal(dippedBeam(0, 0.25), 0)
  assert.ok(dippedBeam(0, -0.25) > 0)
  near(dippedBeam(0.35, 0), dippedBeam(-0.35, 0))
  assert.ok(dippedBeam(0, 0) > dippedBeam(0.4, 0))
  global.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  }
  t.after(() => delete global.document)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  const update = weather(scene, true, { id: 'cimes' })
  const user = {
    x: 0,
    y: 0,
    z: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    mapId: 'cimes',
    weather: 'clear',
    engine: true,
    time: 0,
  }
  update(user, camera)
  assert.equal(scene.children.length, 0)
  const night = { ...user, night: true, weather: 'rain' }
  camera.position.set(0, 1.47, -20)
  update(night, camera)
  const rig = scene.getObjectByName('Éclairage routier')
  const lamps = rig.children.filter((o) => o.isSpotLight)
  assert.equal(lamps.length, 2)
  assert.equal(lamps[0].map, lamps[1].map)
  assert.ok(lamps.every((l) => l.intensity > 0 && l.decay === 2 && l.target.position.y < l.position.y))
  near(lamps[1].position.x - lamps[0].position.x, 2.814)
  const stop = rig.children.find((o) => o.isMesh && o.position.z > 2)
  const flare = rig.children.find((o) => o.isSprite)
  const idle = stop.material.opacity
  assert.ok(flare.material.opacity > 0.9)
  camera.position.z = 10
  update({ ...night, brake: true, yaw: 0.33 }, camera)
  assert.equal(flare.material.opacity, 0)
  assert.ok(stop.material.opacity > idle)
  near(rig.rotation.y, -0.33)
  update(user, camera)
  assert.equal(rig.visible, false)
  let disposed = false
  lamps[0].map.addEventListener('dispose', () => {
    disposed = true
  })
  flare.material.dispose()
  assert.ok(disposed)
})

test('Éclairage • le poste change de lumière avec son propre couvercle sans modifier le blindage', () => {
  const root = new T.Group()
  const station = new T.Group()
  station.name = 'driver'
  const metal = new T.MeshStandardMaterial({ name: 'Acier patiné' })
  const part = new T.Mesh(undefined, metal)
  const body = new T.Mesh(undefined, metal)
  const display = new T.Mesh()
  display.userData.console = true
  const fixture = new T.Mesh()
  fixture.userData.ceiling = 'driver'
  station.add(part, display, fixture)
  root.add(body, station)
  const lamp = new T.PointLight()
  const update = serviceLighting(root, lamp)
  assert.equal(body.material, metal)
  assert.notEqual(part.material, metal)
  const shader = {
    uniforms: {},
    fragmentShader: '#include <lights_fragment_begin>\n#include <lights_fragment_end>',
  }
  part.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader, /directLight.color \*= mix/)
  update({ engine: true, hatch: 1 }, 'driver', true)
  assert.equal(shader.uniforms.aperture.value, 0)
  assert.ok(shader.uniforms.cabinBounce.value.r > 0)
  const bright = lamp.intensity
  const screen = display.material.color.r
  update({ engine: true, hatch: 0, access: { lids: { driver: 1 } }, night: true }, 'driver', true)
  assert.equal(shader.uniforms.aperture.value, 1)
  assert.ok(lamp.intensity < bright)
  assert.ok(display.material.color.r < screen)
  update({ incident: true, night: true }, 'driver', true)
  assert.ok(lamp.intensity > bright)
  update({ engine: true }, 'outside', false)
  assert.equal(lamp.intensity, 0)
})
