import test from 'node:test'
import assert from 'node:assert/strict'
import { MAPS, terrainFor } from '../src/terrain.js'
import { skyBlend } from '../src/sky-cycle.js'
import { getRoute, routeMetres, remainingMetres } from '../src/missions.js'
import { step, createSim } from '../src/sim.js'
import { readCheckpoint } from '../src/career.js'
import { decodeSnapshot, encodeSnapshot } from '../src/net.js'

const send = (...actions) => ({ commander: { actions } })
const hydrate = (s) => readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' }))).s
const driveUntil = (s, condition, max) => {
  const end = s.time + max
  while (s.phase === 'playing' && !condition(s) && s.time < end) step(s, {}, 1 / 20)
  assert.ok(condition(s), [s.mapId, s.goal.label, s.phase, s.objective, s.time, s.z].join(' • '))
}

for (const { id } of MAPS) {
  const t = terrainFor(id)
  test(id + ' • carré de 8 km, routes continues au mètre, accès aux nouveaux hameaux', () => {
    const { minX, maxX, minZ, maxZ } = t.bounds
    assert.equal(maxX - minX, 8000)
    assert.equal(maxZ - minZ, 8000)
    assert.ok(t.blocked(maxX, 0) && t.blocked(minX, 0) && t.blocked(0, maxZ) && t.blocked(0, minZ))
    assert.equal(t.route.length, 8)
    assert.equal(t.branches.length, 5)
    assert.ok(t.buildings.filter((b) => b.z < -1000).length > 35)
    for (const [i, xAt] of [t.roadX, t.alternateX].entries()) {
      let d = 0
      for (let z = t.garage.z - 1; z >= t.route.at(-1).z; z--) {
        const x = xAt(z)
        assert.ok(t.onRoad(x, z))
        assert.ok(!t.blocked(x, z, 3.8))
        const flat = Math.hypot(xAt(z + 1) - x, 1)
        const rise = t.height(x, z) - t.height(xAt(z + 1), z + 1)
        assert.ok(Math.abs(rise) / flat < 0.2)
        d += flat
      }
      const stops = getRoute('traversee', undefined, id)
      assert.ok(d > 10000)
      assert.ok(Math.abs(d - routeMetres(stops, id, !!i)) < 0.001)
      assert.ok(Math.abs(d * 2 - 100 - routeMetres(getRoute('endurance', undefined, id), id, !!i)) < 0.001)
    }
  })
  test(id + ' • le choix réel de la voie détermine l’incident et survit à la reprise', () => {
    const b = t.branches[3]
    for (const bis of [true, false]) {
      const s = createSim('mission', 'clear', { operation: 'traversee', mapId: id, branch: !bis })
      const stage = s.route.findIndex((p) => p.fault === 'tracks')
      const z = (b.start + b.end) / 2 + 0.05
      const x = bis ? b.xAt(z) : t.roadX(z)
      Object.assign(s, { stage, goal: s.route[stage], x, z, y: t.height(x, z), branchActive: bis, speed: 5 })
      const saved = hydrate(s)
      step(saved, {}, 1 / 20)
      assert.equal(saved.incident, !bis)
      assert.equal(saved.decision, bis ? 'detour' : 'damaged')
      assert.equal(saved.serviced, true)
      assert.ok(remainingMetres(saved) > 0)
      driveUntil(saved, (s) => s.phase === 'won', 450)
      assert.equal(saved.repairs, Number(!bis))
    }
  })
  test(id + ' • l’académie dessert le dernier site puis le pas de tir sans téléportation', () => {
    const s = createSim('training', 'rain', { mapId: id })
    const initial = structuredClone(s)
    step(s, send('visit:7', 'branch'), 1 / 20)
    const snapshot = decodeSnapshot(initial, encodeSnapshot(initial, s, {}))
    assert.deepEqual(snapshot, s)
    assert.deepEqual(s.goal, t.route[7])
    assert.equal(s.z, t.garage.z)
    assert.ok(!s.hold)
    driveUntil(s, (s) => s.arrived, 1000)
    assert.ok(s.distance > 11000)
    assert.equal(s.shots, 0)
    step(s, send('visit:range', 'branch'), 1 / 20)
    driveUntil(s, (s) => s.hits === 3, 1000)
    assert.ok(s.distance > 21000)
    assert.ok(s.arrived)
    assert.equal(s.phase, 'playing')
  })
}
test('l’itinéraire libre respecte le rôle du chef, les exercices et la campagne', () => {
  const s = createSim('training')
  step(s, { commander: {}, driver: { actions: ['visit:6'] } }, 1 / 20)
  step(s, send('visit:12', 'visit:-1', 'visit:__proto__', 'visit:x'), 1 / 20)
  assert.deepEqual(s.goal, terrainFor().trainingGoal)
  const mission = createSim()
  step(mission, send('visit:7'), 1 / 20)
  assert.deepEqual(mission.goal, mission.route[0])
})
test('atelier • une réserve épuisée après le dernier disque peut rejoindre le ravitaillement', () => {
  const s = createSim('mission', 'rain', { operation: 'endurance', mapId: 'cimes' })
  const stage = s.route.findIndex((p) => p.task === 'supply')
  const goal = s.route[stage]
  Object.assign(s, {
    stage,
    goal,
    x: goal.x,
    z: goal.z,
    y: terrainFor(s.mapId).height(goal.x, goal.z),
    ammo: 0,
    round: '',
    time: 760,
  })
  for (const t of s.targets) if (t.stage < stage) t.down = true
  driveUntil(s, (v) => v.atStop > 3, 6)
  const resumed = hydrate(s)
  driveUntil(resumed, (v) => v.stage > stage, 6)
  assert.equal(resumed.resupplied, 19)
  assert.equal(resumed.ammo, 19)
  assert.equal(resumed.systems.engine, 1)
  assert.equal(resumed.systems.tracks, 1)
  assert.equal(resumed.phase, 'playing')
  Object.assign(resumed, { ammo: 0, round: '', carried: '' })
  step(resumed, {}, 1 / 20)
  assert.equal(resumed.phase, 'lost')
})
test('lumière • transition continue et réversible sur les 90 secondes du demi-tour', () => {
  const s = createSim('mission', 'dusk', { operation: 'endurance', mapId: 'delta' })
  Object.assign(s, { departureWeather: 'rain', skyStart: 721 })
  for (const [delta, rain] of [
    [0, 1],
    [45, 0.5],
    [90, 0],
    [180, 0],
    [45, 0.5],
  ]) {
    s.time = s.skyStart + delta
    assert.deepEqual(skyBlend(hydrate(s)), { rain, dusk: 1 - rain })
  }
})
