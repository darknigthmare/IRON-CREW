import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PROFILES, posture } from '../src/crew-profiles.js'
import { createSim, ROLES } from '../src/sim.js'
import { ordersFor } from '../src/crew-roles.js'
import { guide, touchControls } from '../src/ui.js'

function model(name) {
  const b = readFileSync(new URL('../src/crew/' + name + '.glb', import.meta.url))
  assert.equal(b.toString('ascii', 0, 4), 'glTF')
  assert.equal(b.readUInt32LE(4), 2)
  assert.equal(b.readUInt32LE(8), b.byteLength)
  const length = b.readUInt32LE(12)
  const data = JSON.parse(b.toString('utf8', 20, 20 + length))
  assert.equal(data.buffers[0].byteLength + 28 + length, b.length)
  for (const image of data.images) assert.ok(Number.isInteger(image.bufferView))
  return data
}

test('quatre visages métriques, yeux, sourcils et deux expressions par poste', () => {
  assert.equal(new Set(Object.values(PROFILES).map((p) => p.name)).size, 4)
  for (const role of ROLES) {
    const { asset, meshes, accessors } = model(role)
    const dimensions = asset.extras
    assert.equal(dimensions.statureMetres, PROFILES[role].height)
    assert.ok(Math.abs(dimensions.eyeLevelMetres - PROFILES[role].eyes) < 0.005)
    assert.deepEqual(
      meshes.map((m) => m.name),
      ['Face', 'Eyes', 'Brows'],
    )
    const face = meshes[0]
    const positions = accessors[face.primitives[0].attributes.POSITION]
    assert.ok(positions.count > 3000)
    assert.ok(positions.max[1] > 0.09 && positions.max[1] < 0.14)
    assert.deepEqual(face.extras.targetNames, ['Blink', 'Speech'])
    for (const target of face.primitives[0].targets) {
      const offset = accessors[target.POSITION]
      assert.equal(offset.count, positions.count)
      assert.ok(offset.sparse.count > 20)
    }
    const photo = readFileSync(new URL('../src/crew/' + role + '.webp', import.meta.url))
    assert.equal(photo.toString('ascii', 8, 12), 'WEBP')
  }
})

test('combinaison assise, jambes déployées, pédalier et poses dans le panier', () => {
  const { meshes, accessors } = model('uniform')
  const suit = meshes[0]
  assert.deepEqual(suit.extras.targetNames, ['Stand', 'Pedals', 'Left', 'Right'])
  const primitive = suit.primitives[0]
  const positions = accessors[primitive.attributes.POSITION]
  for (const { POSITION } of primitive.targets) {
    assert.equal(accessors[POSITION].count, positions.count)
    assert.ok(accessors[POSITION].max.some((v) => Math.abs(v) > 0.05))
  }
})

test('la pose suit la tâche du poste et l’annonce radio sur la même horloge en replay', () => {
  const s = createSim()
  s.time = 2.1
  s.radio.push({ time: 2, role: 'loader', text: 'Chargement.' })
  s.crewAI.loader = { task: 'load', since: 1 }
  const loader = posture(s, 'loader')
  assert.ok(loader.pitch < -0.3 && loader.yaw < -0.5 && loader.mouth > 0)
  assert.equal(posture(s, 'gunner').mouth, 0)
  assert.deepEqual(posture(structuredClone(s), 'loader'), loader)
  s.time = 4
  assert.equal(posture(s, 'loader').mouth, 0)
  const profile = PROFILES.driver
  s.time = 3.3 + profile.phase * 0.32 - profile.phase + 0.08
  assert.ok(posture(s, 'driver').blink > 0.99)
})

test('ordre depuis le clavier ou le tactile, avec interdiction de piloter un autre joueur', () => {
  const session = { s: createSim(), crew: {}, role: 'commander' }
  const actions = () => ordersFor(session.s, session.crew).map(([, , action]) => action)
  assert.deepEqual(actions(), ['slow', 'holdFire'])
  session.s.slow = session.s.holdFire = true
  assert.match(guide(session), /Autoriser le tir/)
  assert.match(touchControls(session), /Allure normale/)
  assert.deepEqual(actions(), ['resume', 'freeFire'])
  session.crew = { driver: 'A', gunner: 'B' }
  assert.deepEqual(actions(), [])
  assert.doesNotMatch(touchControls(session), /tap:[LX]/)
})

test('Le regard continue sa trajectoire quand un ordre remplace le précédent en cours de mouvement', async () => {
  const { syncCrew } = await import('../src/crew-ai.js')
  const s = createSim()
  s.time = 12
  s.loading = 1
  syncCrew(s, {})
  s.time += 0.18
  const before = posture(s, 'loader')
  assert.ok(before.yaw < -0.15)
  s.loading = 0
  syncCrew(s, {})
  assert.deepEqual(posture(s, 'loader'), before)
  s.time += 0.42
  assert.ok(Math.abs(posture(s, 'loader').yaw) < 0.08)
})
