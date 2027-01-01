import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { bendSpeed, nextBranch, routeX, wrongWay } from '../src/crew-ai.js'
import { MAPS, terrainFor } from '../src/terrain.js'
import { DEFAULT_CUSTOM } from '../src/missions.js'
import { readCheckpoint } from '../src/career.js'

const dt = 1 / 30

function patrol(mapId) {
  const custom = { ...DEFAULT_CUSTOM, sites: [7, 0], returnHome: false }
  return createSim('mission', 'rain', { mapId, operation: 'custom', custom })
}

for (const { id } of MAPS) {
  test(id + ' • prochaine voie selon la tournée et relève en pleine courbe dans les deux sens', () => {
    const t = terrainFor(id)
    const s = patrol(id)
    for (const stage of [0, 1]) {
      s.stage = stage
      s.goal = s.route[stage]
      const order = stage ? t.branches.toReversed() : t.branches
      for (const [i, b] of order.entries()) {
        s.z = stage ? b.end - 10 : b.start + 10
        assert.equal(nextBranch(s, t), b)
        const z = (b.end + b.start) / 2
        for (const secondary of [false, true]) {
          const at = secondary ? b.xAt : t.roadX
          const x = at(z)
          const dz = stage ? 1 : -1
          // Le joueur suit la voie opposée à celle demandée par son chef.
          const handover = {
            ...s,
            x,
            z,
            y: t.height(x, z),
            yaw: Math.atan2(at(z + dz) - x, -dz),
            branch: !secondary,
          }
          step(handover, { driver: {} }, dt)
          assert.equal(handover.branchActive, secondary)
          assert.equal(routeX(handover, t, z), x)
          const next = order[i + 1] ?? (stage ? undefined : b)
          assert.equal(nextBranch(handover, t), next)
          const restored = readCheckpoint(JSON.parse(JSON.stringify({ role: 'gunner', s: handover }))).s
          for (let k = 0; k < 120; k++) step(restored, {}, dt)
          assert.ok(restored.distance > 0)
          assert.equal(restored.branchActive, secondary)
          assert.ok(Math.abs(restored.x - at(restored.z)) < 4)
        }
      }
    }
  })
}

test('interphone • une consigne par embranchement et inversion du côté au retour', () => {
  const t = terrainFor()
  const b = t.branches[1]
  const s = patrol(t.id)
  s.branch = true
  for (const stage of [0, 1]) {
    const z = stage ? b.end - 95 : b.start + 95
    const x = t.roadX(z)
    Object.assign(s, { x, z, y: t.height(x, z), stage, goal: s.route[stage], yaw: stage ? Math.PI : 0 })
    for (let i = 0; i < 180; i++) step(s, {}, dt)
    const messages = s.radio.filter((m) => m.text.startsWith('À la fourche'))
    assert.equal(messages.length, stage + 1)
    assert.ok(messages.at(-1).text.includes(b.name))
    assert.match(messages.at(-1).text, stage ? /à gauche/ : /à droite/)
  }
})

test('interphone • le kilométrage annoncé suit la route choisie et survit à la sauvegarde', () => {
  const s = patrol('delta')
  s.branch = true
  for (let i = 0; i < 50 * 30; i++) step(s, {}, dt)
  const saved = readCheckpoint(JSON.parse(JSON.stringify({ role: 'gunner', s }))).s
  for (const run of [s, saved]) {
    for (let i = 0; i < 90 * 30; i++) step(run, {}, dt)
    const messages = run.radio.filter((m) => m.text.includes('km par la route'))
    assert.equal(messages.length, 2)
    assert.ok(messages.every((m) => m.text.includes(run.goal.label)))
    assert.match(messages[0].text, /11,\d km/)
    assert.match(messages[1].text, /10,\d km/)
  }
  assert.deepEqual(saved, s)
})

test('le navigateur suit le lacet même lorsque la distance à vol d’oiseau augmente', () => {
  const t = terrainFor()
  const b = t.branches.at(-1)
  const z = -5642
  const x = b.xAt(z)
  const s = patrol(t.id)
  Object.assign(s, {
    x,
    z,
    y: t.height(x, z),
    speed: 9,
    time: 2,
    engine: true,
    yaw: Math.atan2(b.xAt(z - 16) - x, 16),
  })
  const distance = () => Math.hypot(s.goal.x - s.x, s.goal.z - s.z)
  const start = distance()
  for (let n = 0; n < 120; n++) {
    const heading = Math.atan2(b.xAt(s.z - 16) - s.x, 16)
    step(s, { driver: { drive: 0.53, steer: (heading - s.yaw) * 2.5 } }, dt)
  }
  assert.ok(distance() > start)
  assert.ok(s.z < z && s.branchActive)
  assert.equal(wrongWay(s, t), false)
  assert.equal(wrongWay({ ...s, yaw: s.yaw + Math.PI }, t), true)
  assert.ok(!s.radio.some((m) => m.text.includes('éloigne')))
})

test('le conducteur anticipe un virage enneigé et respecte l’allure de patrouille', () => {
  const t = terrainFor('cimes')
  const s = patrol(t.id)
  s.z = t.branches.at(-1).end + 17
  s.branchActive = true
  const snow = bendSpeed(s, t)
  s.weather = 'clear'
  assert.ok(snow < bendSpeed(s, t))
  assert.ok(snow < 14 && snow > 8)
  const crew = createSim('mission', 'rain', { operation: 'endurance' })
  for (let n = 0; n < 6 * 30; n++) step(crew, {}, dt)
  assert.equal(crew.speed, 8)
  for (let n = 0; n < 2 * 30; n++) step(crew, { driver: { drive: 1 } }, dt)
  assert.ok(crew.speed > 8)
})

test('le relief influe sur la relance et le freinage en pente, sans recul à l’arrêt', () => {
  const t = terrainFor('cimes')
  const z = -1650
  const x = t.roadX(z)
  function slope(direction) {
    const s = createSim('training', 'clear', { mapId: t.id })
    Object.assign(s, {
      x,
      z,
      y: t.height(x, z),
      engine: true,
      yaw: direction + Math.atan2(t.roadX(z - 1) - x, 1),
    })
    for (let n = 0; n < 30; n++) step(s, { driver: {} }, dt)
    assert.equal(s.distance, 0)
    for (let n = 0; n < 30; n++) step(s, { driver: { drive: 1 } }, dt)
    const speed = s.speed
    s.speed = 10
    const start = s.distance
    for (let n = 0; n < 3 * 30; n++) step(s, { driver: { actions: ['brake'] } }, dt)
    assert.equal(s.speed, 0)
    return { speed, stopping: s.distance - start }
  }
  const up = slope(0),
    down = slope(Math.PI)
  assert.ok(up.speed < down.speed)
  assert.ok(up.stopping < down.stopping)
})
