import test from 'node:test'
import assert from 'node:assert/strict'
import { Recorder } from '../src/recorder.js'
import { createSim, step } from '../src/sim.js'
import { truckPose } from '../src/convoy.js'
import { terrainFor } from '../src/terrain.js'

test('replay • aucune référence modifiable du simulateur dans la bande et aucune anticipation des changements', () => {
  const tape = new Recorder()
  const s = createSim('mission', 'rain', { operation: 'endurance' })
  s.shot = { x: 7, y: 1, z: 2, hit: true }
  s.detour = [{ x: 41, z: 592 }]
  s.duel = { status: 'racing', rival: { hits: 0 } }
  const initial = structuredClone(s)
  tape.add(s)
  s.time = 0.2
  tape.add(s)
  const a = tape.at(0),
    b = tape.at(1)
  for (const key of ['targets', 'route', 'goal', 'radio', 'systems', 'shot', 'detour', 'duel']) {
    assert.equal(a[key], b[key])
    assert.notEqual(a[key], s[key])
  }

  s.systems.tracks = 0.65
  s.shot.hit = false
  s.duel.rival.hits = 2
  s.detour[0].x = 0
  s.goal.label = 'Déviation'
  s.radio[0].text = 'Nouveau message'
  s.radio.push({ role: 'driver', text: 'Arrêt' })
  s.targets[0].active = true
  s.targets[0].x += 6
  s.targets[1].down = true
  delete s.targets[1].wave
  s.time = 0.4
  tape.add(s)
  assert.deepEqual(tape.at(0), initial)
  const c = tape.at(2)
  assert.deepEqual(c, s)
  assert.notEqual(c.targets, b.targets)
  assert.notEqual(c.targets[0], b.targets[0])
  assert.notEqual(c.targets[1], b.targets[1])
  assert.equal(c.targets[2], b.targets[2])
  assert.equal(c.route[1], b.route[1])
  assert.ok(Object.isFrozen(b.targets[0]) && Object.isFrozen(b.targets))

  const halfway = tape.pose(0.3)
  assert.equal(tape.pose(0.1).targets, a.targets)
  assert.equal(halfway.targets[0].x, b.targets[0].x + 3)
  assert.equal(halfway.targets[0].active, false)
  assert.equal(halfway.targets[1], b.targets[1])
  assert.equal(halfway.duel.rival.hits, 0)
  assert.equal(tape.pose(0.4).duel.rival.hits, 2)
  assert.equal(tape.pose(0.4).targets[1].down, true)
  assert.deepEqual(tape.pose(0.2), b)
})

test('replay • le camion conserve la voie engagée et ses compteurs pendant un changement de consigne', () => {
  const tape = new Recorder()
  const s = createSim('mission', 'rain', { operation: 'escorte', mapId: 'cimes', branch: true })
  const t = terrainFor('cimes')
  const z = (t.branch.start + t.branch.end) / 2
  Object.assign(s, {
    dispatched: true,
    truckLanes: 1,
    truckZ: z,
    truckDistance: 1529,
    truckSpeed: 8,
    truckGap: 45,
    branchActive: true,
  })
  tape.add(s)
  Object.assign(s, {
    branch: false,
    time: 0.2,
    truckZ: z - 1,
    truckDistance: 1531,
    truckSpeed: 10,
    truckGap: 47,
  })
  tape.add(s)
  Object.assign(s, { branchActive: false, truckLanes: 3, truckZ: z - 3, truckDistance: 1533, time: 0.4 })
  tape.add(s)
  const pose = tape.pose(0.1)
  assert.equal(pose.branch, true)
  assert.equal(pose.truckDistance, 1530)
  assert.equal(pose.truckSpeed, 9)
  assert.equal(pose.truckGap, 46)
  assert.equal(pose.truckZ, z - 0.5)
  assert.equal(truckPose(pose).x, t.alternateX(z - 0.5))
  assert.equal(tape.pose(0.2).branch, false)
  assert.equal(tape.pose(0.3).branchActive, true)
  assert.equal(tape.pose(0.3).truckLanes, 1)
  assert.equal(tape.pose(0.4).truckLanes, 3)
  assert.equal(tape.pose(0.4).branchActive, false)
})

test('replay • Longue Veille, 120 s de bande dont une série de cibles mobiles', (t) => {
  const tape = new Recorder()
  const s = createSim('mission', 'rain', { operation: 'endurance', mapId: 'orne' })
  tape.add(s)
  for (let i = 1; i <= 3600; i++) {
    step(s, {}, 1 / 20)
    tape.add(s)
  }
  assert.equal(tape.length, 1201)
  assert.ok(Math.abs(tape.start - 60) < 1e-8 && Math.abs(tape.end - 180) < 1e-8)
  assert.equal(s.hits, 3)
  const lists = new Set(tape.samples.map((frame) => frame.targets))
  const poses = new Set(tape.samples.flatMap((frame) => frame.targets))
  t.diagnostic(
    lists.size +
      ' tableaux distincts sur ' +
      tape.length +
      ', ' +
      poses.size +
      ' objets cibles sur ' +
      tape.length * s.targets.length,
  )
  assert.ok(lists.size > 1 && lists.size < 200)
  assert.ok(poses.size > 24 && poses.size < 500)
  assert.ok(s.targets.every((target) => !poses.has(target)))
  assert.deepEqual(tape.pose(tape.end), s)
})
