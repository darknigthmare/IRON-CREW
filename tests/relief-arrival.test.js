import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { readCheckpoint } from '../src/career.js'
import { terrainFor } from '../src/terrain.js'
import { passengerPose, ramp, unloadTime } from '../src/passengers.js'
import { advanceConvoy, convoyLabel, truckContact, truckPose } from '../src/convoy.js'
import {
  fieldAction,
  fieldBlocked,
  interventionActions,
  issueIntervention,
  updateIntervention,
  validInterventionSave,
  evacueePose,
  refugePath,
  refugePoint,
} from '../src/interventions.js'
import { hoist, loadTrolley, stepTrolley, cartFrame, bench } from '../src/trolley.js'

const terrain = terrainFor('delta')
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('Palan • dégagement, reprise, pose et contrôle des deux tendeurs', (t) => {
  let saved = JSON.stringify({
    travel: bench.run,
    started: true,
    speed: 0,
    requested: false,
    reach: 0,
    brakes: 3,
  })
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { setItem: (k, v) => (saved = v), getItem: () => saved },
  })
  t.after(() =>
    descriptor
      ? Object.defineProperty(globalThis, 'localStorage', descriptor)
      : delete globalThis.localStorage,
  )
  const s = { workshop: true, vehicle: 'belier', time: 0 }
  loadTrolley(s)
  assert.equal(s.trolley.lift, 0)
  const console = { x: hoist.control.x + 0.69, z: hoist.control.z }
  const press = (p) => {
    assert.ok(!fieldBlocked(s, p.x, p.z))
    assert.ok(!terrain.blocked(p.x, p.z, 0.35))
    return fieldAction(s, p)
  }
  s.trolley.brakes = 1
  assert.match(press(console), /verrouillé/)
  assert.equal(s.trolley.loaded, false)
  s.trolley.brakes = 3
  press(console)
  assert.equal(s.trolley.loaded, true)
  const lane = { x: hoist.deck.x, z: bench.z - 1.6 }
  assert.ok(!fieldBlocked(s, lane.x, lane.z))
  stepTrolley(s, lane, 1)
  assert.equal(s.trolley.lift, 0)
  assert.equal(s.trolley.paused, true)
  assert.equal(fieldAction(s, { x: -5, z: 820 }), undefined)
  let p = cartFrame(s.trolley)
  while (s.trolley.lift < hoist.time) {
    stepTrolley(s, console, 0.05)
    const next = cartFrame(s.trolley)
    assert.ok(dist(p, next) < 0.15 && Math.abs(p.y - next.y) < 0.12)
    if (next.z < bench.z && next.z > hoist.deck.z) assert.ok(next.y > 2 && next.rigged)
    if (s.trolley.lift >= 5 && s.trolley.lift < 5.05) {
      loadTrolley(s)
      assert.ok(Math.abs(s.trolley.lift - 5) < 0.1)
    }
    p = next
  }
  assert.equal(dist(p, hoist.deck), 0)
  assert.ok(Math.abs(p.y + 0.046 - hoist.deck.y) < 1e-8)
  assert.ok(!p.rigged)
  for (const [i, tie] of p.ties.entries()) {
    const w = { x: tie.x + (i ? 0.57 : -0.57), z: tie.z }
    press(w)
    press(w)
    loadTrolley(s)
    assert.equal(s.trolley.straps, i ? 3 : 1)
  }
  const done = JSON.parse(saved)
  press(console)
  assert.equal(s.trolley.started, false)
  saved = JSON.stringify({ ...done, lift: hoist.time - 0.1 })
  loadTrolley(s)
  assert.equal(s.trolley.started, false)
})

const noop = () => {}
function ready(team) {
  const s = createSim('mission', 'rain', {
    operation: 'escorte',
    mapId: 'delta',
    interventions: true,
    flood: true,
  })
  const goal = s.route[3]
  Object.assign(s, {
    goal,
    stage: 3,
    duty: 'beacons',
    transportReady: true,
    sampled: true,
    sampleAt: 2,
    water: 24,
    stakes: 2,
    crossing: 'bac',
    phase: 'playing',
    arrived: true,
    atStop: 1,
    x: goal.x,
    z: goal.z + 5,
    dispatched: true,
    truckZ: goal.z + 22,
    truckGap: 22,
    time: 310,
  })
  assert.equal(issueIntervention(s, 'aid' + team), true)
  assert.equal(s.evacOrder, team)
  assert.ok(interventionActions(s).some((a) => a.id === 'delegate'))
  return s
}
function tick(s, n = 1, w) {
  let complete
  while (n--) {
    s.time += 0.05
    if (s.evacuated) advanceConvoy(s, terrain, 0.05, noop)
    complete = updateIntervention(s, w ? { commander: { outside: true, walker: w } } : {}, 0.05, noop)
  }
  return complete
}
function restore(s) {
  assert.ok(validInterventionSave(s))
  return readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' }))).s
}
for (const [team, i] of [
  ['Iris', 0],
  ['Atlas', 2],
])
  test('Refuge • arrêt, hayon, appuis, attente et arrivée · ' + team, () => {
    let s = ready(team)
    tick(s, 600)
    assert.ok(s.evacuated && !s.truckParked)
    assert.match(fieldAction(s, s), /freinage/)
    assert.equal(s.gateTime, undefined)
    tick(s, 230)
    assert.ok(s.truckParked && !s.truckSpeed)
    assert.equal(s.gateTime, undefined)
    assert.match(convoyLabel(s), /camion arrêté/)
    const t = truckPose(s)
    const lock = refugePoint(s)
    const w = { x: lock.x + 0.5, z: lock.z + 0.3 }
    const reachable = (p) =>
      !fieldBlocked(s, p.x, p.z) &&
      !truckContact(s, terrain, p.x, p.z, 0.35) &&
      !terrain.blocked(p.x, p.z, 0.35)
    assert.ok(reachable(w))
    assert.match(fieldAction(s, s), /verrou jaune/)
    assert.match(fieldAction(s, w), /déverrouillé/)
    assert.equal(s.gateTime, s.time)
    assert.match(convoyLabel(s), /rampe/)
    assert.equal(validInterventionSave({ ...s, gateTime: s.stopTime - 1 }), false)
    const toe = refugePoint(s)
    const meet = { x: toe.x, z: toe.z + 0.86 }
    assert.ok(reachable(meet))
    assert.ok(fieldBlocked(s, toe.x, toe.z))
    assert.match(fieldAction(s, meet), /en cours/)
    let last = passengerPose(s, i)
    for (let n = 0; n < Math.ceil(unloadTime / 0.05) + 1; n++) {
      tick(s, 1, w)
      if (n === 101) s = restore(s)
      const p = passengerPose(s, i)
      assert.ok(dist(p, last) < 0.04 && Math.abs(p.y - last.y) < 0.015)
      assert.ok(!evacueePose(s, i))
      if (p.y > 0 && p.y < ramp.deck) {
        assert.equal(p.clasp.weight, 1)
        assert.ok(p.feet.every((f) => Number.isFinite(f.height)))
      }
      last = p
    }
    assert.equal(last.y, 0)
    assert.match(fieldAction(s, meet), /leur côté/)
    assert.equal(passengerPose(s, i), null)
    const contact = evacueePose(s, i)
    const c = Math.cos(t.yaw),
      d = Math.sin(t.yaw)
    assert.ok(dist(contact, { x: t.x - c * last.x + d * last.z, z: t.z - d * last.x - c * last.z }) < 1e-6)
    tick(s, 60, w)
    assert.ok(s.refugeWaiting)
    assert.equal(s.refugeDistance, 0)
    assert.match(convoyLabel(s), /en route/)
    assert.equal(validInterventionSave({ ...s, refugeDistance: 1e6 }), false)
    const route = refugePath(s)
    let previous = contact
    for (let n = 0; n < 900 && !s.refugeDone; n++) {
      const p = refugePoint(s)
      const follow = Array.from({ length: 16 }, (_, j) => ({
        x: p.x + 2.1 * Math.cos((j * Math.PI) / 8),
        z: p.z + 2.1 * Math.sin((j * Math.PI) / 8),
      })).find(reachable)
      assert.ok(follow, 'Aucun accès à pied à ' + JSON.stringify(p))
      assert.equal(tick(s, 1, follow), false)
      if (n === 81) s = restore(s)
      const a = evacueePose(s, i),
        b = evacueePose(s, i + 1)
      assert.ok(dist(a, previous) < 0.085)
      assert.ok(Math.abs(dist(a, b) - 2 * ramp.side) < 1e-7)
      previous = a
    }
    assert.equal(s.refugeDistance, route.at(-1).at)
    assert.ok(s.refugeDone)
    assert.equal(s.refugeDoor, 1)
    assert.match(convoyLabel(s), /à l’abri/)
    assert.equal(tick(s, 1, w), false)
    assert.equal(tick(s), true)
  })
test('Refuge • déléguer en cours de route sans bloquer la partie', () => {
  const s = ready('Iris')
  tick(s, 870)
  assert.ok(issueIntervention(s, 'delegate'))
  assert.ok(tick(s, 1300))
  assert.ok(s.refugeDone)
})
