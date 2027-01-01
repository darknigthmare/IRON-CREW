import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createSim } from '../src/sim.js'
import { createTank } from '../src/tank.js'
import { forge } from '../src/forge.js'
import { boardingDuration, createWalker } from '../src/boarding.js'
import { eyePoint } from '../src/access-rig.js'
import { PROFILES } from '../src/crew-profiles.js'
import { beginCrossing, crossingTime, parking, stepAccess } from '../src/access.js'
import { retreat, transfer } from '../src/crew-world.js'

function canvas(t) {
  const brushes = new Proxy({}, { get: () => () => brushes })
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  t.after(() => delete globalThis.document)
}
const vec = () => new T.Vector3()
function rig(t) {
  canvas(t)
  const tank = createTank(new T.Scene(), { low: true })
  const camera = new T.PerspectiveCamera()
  const s = createSim('training', 'clear')
  return {
    s,
    root: tank.root,
    draw(role, view = {}) {
      tank.update(s, role, { yaw: 0, pitch: 0, ...view }, 1 / 60, camera)
      tank.root.updateMatrixWorld()
      return tank.root.userData.contacts
    },
  }
}

test('Échelle • pieds à zéro, yeux à moins de 5 mm des profils debout, housse indépendante', (t) => {
  canvas(t)
  const f = forge({ low: true })
  for (const [role, profile] of Object.entries(PROFILES)) {
    const actor = createWalker(f, new T.Scene(), role)
    f.finish()
    function scan(weather) {
      actor.update(0, { weather })
      actor.root.updateMatrixWorld()
      const box = new T.Box3()
      actor.root.traverseVisible((o) => {
        if (o.isMesh) box.expandByObject(o, true)
      })
      assert.ok(Math.abs(box.min.y) < 1e-6)
      assert.ok(Math.abs(eyePoint(actor.head, vec()).y - profile.eyes) < 0.005)
      assert.ok(actor.head.getWorldScale(vec()).distanceTo(new T.Vector3(1, 1, 1)) < 1e-6)
      assert.equal(
        actor.samples().some((p) => p.limb === 'Housse'),
        weather === 'rain',
      )
      assert.equal(actor.samples().filter((p) => p.limb === 'Lunettes').length, 2)
      return box.max.y
    }
    const dry = scan('clear')
    assert.ok(dry > profile.height && dry < profile.height + 0.025)
    assert.ok(scan('rain') - dry > 0.013)
    assert.equal(scan('clear'), dry)
  }
})

test('Accès • console du pilote en retrait, aucune intersection à la pose 637 et prises classées au siège', (t) => {
  const { draw, root } = rig(t)
  const forRole = (role, boarding) => draw('outside', { boarding, diagnose: role, fitCover: true })
  const console = root.getObjectByName('Console articulée')
  assert.deepEqual(forRole('driver', 637 / 60), [])
  assert.ok(console.rotation.y > 0.4)
  for (const role of Object.keys(PROFILES)) {
    const hits = forRole(role, boardingDuration)
    assert.equal(hits.filter((h) => h.intent === 'Prise').length, 2)
    assert.ok(hits.some((h) => h.intent === 'Appui' && h.limb === 'Bassin'))
    assert.deepEqual(
      hits.filter((h) => !h.intent),
      [],
      role,
    )
    assert.equal(console.rotation.y, 0)
    const landmarks = root.userData.landmarks
    draw(role)
    const station = root.getObjectByName(role)
    for (const name of ['Botte gauche', 'Botte droite']) {
      const foot = root.worldToLocal(station.getObjectByName(name).getWorldPosition(vec()))
      assert.ok(foot.distanceTo(vec().fromArray(landmarks[name])) < 0.001)
    }
  }
})

test('Relève • la main lâche la poignée, le pivot garde son angle et le refus ne déclenche aucun geste', (t) => {
  const { draw, root, s } = rig(t)
  s.steering = -0.75
  s.speed = 4
  s.wheel = { phase: 'ai', at: 0, reason: 'declined' }
  s.time = 0.2
  draw('driver')
  const seat = root.getObjectByName('driver')
  const hand = seat.getObjectByName('Gant gauche')
  const lever = seat.getObjectByName('Levier gauche')
  const original = lever.matrixWorld.clone()
  const distance = () => hand.getWorldPosition(vec()).distanceTo(lever.getWorldPosition(vec()))
  assert.ok(distance() < 1e-6)
  s.wheel = { phase: 'manual', at: 0 }
  draw('driver')
  assert.ok(distance() > 0.1)
  assert.ok(lever.matrixWorld.equals(original))
  s.time = 0.6
  draw('driver')
  assert.ok(distance() < 1e-6)
  assert.ok(lever.matrixWorld.equals(original))
})

test('Sangle • le ruban épouse ses deux renvois et oscille après le lâcher en relecture', (t) => {
  const { draw, root, s } = rig(t)
  function tick(pressed) {
    s.time += 1 / 60
    stepAccess(s, { driver: { actions: pressed ? ['strap'] : [] } }, 1 / 60, () => {})
  }
  tick(true)
  for (let i = 0; i < 65; i++) tick(false)
  for (let i = 0; i < 53; i++) tick(true)
  draw('driver')
  const handle = root.getObjectByName('Poignée driver')
  const strap = root.getObjectByName('Sangle driver')
  const pos = strap.geometry.attributes.position
  assert.ok(pos.count > 90)
  assert.ok(Math.abs(pos.getY(pos.count - 1) - handle.position.y - 0.084) < 1e-6)
  for (let i = 0; i < 19; i++) tick(false)
  const replay = structuredClone(s.access)
  draw('driver')
  const open = handle.position.z
  const stop = s.access.lids.driver
  const at = s.time
  for (let i = 0; i < 137; i++) tick(false)
  draw('driver')
  assert.ok(Math.abs(open - handle.position.z) > 0.002)
  assert.equal(s.access.lids.driver, stop)
  s.access = replay
  s.time = at
  draw('driver')
  assert.equal(handle.position.z, open)
})

test('Demi-tour • le trajet de remontée se rejoue à rebours sans dérive du point d’appui en solo ou en peloton', () => {
  for (const role of Object.keys(PROFILES)) {
    const s = createSim('training', 'clear')
    s.walkers = {}
    s.yaw = 0.8
    assert.equal(transfer(s, role, true), undefined)
    const origin = { ...s.walkers[role] }
    assert.equal(transfer(s, role, false, true), undefined)
    const c = s.access.crossings[role]
    s.time = c.walk + 1.4
    const before = crossingTime(c, s.time)
    const park = parking(s)
    const retrace = crossingTime(c, s.time - 0.4)
    s.walkers.block = origin
    assert.match(retreat(s, role), /occupé/)
    assert.equal(c.exit, false)
    delete s.walkers.block
    const w = retreat(s, role)
    assert.equal(w, s.walkers[role])
    assert.ok(Math.hypot(w.x - origin.x, w.z - origin.z) < 1e-6)
    assert.equal(park, parking(s))
    assert.ok(Math.abs(crossingTime(c, s.time).climb - before.climb) < 1e-8)
    assert.ok(Math.abs(crossingTime(c, s.time + 0.4).climb - retrace.climb) < 1e-8)
    assert.match(retreat(s, role), /Aucune/)
    delete s.walkers
    delete s.access
    beginCrossing(s, role, false, origin)
    s.time += c.walk + 0.7
    assert.equal(retreat(s, role).yaw, origin.yaw)
  }
})

test('Crépuscule • la main droite pose la baladeuse sur le gilet avant le premier barreau', (t) => {
  const { draw, root, s } = rig(t)
  s.weather = 'dusk'
  draw('outside', { boarding: 1.52 })
  const driver = root.getObjectByName('À pied · ' + PROFILES.driver.name)
  const handle = driver.getObjectByName('Baladeuse')
  const glove = driver.getObjectByName('Gant droit')
  const distance = () => handle.getWorldPosition(vec()).distanceTo(glove.getWorldPosition(vec()))
  assert.ok(handle.visible && distance() < 0.001)
  draw('outside', { boarding: 3.2 })
  assert.ok(handle.visible && distance() > 0.12)
  s.weather = 'clear'
  draw('outside', { boarding: 1.52 })
  assert.equal(handle.visible, false)
})

test('Deux animations • comparer les repères au même instant en millimètres et refuser un autre véhicule', async () => {
  const { readReference, markerDelta } = await import('../src/boarding-reference.js')
  const landmarks = { Casque: [0.2, 1.77, -1.2], 'Botte gauche': [0, 0, 0], 'Botte droite': [0.2, 0, 0] }
  const row = { vehicle: 'belier', frame: 18, seconds: 0.3, role: 'loader', landmarks }
  const line = JSON.stringify(row)
  const ref = readReference(line, 'belier', 60)
  assert.equal(markerDelta(ref, 'gunner', 18, landmarks), null)
  assert.equal(markerDelta(ref, 'loader', 17, landmarks), null)
  landmarks.Casque[1] += 0.005
  assert.deepEqual(markerDelta(ref, 'loader', 18, landmarks), {})
  landmarks.Casque[1] += 0.004
  landmarks['Botte gauche'][0] += 0.007
  assert.deepEqual(markerDelta(ref, 'loader', 18, landmarks), { Casque: 9, 'Botte gauche': 7 })
  assert.throws(() => readReference(line, 'belierA', 60))
  assert.throws(() => readReference(line, 'belier', 30))
  assert.throws(() => readReference(line + '\n' + line, 'belier', 60))
})
