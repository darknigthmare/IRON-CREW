import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mobility } from '../src/historical-mobility.js'
import { startRun, advanceRun, strip, crossLimit, reverseLimit, powerPerTonne } from '../src/speed-run.js'
import { historicalTracks } from '../src/historical-tracks.js'

const catalog = JSON.parse(await readFile(new URL('../assets/vehicles/catalog.json', import.meta.url)))
const find = (id) => catalog.find((c) => c.id === id)
const drive = { drive: 1 }
const brake = { brake: true }
function until(s, input, check, budget = 700) {
  for (let i = 0; i < budget * 60; i++) {
    advanceRun(s, input, 1 / 60)
    if (check(s)) return
  }
  assert.fail('Cible non atteinte · ' + s.spec.engine)
}

test('Musée • 30 limites sourcées, valeurs manquantes distinguées', () => {
  assert.deepEqual(Object.keys(mobility).sort(), catalog.map((c) => c.id).sort())
  for (const item of catalog) {
    const spec = mobility[item.id]
    assert.equal(new URL(spec.url).protocol, 'https:')
    assert.ok(spec.note && spec.range && spec.engine)
    assert.ok(spec.road >= 6 && spec.road <= 65)
    assert.ok(powerPerTonne(item) > 2 && powerPerTonne(item) < 20)
    assert.ok(crossLimit(spec) < spec.road && reverseLimit(spec) < spec.road)
  }
  const fleet = Object.values(mobility)
  assert.equal(fleet.filter((spec) => spec.cross).length, 19)
  assert.equal(fleet.filter((spec) => spec.reverse).length, 4)
  for (const [id, speed] of [
    ['tiger-i', 20],
    ['chieftain-mk5', 30],
    ['m60a1', 32],
    ['t55a', 25],
  ]) {
    assert.equal(mobility[id].cross, speed)
    assert.equal(new URL(mobility[id].terrainSource).protocol, 'https:')
  }
  assert.equal(mobility['tiger-ii'].reverse, 11)
  assert.equal(new URL(mobility['tiger-ii'].reverseSource).protocol, 'https:')
  assert.equal(mobility['tiger-i'].reverse, 9.2)
  assert.equal(mobility.t72m1.reverse, 5)
  assert.equal(mobility['b1-bis'].road, 25)
  assert.equal(mobility['renault-ft'].reverse, undefined)
  assert.equal(mobility['centurion-mk3'].cross, undefined)
})

test('Piste • tous les modèles atteignent leur plafond sur le kilomètre, trois temps et arrêt mesuré', () => {
  for (const item of catalog) {
    const s = startRun(item, item.dimensions.width * 0.8)
    until(s, drive, () => s.stage === 3)
    assert.ok(Math.abs(s.speed * 3.6 - s.spec.road) < 1e-6, item.id)
    assert.ok(Math.abs(s.peak - s.spec.road) < 1e-6)
    assert.equal(s.left, s.right)
    assert.equal(s.contacts, 0)
    assert.ok(s.times[100] < s.times[400] && s.times[400] < s.times[1000])
    assert.ok(s.times[1000] > 3600 / s.spec.road)
    assert.ok(Math.abs(s.times[1000] - s.time) <= 1 / 60)
    const v = s.speed
    until(s, brake, () => s.speed === 0)
    assert.ok(Math.abs(s.stop.metres - v ** 2 / (2 * 3.35)) < 0.005)
    assert.equal(s.stage, 4)
    assert.ok(s.distance > 1000 && s.distance < strip.end)
    const end = structuredClone(s)
    advanceRun(s, drive, 1 / 60)
    assert.deepEqual(s, end)
  }
})

test('Piste • terrain, marche arrière, contact de bordure et reprise', () => {
  const s = startRun(find('t72m1'), 3)
  s.x = 14
  until(s, drive, () => s.time > 35)
  assert.ok(Math.abs(s.speed * 3.6 - 35) < 1e-6)
  until(s, { drive: -1 }, () => s.speed <= -5 / 3.6)
  assert.equal(s.stop, null)
  until(s, { drive: -1 }, () => s.bumped)
  assert.ok(s.z + s.length / 2 <= strip.start)
  assert.equal(s.contacts, 1)
  until(s, { drive: 1, steer: 1 }, () => s.distance > 700 && s.bumped)
  assert.ok(s.left > s.right)
  assert.equal(s.contacts, 2)
})

test('Piste • puissance massique, freinage interrompu et chronométrage sans doublon', () => {
  const light = startRun(find('cromwell-iv'), 2.4)
  const heavy = startRun(find('tiger-ii'), 3)
  for (const s of [light, heavy]) until(s, drive, () => s.time > 4)
  assert.ok(light.speed > heavy.speed)
  until(light, drive, () => light.times[100])
  const first = light.times[100]
  advanceRun(light, brake, 1 / 60)
  assert.ok(light.braking)
  until(light, { drive: -1 }, () => light.z > -90)
  assert.equal(light.stop, null)
  until(light, drive, () => light.z < -110)
  assert.equal(light.times[100], first)
  assert.equal(light.stage, 1)
})

test('Musée • pilote et roulements mobiles indépendants pour chaque GLB sans modifier la maquette', async (t) => {
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  t.after(() => {
    delete globalThis.self
    delete globalThis.createImageBitmap
  })
  for (const item of catalog) {
    const bytes = await readFile(new URL('../public/models/' + item.id + '.glb', import.meta.url))
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')
    const model = scene.clone(true)
    assert.ok(model.getObjectByName('SOCKET_driver'))
    const tracks = historicalTracks(model)
    assert.ok(tracks.gauge > 1 && tracks.gauge < item.dimensions.width, item.id)
    const meshes = model.getObjectByName('EXTERIOR_HULL').children.filter((n) => n.isInstancedMesh)
    tracks.update({ left: 0, right: 0 })
    assert.ok(meshes.length)
    const array = meshes[0].instanceMatrix.array
    const initial = array.slice()
    tracks.update({ left: 0.421, right: 0 })
    assert.ok(array.every(Number.isFinite))
    assert.notDeepEqual(array.slice(0, array.length / 2), initial.slice(0, array.length / 2))
    assert.deepEqual(array.slice(array.length / 2), initial.slice(array.length / 2))
    assert.ok(scene.getObjectByName('EXTERIOR_HULL').children.every((n) => !n.isInstancedMesh))
    tracks.dispose()
  }
})
