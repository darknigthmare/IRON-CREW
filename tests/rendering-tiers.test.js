import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { AHEAD, BEHIND, Residency } from '../src/streaming.js'
import { airDensity, hullMatrix, transportTier } from '../src/light-transport.js'

const texture = (name, size = 256) => {
  const map = new T.Texture({ width: size, height: size })
  map.name = name
  map.released = 0
  map.addEventListener('dispose', () => map.released++)
  return map
}
const cellAt = (z) => new T.Box3(new T.Vector3(-10, 0, z - 10), new T.Vector3(10, 10, z + 10))
const at = (z) => new T.Vector3(0, 2, z)

test('une texture est envoyée avant son secteur, puis libérée après un délai', () => {
  const sent = []
  const stream = new Residency((map) => sent.push(map.name))
  const near = texture('proche'),
    far = texture('loin')
  stream.add(cellAt(0), [near])
  stream.add(cellAt(-1000), [far])
  stream.update(at(0), 0.1)
  assert.deepEqual(sent, ['proche'])
  stream.update(at(-990 + AHEAD - 1), 0.1)
  assert.deepEqual(sent, ['proche', 'loin'])
  assert.equal(near.released, 0, 'le départ ne libère rien immédiatement')
  stream.update(at(-1000), 5)
  assert.equal(near.released, 1)
  assert.equal(far.released, 0)
  // Le retour renvoie la même texture, toujours présente en mémoire centrale.
  stream.update(at(0), 0.1)
  assert.deepEqual(sent, ['proche', 'loin', 'proche'])
})

test('un demi-tour bref ou une distance intermédiaire ne provoque aucune libération', () => {
  const stream = new Residency(() => {})
  const map = texture('lieu')
  stream.add(cellAt(0), [map])
  stream.update(at(0), 0.1)
  for (let i = 0; i < 20; i++) {
    stream.update(at(BEHIND + 60), 1)
    stream.update(at(BEHIND - 40), 1)
  }
  stream.update(at(AHEAD + 60), 60)
  assert.equal(map.released, 0)
})

test('une texture partagée reste tant qu’un secteur voisin l’utilise', () => {
  const stream = new Residency(() => {})
  const shared = texture('halte')
  stream.add(cellAt(0), [shared, shared])
  stream.add(cellAt(-400), [shared])
  stream.update(at(0), 0.1)
  stream.update(at(-400), 0.1)
  stream.update(at(-400), 9)
  assert.equal(shared.released, 0)
  stream.update(at(-2000), 9)
  assert.equal(shared.released, 1)
  assert.equal(stream.bytes, 0)
  assert.equal(stream.users.size, 0)
})

test('les envois respectent le budget par image et finissent toujours', () => {
  const sent = []
  const stream = new Residency((map) => sent.push(map), 2 ** 20)
  const maps = Array.from({ length: 9 }, (_, i) => texture('t' + i, i ? 256 : 1024))
  stream.add(cellAt(0), maps)
  stream.update(at(0), 0.1)
  assert.equal(sent.length, 1, 'une texture plus lourde que le budget passe seule')
  stream.update(at(0), 0.1)
  assert.equal(sent.length, 4)
  for (let i = 0; i < 4; i++) stream.update(at(0), 0.1)
  assert.deepEqual(sent, maps)
})

test('un secteur quitté avant son envoi n’occupe pas la file', () => {
  const sent = []
  const stream = new Residency((map) => sent.push(map.name), 1)
  const maps = [texture('a'), texture('b'), texture('c')]
  stream.add(cellAt(0), maps)
  stream.update(at(0), 0.1)
  stream.update(at(-3000), 9)
  stream.update(at(-3000), 0.1)
  assert.deepEqual(sent, ['a'])
  assert.equal(stream.queue.length, 0)
})

test('les effets s’allègent par paliers avant de s’arrêter', () => {
  const tiers = [1, 0.88, 0.8].map(transportTier)
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i].rays < tiers[i - 1].rays)
    assert.ok(tiers[i].steps < tiers[i - 1].steps)
  }
  assert.equal(transportTier(0.68), null)
})

test('la brume éclairée reste plafonnée et recule dans les optiques', () => {
  const clear = airDensity({ density: 0.0037 })
  assert.equal(clear, 0.0037)
  assert.equal(airDensity({ density: 0.4 }), 0.011)
  assert.ok(airDensity({ density: 0.0037 }, { optic: true }) < clear / 2)
  assert.equal(airDensity(null), 0)
})

test('un point de la caisse garde ses coordonnées locales quand le char tourne', () => {
  const before = hullMatrix(new T.Matrix4(), { x: 4, y: 1, z: 700, yaw: 0.2, pitch: 0.03, roll: -0.02 })
  const after = hullMatrix(new T.Matrix4(), { x: 5, y: 1.1, z: 699, yaw: 0.31, pitch: 0.01, roll: 0.04 })
  const local = new T.Vector3(1.2, 1.4, -2)
  const motion = new T.Matrix4().multiplyMatrices(before, after.clone().invert())
  const expected = local.clone().applyMatrix4(before)
  assert.ok(local.clone().applyMatrix4(after).applyMatrix4(motion).distanceTo(expected) < 1e-4)
  // L'avant du char pointe vers -Z à cap nul et vers +X à un quart de tour.
  const nose = new T.Vector3(0, 0, -1).applyMatrix4(hullMatrix(new T.Matrix4(), { yaw: Math.PI / 2 }))
  assert.ok(nose.distanceTo(new T.Vector3(1, 0, 0)) < 1e-9)
})
