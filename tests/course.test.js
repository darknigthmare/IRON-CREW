import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { blocked, garage, height, roadX, route } from '../src/terrain.js'

test('corridor routier libre pour le châssis sur les quatre tronçons', () => {
  const lengths = [370, 385, 472, 476]
  for (const [index, goal] of route.slice(0, 4).entries()) {
    let length = 0
    for (let z = (route[index - 1] ?? garage).z; z > goal.z; z--) {
      const x = roadX(z),
        next = roadX(z - 1)
      assert.ok(!blocked(x, z, 3.8))
      length += Math.hypot(1, next - x, height(next, z - 1) - height(x, z))
    }
    assert.ok(Math.abs(length - lengths[index]) < 1)
  }
  assert.ok(blocked(route[2].x - 9.6, route[2].z + 1))
  assert.ok(blocked(route[3].x - 17, route[3].z - 6))
})

for (const weather of ['clear', 'dusk', 'rain']) {
  test('mission et reprise durant la réparation · ' + weather, () => {
    let state = createSim('mission', weather)
    let restored = false
    const halts = []
    for (let i = 0; i < 60 * 200 && state.phase === 'playing'; i++) {
      const parked = state.arrived
      const actions =
        state.hold || !i ? ['order'] : state.incident ? ['repair'] : state.arrived ? ['mark'] : []
      step(state, { commander: { actions } }, 1 / 60)
      if (!parked && state.arrived) halts.push(state.goal.label)
      if (!restored && state.incident && state.repair > 0.5) {
        state = JSON.parse(JSON.stringify(state))
        restored = true
        assert.equal(state.hits, 5)
        assert.equal(state.rescued, false)
        assert.equal(state.weather, weather)
      }
    }
    assert.deepEqual(
      halts,
      route.slice(0, 4).map((r) => r.label),
    )
    assert.ok(restored && state.rescued)
    assert.equal(state.phase, 'won')
    assert.ok(state.distance > 1690 && state.distance < 1700)
    assert.ok(state.time < 160)
  })
}

test('la pluie allonge le freinage et ne supprime pas la capacité à s’arrêter', () => {
  function stop(weather) {
    const s = createSim('training', weather)
    for (let i = 0; i < 360; i++) step(s, { driver: { drive: 1, actions: i ? [] : ['engine'] } }, 1 / 60)
    const start = s.z
    for (let i = 0; i < 180; i++) step(s, { driver: { actions: i ? [] : ['brake'] } }, 1 / 60)
    assert.equal(s.speed, 0)
    return start - s.z
  }
  assert.ok(stop('rain') > stop('clear'))
})
