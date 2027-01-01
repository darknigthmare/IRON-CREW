import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { VEILLE, getRoute, missionBrief } from '../src/missions.js'
import { readCheckpoint, freshLog, record, operationFor } from '../src/career.js'
import { fieldAction, fieldHint, fieldBlocked } from '../src/interventions.js'
import { veilleArrival } from '../src/veille.js'
import { veillePost, veilleBeacon, cornichePoint, shelterPoint, porticoPoint } from '../src/veille-site.js'
import { sightAngles, opticalContact } from '../src/pathfinder.js'
import { Recorder } from '../src/recorder.js'

const terrain = terrainFor('cimes')
const post = veillePost(terrain).map((w) => ({ x: w.x - 1.05, z: w.z }))
const create = (vehicle = 'belier') =>
  createSim('mission', 'night', { mapId: 'cimes', operation: 'veille', vehicle })
const dt = 1 / 60
const coast = (s, inputs = {}, seconds = 1) => {
  for (let i = 0; i < seconds * 60; i++) step(s, inputs, dt)
}
const chief = (actions = [], binoculars) => ({ commander: { actions, binoculars } })
function atPost() {
  const s = create()
  Object.assign(s, {
    x: s.goal.x,
    z: s.goal.z,
    y: terrain.height(s.goal.x, s.goal.z),
    time: 52,
    arrived: true,
  })
  return s
}

test('Cimes • la variante nocturne garde ses trois haltes et ne débloque pas une autre campagne', () => {
  const s = create()
  assert.deepEqual(operationFor('veille'), VEILLE)
  assert.match(missionBrief('veille', 'cimes'), /jumelles/)
  assert.equal(s.night, true)
  assert.equal(s.weather, 'rain')
  assert.equal(s.targets.length, 0)
  assert.deepEqual(s.route, getRoute('veille', null, 'cimes'))
  assert.deepEqual(s.route[1], cornichePoint(terrain))
  assert.throws(() => createSim('mission', 'night', { mapId: 'orne', operation: 'veille' }))
  const log = freshLog()
  record(log, { s: { ...s, phase: 'won' }, runId: 'feux', role: 'commander', duty: {} })
  assert.equal(log.wins, 1)
  assert.equal(log.history[0].op, 'veille')
  assert.deepEqual(log.tours, {})
})

test('Cimes • chaque agent attend une remise distincte à pied, conservée dans le film et la sauvegarde', () => {
  const s = atPost()
  const tape = new Recorder()
  tape.add(s)
  assert.match(fieldHint(s, post[1]), /R · remettre/)
  assert.equal(s.lamps, 0)
  assert.ok(fieldBlocked(s, post[1].x + 1.05, post[1].z, 0.35))
  assert.equal(fieldBlocked(s, post[1].x, post[1].z, 0.35), false)
  fieldAction(s, s)
  s.speed = 1
  fieldAction(s, post[0])
  s.speed = 0
  fieldAction(s, { ...post[0], x: post[0].x + 2.42 })
  assert.equal(s.lamps, 0)
  fieldAction(s, post[1])
  fieldAction(s, post[1])
  assert.equal(s.lamps, 2)
  assert.equal(s.firstLight, undefined)
  assert.equal(s.secondLight, s.time)
  s.time++
  tape.add(s)
  assert.equal(tape.at(0).lamps, 0)
  assert.equal(tape.at(1).lamps, 2)
  const saved = readCheckpoint({ role: 'driver', s: structuredClone(s) })
  assert.equal(saved.s.lamps, 2)
  fieldAction(saved.s, post[0])
  assert.equal(saved.s.lamps, 3)
  assert.ok(saved.s.secondLight < saved.s.firstLight)
  for (const extra of [
    { lamps: 4 },
    { night: false },
    { stage: 2 },
    { mapId: 'delta' },
    { glints: -1 },
    { glints: 2 },
    { secondLight: 'test' },
    { secondLight: 9999 },
    { firstLight: 0 },
  ])
    assert.equal(readCheckpoint({ role: 'driver', s: { ...s, ...extra } }), undefined)
})

test('Cimes • la visée exige deux remises, un poste occupé, la trappe ouverte et les jumelles sur le bon feu', () => {
  const s = atPost()
  const signal = veilleBeacon(terrain)
  const confirm = () => step(s, chief(['mark'], sightAngles(s, signal)), dt)
  fieldAction(s, post[0])
  confirm()
  assert.equal(s.stage, 0)
  fieldAction(s, post[1])
  confirm()
  assert.equal(s.stage, 0)
  coast(s, { driver: { outside: true } }, 5)
  assert.equal(s.stage, 0)
  assert.equal(s.hatch, 0)
  step(s, chief(['hatch']), dt)
  coast(s, chief(), 1.1)
  assert.equal(s.hatch, 1)
  step(s, chief(['mark']), dt)
  step(s, chief(['mark'], { yaw: 0.48, pitch: 0 }), dt)
  const edge = sightAngles(s, signal)
  edge.yaw += 0.06
  assert.equal(opticalContact(s, terrain, edge)?.kind, 'beacon')
  step(s, chief(['mark'], edge), dt)
  assert.equal(s.stage, 0)
  Object.assign(s, { yaw: 0.31, turret: -0.61, roll: -0.078, pitch: 0.056 })
  confirm()
  assert.equal(s.stage, 1)
  assert.equal(s.glints, 1)
  assert.equal(s.branch, true)
  assert.equal(s.reports, 1)
  step(s, chief(['branch']), dt)
  assert.equal(s.branch, true)
  assert.ok(s.radio.some((message) => message.role === 'radio' && message.text.includes('voie balisée')))
  const gate = s.goal
  s.z = gate.z
  s.x = terrain.roadX(s.z)
  assert.equal(veilleArrival(s, Math.abs(s.x - gate.x)), false)
  s.x = gate.x
  s.speed = 1
  assert.equal(veilleArrival(s, 0), false)
})

for (const vehicle of ['belier', 'belierA']) {
  test('Cimes • la relève rejoint La Mine par le portique en conduite IA sur ' + vehicle, () => {
    let s = create(vehicle)
    const arrivals = new Set()
    let reloaded = false
    for (let i = 0; i < 160 * 60 && s.phase === 'playing'; i++) {
      if (s.arrived) {
        arrivals.add(s.stage)
        if (!s.lamps) for (const p of post) fieldAction(s, p)
      }
      if (!reloaded && s.glints === 1 && s.z < 300) {
        assert.equal(s.branchActive, true)
        s = readCheckpoint({ role: 'gunner', s: JSON.parse(JSON.stringify(s)) }).s
        reloaded = true
      }
      step(s, { gunner: { actions: [] } }, dt)
    }
    assert.equal(s.phase, 'won', JSON.stringify(s.radio))
    assert.deepEqual([...arrivals], [0, 1, 2])
    assert.equal(s.glints, 2)
    assert.equal(s.lamps, 3)
    assert.ok(s.distance > 1000)
    assert.ok(reloaded)
    assert.equal(s.hatch, 0)
  })
}

test('Cimes • le blindé et les piétons rencontrent le mât, le mobilier et les deux montants réels du portique', () => {
  const s = atPost()
  const gate = porticoPoint(terrain)
  const shelter = shelterPoint(terrain)
  const mast = veilleBeacon(terrain)
  for (const r of [0.35, 2.1]) {
    assert.ok(fieldBlocked(s, mast.x, mast.z, r))
    assert.ok(fieldBlocked(s, shelter.x - 0.25, shelter.z, r))
    assert.ok(fieldBlocked(s, shelter.x + 0.18, shelter.z + 2.22, r))
    assert.equal(fieldBlocked(s, gate.x, gate.z, r), false)
    for (const k of [-1, 1]) {
      const dx = k * gate.halfWidth * Math.cos(gate.yaw)
      const dz = -k * gate.halfWidth * Math.sin(gate.yaw)
      assert.ok(fieldBlocked(s, gate.x + dx, gate.z + dz, r))
    }
  }
})

test('Cimes • le feu est visible depuis les deux voies dans toute la zone de halte du Col Blanc', () => {
  const s = atPost()
  const target = veilleBeacon(terrain)
  s.hatch = 1
  let checked = 0
  for (let z = s.goal.z - 18; z <= s.goal.z + 18; z += 2) {
    for (let offset = -3; offset <= 3; offset++) {
      const x = terrain.roadX(z) + offset
      if (Math.hypot(s.goal.x - x, s.goal.z - z) >= 19) continue
      Object.assign(s, { x, z, y: terrain.height(x, z) })
      const contact = opticalContact(s, terrain, sightAngles(s, target))
      assert.equal(contact?.kind, 'beacon')
      assert.ok(contact.off < 0.001)
      checked++
    }
  }
  assert.ok(checked > 100)
})
