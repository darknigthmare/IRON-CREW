import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Color, Matrix4 } from 'three'
import { platoonCrossings } from '../src/world-traffic.js'
import { createSim, step } from '../src/sim.js'
import { startPlatoon, tickPlatoon } from '../src/crew-world.js'
import { ordersFor, passageOrders } from '../src/crew-roles.js'
import { directDriver, GroundControl, inSight, placeGuide } from '../src/base-guide.js'
import { Base } from '../src/base.js'
import { truckPose } from '../src/convoy.js'
import { bridgeSite } from '../src/interventions.js'
import { terrainFor } from '../src/terrain.js'
import { hullBlocked } from '../src/hulls.js'

const dt = 1 / 30
const chief = (...actions) => ({ commander: { actions } })
function run(s, seconds, inputs = chief()) {
  for (let n = 0; n < seconds / dt; n++) step(s, inputs, dt)
}

function blockedLane(gap = 30) {
  const s = createSim('training', 'rain')
  s.platoon = { team: 'A', other: { x: 0, z: s.z - gap, yaw: 0, speed: 0, walkers: {} } }
  step(s, chief('visit:0'), dt)
  return s
}

test('passage • une seule demande après dix secondes, attente puis dégagement sans ordre fantôme', () => {
  const s = blockedLane()
  run(s, 7)
  assert.equal(s.speed, 0)
  assert.equal(s.passage.choice, 'pending')
  step(s, chief('seekPassage'), dt)
  assert.deepEqual(passageOrders(s), [])
  run(s, 25)
  const calls = s.radio.filter((m) => /Toujours bloqué/.test(m.text))
  assert.equal(calls.length, 1)
  assert.ok(calls[0].time - s.passage.since >= 10 && calls[0].time - s.passage.since < 10 + dt)
  assert.deepEqual(
    passageOrders(s).map((o) => o[0]),
    ['J', 'K'],
  )
  assert.deepEqual(ordersFor(s).slice(-2), passageOrders(s))
  assert.deepEqual(passageOrders(s, { driver: 'humain' }), [])
  step(s, { ...chief(), gunner: { actions: ['seekPassage'] } }, dt)
  assert.equal(s.passage.choice, 'ask')
  step(s, chief('waitPassage'), dt)
  const z = s.z
  run(s, 12)
  assert.equal(s.z, z)
  assert.equal(s.passage.choice, 'wait')
  s.platoon.other.x = 15
  run(s, 4)
  assert.ok(s.z < s.platoon.other.z)
  assert.equal(s.passage, null)
})

test('passage • détour autorisé et reprise sérialisée, refus entre les deux murs du hangar', () => {
  const s = blockedLane()
  run(s, 18)
  step(s, { gunner: { actions: ['seekPassage'] } }, dt)
  assert.ok(s.detour?.length)
  const saved = JSON.parse(JSON.stringify(s))
  for (const state of [s, saved]) {
    let offset = 0
    for (let i = 0; i < 20 / dt; i++) {
      step(state, { gunner: {} }, dt)
      assert.equal(hullBlocked(state, state.x, state.z), false)
      assert.ok(!terrainFor().blocked(state.x, state.z, 2.1))
      offset = Math.max(offset, Math.abs(state.x))
    }
    assert.ok(offset > 6)
    assert.ok(state.z < state.platoon.other.z - 40)
    assert.ok(Math.abs(state.x) < 1)
  }
  assert.equal(saved.z, s.z)
  const narrow = blockedLane(10)
  run(narrow, 15)
  step(narrow, chief('seekPassage'), dt)
  assert.equal(narrow.passage.choice, 'wait')
  assert.match(narrow.radio.at(-1).text, /Pas assez de place/)
  assert.ok(!narrow.detour?.length)
  step(narrow, { driver: { drive: -1 } }, dt)
  assert.equal(narrow.passage, null)
  assert.ok(narrow.speed < 0)
})

test('pont de l’Écluse • un seul engagé, arrêt sur l’accotement puis redémarrage dans les deux sens', () => {
  const terrain = terrainFor('delta')
  for (const branch of [false, true])
    for (const dir of [1, -1]) {
      const p = bridgeSite(terrain, branch)
      const at = branch ? terrain.alternateX : terrain.roadX
      const room = () => ({
        state: { ...createSim('training', 'rain', { mapId: 'delta', branch }), walkers: {} },
        crew: new Map(),
      })
      const match = { A: room(), B: room() }
      startPlatoon(match)
      const a = match.A.state,
        b = match.B.state
      for (const [s, direction] of [
        [a, dir],
        [b, -dir],
      ]) {
        const z = p.z + direction * 80 * Math.cos(p.yaw)
        const yaw = Math.atan2(at(z - 1) - at(z + 1), 2) + (direction > 0 ? 0 : Math.PI)
        Object.assign(s, { x: at(z), z, yaw, branchActive: branch, engine: true, speed: 13, time: 2 })
      }
      const inputs = { gunner: {} }
      const visit = (d) => ({ gunner: { actions: [d > 0 ? 'visit:1' : 'visit:0'] } })
      tickPlatoon(match, inputs, inputs, 0)
      tickPlatoon(match, visit(dir), visit(-dir), dt)
      let parked
      const crossings = []
      for (let n = 0; n < 65 / dt && !(a.arrived && b.arrived); n++) {
        const before = [a.speed, b.speed]
        tickPlatoon(match, inputs, inputs, dt)
        const active = [a, b].filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 15)
        assert.ok(active.length < 2)
        if (active.length && !crossings.includes(active[0])) crossings.push(active[0])
        assert.ok(before[0] - a.speed <= 10 * dt + 1e-8 && before[1] - b.speed <= 10 * dt + 1e-8)
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 5)
        for (const s of [a, b])
          if (s.bridgeWait?.parked && !s.speed) {
            parked = s
            assert.ok(Math.abs(s.x - at(s.z)) > 5)
          }
      }
      assert.ok(parked)
      assert.equal(crossings.length, 2)
      assert.equal(crossings[1].platoon.team, parked.platoon.team)
      assert.ok(a.arrived && b.arrived)
      assert.ok([a, b].every((s) => !s.bridgePass && !s.bridgeWait))
    }
})

test('pont • l’annonce du premier pilote prime sur les quelques centimètres gagnés entre les deux tours', () => {
  const terrain = terrainFor('delta')
  const p = bridgeSite(terrain)
  const at = terrain.roadX
  const room = () => ({
    state: { ...createSim('training', 'clear', { mapId: 'delta' }), walkers: {} },
    crew: new Map(),
  })
  const match = { A: room(), B: room() }
  startPlatoon(match)
  const a = match.A.state,
    b = match.B.state
  for (const [s, direction, range] of [
    [a, 1, 66.2],
    [b, -1, 50],
  ]) {
    let z = p.z + range * direction * Math.cos(p.yaw)
    for (let i = 0; i < 8; i++) z += (range - Math.hypot(at(z) - p.x, z - p.z)) * direction * Math.cos(p.yaw)
    const yaw = Math.atan2(at(z - 1) - at(z + 1), 2) + (direction > 0 ? 0 : Math.PI)
    Object.assign(s, { x: at(z), z, yaw, engine: true, speed: 14, time: 2 })
  }
  tickPlatoon(match, {}, {}, 0)
  tickPlatoon(match, chief('visit:1'), chief('visit:0'), dt)
  assert.ok(a.bridgeWait && b.bridgePass)
  assert.equal(a.platoon.other.bridgePriority, 'pass')
  assert.equal(b.platoon.other.bridgePriority, 'wait')
})

test('pont • les feux de chaussée indiquent le même sens aux deux équipages et restent absents hors peloton', () => {
  const scene = new Scene()
  const t = terrainFor('delta')
  const camera = { position: bridgeSite(t) }
  const update = platoonCrossings(scene, t)
  update({}, camera)
  assert.equal(scene.children.length, 0)
  update({ platoon: {}, bridgePass: { direction: 1 } }, camera)
  const [lines, lamps] = scene.getObjectByName('Pont • voie principale').children
  const matrix = new Matrix4()
  for (let i = 0; i < lines.count; i++) {
    lines.getMatrixAt(i, matrix)
    assert.ok(matrix.elements.every(Number.isFinite))
  }
  const light = (id) => {
    const color = new Color()
    lamps.getColorAt(id, color)
    return color.getHex()
  }
  assert.equal(light(0), 0xff3820)
  assert.equal(light(5), 0x32ff9a)
  update({ platoon: {}, bridgeWait: { direction: -1 } }, camera)
  assert.equal(light(0), 0xff3820)
  assert.equal(light(5), 0x32ff9a)
  update({ platoon: {} }, camera)
  assert.equal(light(4), 0xffac20)
  update({}, camera)
  assert.ok(scene.children.every((group) => !group.visible))
})

test('angles morts • le coin arrière balaie le flanc, mais le pivot inverse reste disponible', () => {
  const s = blockedLane()
  s.engine = true
  s.platoon.other.walkers.loader = { x: 2.7, z: s.z + 3 }
  run(s, 1, { driver: { steer: -1 } })
  assert.equal(s.yaw, 0)
  assert.equal(s.clearance, 'right')
  assert.equal(s.radio.filter((m) => /décalez-vous/.test(m.text)).length, 1)
  step(s, { driver: { steer: 1 } }, dt)
  assert.ok(s.yaw > 0)
  assert.equal(s.clearance, null)
  s.platoon.other.walkers.loader = { x: 0, z: s.z + 5 }
  run(s, 1, { driver: { drive: -1 } })
  assert.equal(s.speed, 0)
  assert.equal(s.clearance, 'rear')
  s.platoon.other.walkers.loader.x = 7
  run(s, 1, { driver: { drive: -1 } })
  assert.ok(s.speed < 0)
})

test('hangar • Aurore traverse dans l’exercice du conducteur et le guide redonne son signal avant la reprise', () => {
  const s = createSim('training')
  const base = new Base({ s, role: 'driver', view: { yaw: 0, pitch: 0 }, notify: () => {} }, false, {
    getItem: () => null,
  })
  assert.match(base.panel(), /base:trafficGuide/)
  assert.ok(base.action('trafficGuide'))
  const tick = (drive) => {
    const inputs = { driver: { drive, steer: 0, actions: s.engine ? [] : ['engine'] } }
    base.before(inputs)
    step(s, inputs, dt)
    base.after()
  }
  for (let i = 0; i < 4 / dt; i++) tick(1)
  assert.equal(s.speed, 0)
  assert.ok(Math.abs(truckPose(s).x) < 1)
  assert.equal(s.guide.motion, 'stop')
  assert.equal(inSight(s, s.guide, s.guide.yaw), false)
  const stopped = s.z
  for (let i = 0; i < 3 / dt; i++) tick(1)
  assert.equal(s.z, stopped)
  assert.equal(inSight(s, s.guide, s.guide.yaw), true)
  tick(0)
  assert.equal(s.guide.motion, 'forward')
  assert.equal(s.speed, 0)
  for (let i = 0; i < 5 / dt && s.guide; i++) tick(1)
  assert.ok(!s.guide && s.z > 805 && s.z < 807)
  assert.equal(truckPose(s), null)
})

test('guide • Aurore masque le geste et la remontée du regard exige une nouvelle confirmation', () => {
  const s = createSim('mission', 'clear', { operation: 'escorte' })
  s.engine = true
  s.guide = placeGuide(s)
  const view = { yaw: 0, pitch: 0 }
  const session = { s, view, notify: () => {} }
  const pedal = (drive) => {
    const input = { drive, steer: 0, actions: [] }
    directDriver(session, input)
    return input.drive
  }
  assert.ok(pedal(1) > 0)
  s.dispatched = true
  s.truckZ = s.z - 10
  assert.equal(inSight(s, s.guide, s.guide.yaw), false)
  assert.equal(pedal(1), 0)
  assert.equal(s.guide.reconfirm, true)
  s.truckZ = s.z + 20
  assert.equal(pedal(1), 0)
  pedal(0)
  view.pitch = 1
  assert.equal(pedal(1), 0)
  view.pitch = 0
  assert.equal(pedal(1), 0)
  pedal(0)
  assert.ok(pedal(1) > 0)
  assert.equal(s.guide.reconfirm, false)
  assert.match(s.radio.at(-1).text, /Geste compris/)
  const walker = { x: 0, z: s.z - 15 }
  view.yaw = Math.PI
  const control = new GroundControl({ ...session, walker })
  const empty = { actions: [] }
  control.order(true)
  assert.ok(control.drive(empty).drive > 0)
  s.truckZ = s.z - 8
  assert.equal(control.drive(empty).drive, 0)
  s.truckZ = s.z + 20
  assert.equal(control.drive(empty).drive, 0)
  control.order(true)
  assert.ok(control.drive(empty).drive > 0)
})
