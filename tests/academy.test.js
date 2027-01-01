import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { readCheckpoint, record, freshLog, nextMission, rankOf } from '../src/career.js'
import { exercise, nearby, inspection } from '../src/workshop.js'
import { Resolution } from '../src/resolution.js'
import { Controller } from '../src/gamepad.js'
import { Recorder } from '../src/recorder.js'

test('migration de la sauvegarde Iris 0.1 et refus des variantes invalides', () => {
  const s = createSim()
  for (const k of ['systems', 'operation', 'route', 'vehicle', 'livery', 'deadline', 'serviced']) delete s[k]
  for (const t of s.targets) delete t.active
  Object.assign(s, { stage: 2, time: 127, incident: true })
  const slot = { s, role: 'driver' }
  const migrated = readCheckpoint(slot).s
  assert.equal(migrated.operation, 'iris')
  assert.equal(migrated.goal.task, 'rescue')
  assert.equal(migrated.fault, 'tracks')
  assert.ok(migrated.serviced)
  assert.ok(migrated.targets.every((t) => t.active))
  assert.equal(readCheckpoint({ ...slot, s: { ...s, livery: 'red' } }), undefined)
  assert.equal(readCheckpoint({ ...slot, s: { ...s, operation: 'custom' } }), undefined)
  assert.equal(readCheckpoint({ ...slot, s: { ...s, stage: -1 } }), undefined)
  assert.equal(readCheckpoint({ ...slot, s: { ...s, vehicle: 'invalid' } }), undefined)
})

test('carrière locale, poste dominant, distinctions et journal borné', () => {
  const log = freshLog()
  const run = {
    runId: '01',
    role: 'loader',
    duty: { driver: 3, commander: 91 },
    s: { ...createSim(), phase: 'won', distance: 1695, time: 154, shots: 5, hits: 5, rescued: true },
  }
  assert.deepEqual(record(log, run), ['sansFaute', 'sauveteur'])
  assert.deepEqual(record(log, run), [])
  assert.equal(log.seats.commander, 1)
  assert.equal(log.distance, 1695)
  assert.equal(nextMission(log).id, 'echo')
  for (const id of ['echo', 'bastion', 'custom']) {
    run.s.operation = id
    record(log, { ...run, runId: id })
  }
  assert.equal(nextMission(log).id, 'traversee')
  for (const id of ['traversee', 'endurance', 'escorte'])
    record(log, { ...run, runId: id, s: { ...run.s, operation: id } })
  assert.equal(nextMission(log), undefined)
  assert.equal(rankOf(log), 'Vétéran')
  assert.equal(log.wins, 6)
  for (let n = 0; n < 40; n++) record(log, { ...run, runId: 'custom' + n })
  assert.equal(log.history.length, 24)
  assert.equal(log.tours.custom, undefined)
})

test('relecture visuelle, seuil angulaire, trajectoire mobile et mémoire circulaire', () => {
  const tape = new Recorder()
  const s = createSim()
  s.yaw = 3.12
  const x = s.targets[0].x
  tape.add(s)
  s.yaw = -3.12
  s.time = 0.2
  s.targets[0].x += 6
  s.systems.radio = 0
  tape.add(s)
  const pose = tape.pose(0.1)
  assert.ok(Math.abs(Math.PI - pose.yaw) < 1e-6)
  assert.equal(pose.targets[0].x, x + 3)
  assert.equal(pose.systems.radio, 1)
  for (let i = 3; i < 2500; i++) {
    s.time = i / 10
    tape.add(s)
  }
  assert.equal(tape.length, 1201)
  assert.equal(tape.end - tape.start, 120)
  assert.equal(tape.pose(-1).time, tape.start)
  assert.equal(tape.pose(Infinity).time, tape.end)
})

test('inspection des trois points du char orienté, atelier à pied sans réparation IA', () => {
  const s = createSim('training')
  s.yaw = Math.PI / 2
  const rear = { x: s.x - 5, z: s.z }
  assert.equal(nearby(s, rear), 'engine')
  assert.equal(nearby(s, { x: s.x + 5, z: s.z }), 'radio')
  assert.equal(nearby(s, { x: s.x, z: s.z - 3 }), 'tracks')
  assert.equal(nearby(s, { x: s.x, z: s.z - 8 }), null)
  assert.equal(exercise(createSim(), rear, 'engine'), false)
  assert.ok(exercise(s, rear, 'engine'))
  assert.match(inspection(s, rear), /réparation/)
  for (let i = 0; i < 1900; i++) step(s, { driver: {} }, 1 / 60)
  assert.ok(s.incident)
  assert.equal(s.repair, 0)
  for (let i = 0; i < 310; i++) step(s, { driver: { actions: i ? [] : ['repair'] } }, 1 / 60)
  assert.equal(s.systems.engine, 1)
  assert.equal(s.drill, null)
  assert.equal(s.repairs, 1)
})

test('résolution adaptative bornée et remontée après six secondes stables', () => {
  const adaptive = new Resolution()
  for (let n = 0; n < 450; n++) adaptive.observe(0.05)
  assert.equal(adaptive.scale, 0.68)
  for (let n = 0; n < 325; n++) adaptive.observe(0.016)
  assert.equal(adaptive.scale, 0.68)
  for (let n = 0; n < 3500; n++) adaptive.observe(0.016)
  assert.equal(adaptive.scale, 1)
})

test('manette standard, zone morte et détection du front de pression', () => {
  const reader = new Controller()
  const pad = { axes: [0.1, -1, 1, -0.04], buttons: [{ pressed: true }] }
  assert.deepEqual(reader.poll(pad), { drive: 1, steer: 0, turn: 1, lift: 0, press: ['Space'], run: false })
  assert.deepEqual(reader.poll(pad).press, [])
  reader.poll(null)
  assert.deepEqual(reader.poll(pad).press, ['Space'])
})

test('une patrouille reprise après échec compte une seule victoire et un seul trajet', () => {
  const log = freshLog()
  const run = {
    runId: 'nord',
    role: 'commander',
    duty: { commander: 1680 },
    s: createSim('mission', 'rain', { mapId: 'cimes', operation: 'endurance' }),
  }
  Object.assign(run.s, { phase: 'lost', time: 3900, distance: 18700 })
  record(log, run)
  assert.equal(log.wins, 0)
  assert.equal(log.distance, 18700)
  Object.assign(run.s, { phase: 'won', time: 3200, distance: 20836 })
  record(log, run)
  record(log, run)
  assert.equal(log.wins, 1)
  assert.equal(log.sectors.cimes.endurance.wins, 1)
  assert.equal(log.distance, 20836)
  assert.equal(log.history.length, 1)
  assert.equal(log.history[0].won, true)
})
