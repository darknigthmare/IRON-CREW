import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { freshLog, record, readCheckpoint, readLog } from '../src/career.js'
import { vehicleRecord, prepareVehicle, serviceComponent } from '../src/fleet.js'
import { exercise } from '../src/workshop.js'

function outing(vehicle = 'belier') {
  const s = createSim('mission', 'rain', { vehicle, operation: 'escorte' })
  Object.assign(s, { phase: 'lost', time: 555, repairs: 2, distance: 3440 })
  s.systems = { tracks: 0.42, engine: 0.86, radio: 0.92 }
  return { s, runId: '01', duty: { driver: 400, gunner: 100, loader: 55 }, role: 'driver' }
}

test('reprise de campagne • le bilan final remplace la tentative, les révisions restent', () => {
  let log = freshLog()
  const run = outing()
  record(log, run)
  assert.ok(serviceComponent(log, 'belier', 'tracks'))
  assert.equal(serviceComponent(log, 'belier', 'tracks'), false)
  assert.equal(serviceComponent(log, 'belier', 'autre'), false)
  log = readLog(JSON.parse(JSON.stringify(log)))
  Object.assign(run.s, { phase: 'won', deliveries: 2, repairs: 1, distance: 3100, time: 506 })
  run.duty = { driver: 20, commander: 486 }
  record(log, run)
  record(log, run)
  const v = vehicleRecord(log, 'belier')
  assert.equal(v.sorties, 1)
  assert.equal(v.wins, 1)
  assert.equal(v.distance, 3100)
  assert.equal(v.repairs, 1)
  assert.equal(v.services, 1)
  assert.deepEqual(v.secondsByRole, { driver: 20, gunner: 0, loader: 0, commander: 486 })
  assert.equal(log.history.length, 1)
  assert.equal(log.history[0].deliveries, 2)
})

test('parc • chaque véhicule garde ses propres pièces et son équipage', () => {
  const log = freshLog()
  const run = outing('belierA')
  record(log, run)
  run.s.systems.engine = 0.4
  const auto = vehicleRecord(log, 'belierA')
  assert.equal(auto.systems.engine, 0.86)
  assert.ok(!('loader' in auto.secondsByRole))
  assert.equal(vehicleRecord(log, 'belier').distance, 0)
  const setup = { vehicle: 'belierA', mode: 'mission', operation: 'iris' }
  assert.equal(prepareVehicle(log, setup, false), undefined)
  assert.deepEqual(prepareVehicle(log, setup, true), auto.systems)
  const garage = prepareVehicle(log, { ...setup, mode: 'training', workshop: true }, false)
  assert.deepEqual(garage, auto.systems)
  garage.engine = 1
  assert.equal(vehicleRecord(log, 'belierA').systems.engine, 0.86)
  assert.ok(serviceComponent(log, 'belierA', 'radio'))
  assert.deepEqual(prepareVehicle(log, setup, true), { tracks: 0.42, engine: 0.86, radio: 1 })
})

test('les essais, les parties réseau, les duels et les exercices restent indépendants du parc', () => {
  const log = freshLog()
  for (const [i, options] of [
    { mode: 'training' },
    { net: true },
    { operation: 'custom' },
    { duel: true, net: true },
  ].entries()) {
    const run = outing()
    if (options.net) run.code = 'ABCDE'
    Object.assign(run.s, options)
    record(log, { ...run, runId: 'autre' + i })
    assert.equal(prepareVehicle(log, run.s, true), undefined)
  }
  assert.deepEqual(log.fleet, {})
})

test('atelier • seule la pièce demandée est révisée après cinq secondes', () => {
  const s = createSim('training')
  s.workshop = true
  s.systems = { engine: 0.82, tracks: 0.27, radio: 0.87 }
  assert.equal(exercise(s, { x: 6, z: 816 }, 'tracks'), false)
  const repair = (...args) => step(s, { driver: { actions: ['repair', ...args] } }, 1 / 60)
  repair()
  assert.equal(s.incident, false)
  repair('service:engine')
  assert.equal(s.fault, 'engine')
  for (let i = 0; i < 295; i++) step(s, { driver: {} }, 1 / 60)
  assert.equal(s.systems.engine, 0.82)
  for (let i = 0; i < 10; i++) step(s, { driver: {} }, 1 / 60)
  assert.deepEqual(s.systems, { engine: 1, tracks: 0.27, radio: 0.87 })
  assert.equal(s.repairs, 1)
})

test('une sauvegarde partielle ou illisible ne bloque pas le briefing', () => {
  const s = createSim('mission', 'clear', { operation: 'escorte' })
  const corrupt = [
    { vehicle: null },
    { livery: '' },
    { livery: ['olive'] },
    { operation: '' },
    { time: -1 },
    { time: Infinity },
    { truckZ: 1e6 },
    { truckGap: null },
    { truckLanes: -1 },
    { deliveries: 2 },
    { systems: null },
    { systems: { tracks: 0.4 } },
    { detour: 'route' },
    { radio: [null] },
    { workshop: true },
    { targets: s.targets.map(() => null) },
    { targets: s.targets.map((t) => ({ ...t, x: null })) },
    { trackLeft: null },
    { duel: {} },
  ]
  for (const changes of corrupt)
    assert.equal(
      readCheckpoint({ s: { ...s, ...changes }, role: 'driver' }),
      undefined,
      JSON.stringify(changes),
    )
  const restored = readCheckpoint({ s, role: 'driver', duty: { driver: 67, gunner: '3' } })
  assert.equal(restored.duty.driver, 67)
  assert.equal(restored.duty.gunner, 0)
})

test('les carnets endommagés conservent leurs données valides et les records Iris historiques', () => {
  const log = readLog({
    wins: 2,
    best: 54,
    distance: 'erreur',
    history: [null, {}],
    surveys: { orne: 'abc' },
    tours: null,
    seats: { driver: 2 },
    fleet: { belier: { systems: { radio: -1 }, services: 3, distance: 'abc' } },
    badges: ['pluie', 'pluie', 'inconnu'],
  })
  assert.deepEqual(log.history, [])
  assert.deepEqual(log.badges, ['pluie'])
  assert.deepEqual(log.tours.iris, { wins: 2, best: 54 })
  assert.equal(log.fleet.belier.services, 3)
  assert.equal(log.fleet.belier.distance, 0)
  assert.equal(log.seats.driver, 2)
  record(log, outing())
  assert.equal(log.distance, 3440)
})

test('inspection en campagne • R vise la pièce devant le joueur et respecte son usure actuelle', () => {
  const s = createSim()
  s.systems = { engine: 0.7, tracks: 0.8, radio: 1 }
  step(s, { driver: { actions: ['repair', 'service:radio'] } }, 1 / 60)
  assert.equal(s.incident, false)
  step(s, { driver: { actions: ['repair', 'service:tracks'] } }, 1 / 60)
  assert.equal(s.fault, 'tracks')
  assert.equal(s.systems.tracks, 0.8)
  for (let i = 0; i < 310; i++) step(s, { driver: {} }, 1 / 60)
  assert.equal(s.systems.tracks, 1)
  step(s, { driver: { actions: ['repair'] } }, 1 / 60)
  assert.equal(s.fault, 'engine')
})
