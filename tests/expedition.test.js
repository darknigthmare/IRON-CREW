import test from 'node:test'
import assert from 'node:assert/strict'
import { MAPS, terrainFor } from '../src/terrain.js'
import { createSim } from '../src/sim.js'
import { FrameTimes, Resolution } from '../src/resolution.js'
import { record, sectorLog, completed, freshLog } from '../src/career.js'
import { Survey, surveyTotal } from '../src/survey.js'
import { OPERATIONS } from '../src/missions.js'

test('migration du palmarès antérieur et dix-huit opérations sans écraser les records locaux', () => {
  const log = freshLog()
  delete log.sectors
  log.tours.iris = { best: 310, wins: 1 }
  assert.equal(completed(sectorLog(log, 'orne')), 1)
  assert.equal(completed(sectorLog(log, 'cimes')), 0)
  for (const mapId of ['delta', 'cimes', 'orne']) {
    for (const { id: operation } of OPERATIONS) {
      const s = createSim('mission', 'clear', { operation, mapId })
      s.time = mapId === 'orne' ? 324 : 268
      s.phase = 'won'
      record(log, { s, runId: mapId + '-' + operation, role: 'driver', duty: { driver: 10 } })
      assert.equal(log.history[0].mapId, mapId)
    }
    assert.equal(completed(sectorLog(log, mapId)), OPERATIONS.length)
  }
  assert.deepEqual(log.sectors.orne.iris, { best: 310, wins: 2 })
  assert.deepEqual(log.sectors.cimes.iris, { best: 268, wins: 1 })
  assert.equal(log.tours.iris.best, 268)
  assert.deepEqual(log.badges, ['explorateur', 'atlas', 'grandNord'])
})
test('les vingt et un relevés sont accessibles, personnels et obligent à quitter la route principale', () => {
  const log = freshLog()
  const notifications = []
  const survey = new Survey(log, (label, n) => notifications.push([label, n]))
  for (const { id } of MAPS) {
    const t = terrainFor(id)
    const s = createSim('training', 'clear', { mapId: id })
    for (const p of t.survey) {
      const x = p.kind === 'fork' ? p.x : p.x - 16
      assert.ok(!t.blocked(x, p.z, 2.5), p.label)
      assert.ok(Math.abs(t.roadX(p.z) - p.x) > 25)
      const previous = surveyTotal(log)
      Object.assign(s, { x, z: p.z, time: 30, speed: 5 })
      survey.update(s)
      s.speed = 0
      s.time += 3
      survey.update(s)
      s.time += 2.99
      survey.update(s)
      assert.equal(surveyTotal(log), previous)
      s.time += 0.1
      survey.update(s)
      s.time += 4
      survey.update(s)
      assert.equal(surveyTotal(log), previous + 1)
    }
  }
  assert.equal(notifications.length, 21)
  assert.deepEqual(log.badges, ['eclaireur', 'veilleur'])
  assert.equal(surveyTotal(JSON.parse(JSON.stringify(log))), 21)
})
test('relevé à pied, sortie du rayon et exclusion de la campagne', () => {
  const log = freshLog(),
    survey = new Survey(log, () => {})
  const s = createSim()
  const { x, z } = terrainFor().survey[0]
  for (const mode of ['mission', 'training']) {
    s.mode = mode
    for (const [time, dx] of [
      [1, -20],
      [3, -29],
      [4, -20],
      [5, -20],
      [8, -20],
    ]) {
      s.time = time
      survey.update(s, { x: x + dx, z })
      assert.equal(surveyTotal(log), Number(mode === 'training' && time === 8))
    }
  }
})
test('les diagnostics conservent les ralentissements et excluent le menu de pause', () => {
  const t = new FrameTimes()
  assert.equal(t.summary(), null)
  let now = 0
  t.submit(now)
  for (let i = 0; i < 270; i++) {
    now += i > 250 ? 72 : 16
    t.submit(now)
  }
  assert.deepEqual(t.summary(), { n: 240, median: 16, p95: 72 })
  t.resume()
  t.submit(40000)
  assert.deepEqual(t.summary(), { n: 240, median: 16, p95: 72 })
})
test('le régulateur répond aux saccades récurrentes et ignore un pic isolé', () => {
  const r = new Resolution()
  for (const dt of [0, -5, Infinity, NaN, 0.3]) assert.equal(r.observe(dt), false)
  r.observe(0.2)
  for (let i = 0; i < 125; i++) r.observe(0.016)
  assert.equal(r.scale, 1)
  for (let i = 0; i < 210; i++) r.observe(i % 6 === 0 ? 0.045 : 0.016)
  assert.ok(r.scale < 1)
})
