import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { convoyReady, truckPose, truckContact } from '../src/convoy.js'
import { MAPS, terrainFor } from '../src/terrain.js'
import { readCheckpoint, freshLog, record } from '../src/career.js'
import { Recorder } from '../src/recorder.js'
import { updateMission } from '../src/mission-flow.js'
const convoy = (mapId = 'orne', branch = false) =>
  createSim('mission', 'rain', { operation: 'escorte', mapId, branch })

for (const { id } of MAPS)
  test(id + ' • Aurore suit les choix successifs de l’équipage et effectue deux livraisons', () => {
    const s = convoy(id, true)
    const terrain = terrainFor(id)
    const tape = new Recorder()
    assert.equal(truckPose(s), null)
    let changed = 0,
      contacts = 0
    while (s.phase === 'playing') {
      const previous = s.truckZ
      const middle = terrain.branches[changed]
      const change = middle && s.z < (middle.start + middle.end) * 0.5
      step(s, change ? { gunner: { actions: ['branch'] } } : {}, 0.05)
      if (change) changed++
      const truck = truckPose(s)
      if (!truck) continue
      assert.ok(truck.z <= previous && previous - truck.z <= 0.61)
      assert.ok(!terrain.blocked(truck.x, truck.z, 2.1))
      assert.ok(!truckContact(s, terrain, s.x, s.z, 3.6))
      if (s.unloading && !contacts) {
        assert.ok(convoyReady(s))
        const save = readCheckpoint(JSON.parse(JSON.stringify({ role: 'driver', s })))
        const before = structuredClone(s)
        for (let i = 0; i < 15; i++) {
          step(before, {}, 0.05)
          step(save.s, {}, 0.05)
        }
        assert.deepEqual(before, save.s)
        contacts++
      }
      if (s.time > 50 && tape.length < 2) tape.add(s)
    }
    assert.equal(s.phase, 'won')
    assert.equal(s.deliveries, 2)
    assert.equal(s.truckLanes, 5)
    assert.equal(s.breaks, 0)
    assert.equal(contacts, 1)
    const pose = tape.pose((tape.start + tape.end) / 2)
    assert.ok(pose.truckZ < tape.at(0).truckZ && pose.truckZ > tape.at(1).truckZ)
    const log = freshLog()
    assert.ok(record(log, { s, runId: 'trajet', role: 'commander', duty: {} }).includes('escorte'))
  })

test('collision avec le camion, rupture unique et regroupement obligatoire', () => {
  const s = convoy()
  const t = terrainFor(s.mapId)
  Object.assign(s, { ...s.goal, engine: true })
  for (let i = 0; i < 40; i++) step(s, { driver: {} }, 0.05)
  assert.equal(s.breaks, 1)
  assert.equal(s.separated, true)
  assert.equal(s.scan, 0)
  const p = truckPose(s)
  assert.ok(truckContact(s, t, p.x, p.z, 0.35))
  for (let i = 0; i < 1500 && !s.stage; i++) step(s, { driver: {} }, 0.05)
  assert.equal(s.stage, 1)
  assert.equal(s.separated, false)
  assert.equal(s.breaks, 1)
})

test('le chef confirme une livraison, le transfert recommence si le véhicule repart', () => {
  const s = convoy()
  s.stage = 2
  s.goal = s.route[2]
  Object.assign(s, { x: s.goal.x, z: s.goal.z, dispatched: true, truckZ: s.goal.z + 22, truckGap: 22 })
  const tick = (mark = false) => updateMission(s, { commander: { actions: mark ? ['mark'] : [] } }, 0.05)
  for (let i = 0; i < 200; i++) tick()
  assert.equal(s.deliveries, 0)
  tick(true)
  for (let i = 0; i < 100; i++) tick()
  assert.ok(s.unloading > 5)
  s.speed = 1
  tick()
  assert.equal(s.unloading, 0)
  s.speed = 0
  tick(true)
  for (let i = 0; i < 160; i++) tick()
  assert.equal(s.deliveries, 1)
  assert.equal(s.stage, 3)
})

test('Aurore attend au fanion si le pilote le dépasse de 150 m, puis repart avec lui', () => {
  const s = convoy()
  const t = terrainFor(s.mapId)
  const halt = s.goal
  s.z = halt.z - 150
  s.x = t.roadX(s.z)
  for (let i = 0; i < 1500; i++) step(s, { driver: {} }, 0.05)
  assert.equal(s.stage, 0)
  assert.ok(s.truckZ > halt.z && s.truckZ < halt.z + 24)
  assert.ok(s.truckSpeed < 1e-6)
  const waiting = s.truckZ
  s.z = halt.z
  s.x = halt.x
  for (let i = 0; i < 200 && s.stage === 0; i++) step(s, { driver: {} }, 0.05)
  assert.equal(s.stage, 1)
  for (let i = 0; i < 160; i++) step(s, {}, 0.05)
  assert.ok(s.truckZ < waiting)
})
