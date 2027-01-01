import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step, aimAt, ROLES, MISSION_SECONDS, TURN_RATE, LIFT_RATE } from '../src/sim.js'
import { roadX, height, blocked } from '../src/terrain.js'

const dt = 1 / 30
const tap = (...actions) => ({ actions })
const axis = (value) => Math.max(-1, Math.min(1, value))
function run(s, seconds, inputs = {}) {
  for (let i = 0; i < Math.round(seconds / dt); i++) step(s, inputs, dt)
}

// A repeatable input-only playthrough. Driving uses the road and poles,
// the gunner only reacts to a call from the commander. No teleports.
function play(s, role) {
  switch (role) {
    case 'driver': {
      if (s.incident) return tap('repair')
      const d = Math.hypot(s.goal.x - s.x, s.goal.z - s.z)
      if (d < 21 || s.arrived) return tap('brake')
      if (!s.engine) return tap('engine')
      const heading = Math.atan2(roadX(s.z - 18) - s.x, 18)
      return { steer: axis((heading - s.yaw) * 2.5), drive: 0.68 }
    }
    case 'gunner': {
      const t = s.targets[s.marked]
      if (!t) return tap()
      const { turn, lift } = aimAt(s, t)
      if (s.round && Math.hypot(turn, lift) < 0.003) return tap('fire')
      return { turn: axis(turn / dt / TURN_RATE), lift: axis(lift / dt / LIFT_RATE) }
    }
    case 'loader':
      if (!s.carried) return tap(s.shots % 2 ? 'he' : 'ap')
      if (!s.round && !s.loading) return tap('load')
      return tap()
    case 'commander':
      if (s.time === 0 || s.hold) return tap('order')
      if (s.arrived && s.marked < 0 && !s.incident) return tap('mark')
      return tap()
  }
}

for (const crew of [...ROLES.map((r) => [r]), ROLES]) {
  test('mission complète — ' + crew.join(' + '), () => {
    const s = createSim()
    const stages = new Set()
    let repaired = false,
      rescued = false
    for (let i = 0; i < 250 / dt && s.phase === 'playing'; i++) {
      const inputs = Object.fromEntries(crew.map((role) => [role, play(s, role)]))
      if (s.incident && !s.repair) {
        inputs[crew[0]] = tap('repair')
        repaired = true
      }
      step(s, inputs, dt)
      stages.add(s.stage)
      if (s.rescued && s.stage === 2) rescued = true
      assert.equal(s.y, height(s.x, s.z))
      assert.equal(blocked(s.x, s.z), false)
    }
    assert.equal(s.phase, 'won', JSON.stringify(s))
    assert.deepEqual([...stages], [0, 1, 2, 3])
    assert.ok(repaired && rescued)
    assert.equal(s.hits, 5)
    assert.equal(s.shots, 5)
    assert.ok(s.distance > 1640 && s.distance < 1800)
    assert.ok(s.radio.length <= 6)
    const snapshot = structuredClone(s)
    step(s, { gunner: tap('fire') }, dt)
    assert.deepEqual(s, snapshot, 'state is terminal')
  })
}

test('moteur, inertie, frein et mur arrière du garage', () => {
  const s = createSim('training')
  run(s, 1, { driver: { drive: 1 } })
  assert.equal(s.distance, 0)
  step(s, { driver: tap('engine') }, dt)
  run(s, 1, { driver: { drive: 1 } })
  assert.ok(s.speed > 0 && s.speed < 5)
  step(s, { driver: tap('brake') }, dt)
  run(s, 1, { driver: {} })
  assert.equal(s.speed, 0)
  run(s, 8, { driver: { drive: -1 } })
  assert.ok(s.z > 830 && s.z < 832)
  assert.equal(blocked(s.x, s.z), false)
})

test('le conducteur IA reprend derrière un bâtiment sans franchir les murs', () => {
  for (const [x, z] of [
    [-176, 682],
    [0, 849],
    [25, 820],
  ]) {
    const s = { ...createSim(), x, z, y: height(x, z) }
    for (let i = 0; i < 90 / dt && s.stage === 0; i++) {
      step(s, {}, dt)
      assert.equal(blocked(s.x, s.z), false)
    }
    assert.equal(s.stage, 1)
  }
})

test('relève aux postes, écoutille, obus et animations intermédiaires sérialisables', () => {
  const s = createSim('training')
  step(s, { gunner: tap('hatch', 'he', 'engine') }, dt)
  assert.equal(s.carried, '')
  assert.ok(!s.hatchOpen && !s.engine)
  step(s, { commander: tap('hatch'), loader: tap('he'), gunner: tap('fire') }, dt)
  step(s, { commander: {}, loader: tap('load') }, dt)
  run(s, 0.3, { loader: {}, commander: {} })
  assert.ok(s.hatch > 0 && s.hatch < 1)
  assert.ok(s.loading > 0 && s.loading < 1)
  assert.equal(s.carried, 'HE')
  assert.ok(s.recoil > 0)
  const copy = JSON.parse(JSON.stringify(s))
  run(s, 3)
  run(copy, 3)
  assert.deepEqual(copy, s)
  assert.equal(s.hatch, 1)
  assert.equal(s.round, 'HE')
  assert.equal(s.carried, '')
  assert.equal(s.recoil, 0)
})

test('académie libre, munitions illimitées et cibles réarmables', () => {
  const s = createSim('training')
  run(s, 10)
  assert.equal(s.distance, 0)
  step(s, { loader: tap('order') }, dt)
  run(s, 25)
  assert.equal(s.hits, 3)
  assert.equal(s.ammo, 18)
  step(s, { driver: tap('reset') }, dt)
  assert.ok(s.targets.every((t) => !t.down))
  run(s, 15)
  assert.equal(s.hits, 6)
  assert.equal(s.phase, 'playing')
})

test('échecs distincts en cas de retard ou de réserve épuisée', () => {
  const late = createSim()
  run(late, MISSION_SECONDS + 1, { driver: {} })
  assert.equal(late.phase, 'lost')
  assert.match(late.outcome, /Délai/)
  const empty = createSim()
  for (let i = 0; i < 19; i++) {
    step(empty, { driver: {}, gunner: tap('fire') }, dt)
    run(empty, 3, { driver: {}, gunner: {} })
  }
  assert.equal(empty.shots, 19)
  assert.equal(empty.phase, 'lost')
  assert.match(empty.outcome, /munitions/)
})
