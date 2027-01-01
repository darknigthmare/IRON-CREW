import { test } from 'node:test'
import { createServer as createHTTPServer } from 'node:http'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { createServer } from 'vite'
import { boardingPose } from '../src/boarding.js'
import { readCheckpoint } from '../src/career.js'
import { advanceConvoy, truckContact } from '../src/convoy.js'
import { onHull } from '../src/hulls.js'
import {
  inspectorAccess,
  inspectorPose,
  evacueePose,
  hoodPoint,
  issueIntervention,
} from '../src/interventions.js'
import { createTank } from '../src/tank.js'
import { Recorder } from '../src/recorder.js'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'

const terrain = terrainFor('delta')
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const delta = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

function parked(stage, offset = 0) {
  const s = createSim('mission', 'clear', { operation: 'escorte', mapId: 'delta', interventions: true })
  const goal = s.route[stage],
    z = goal.z + offset
  return Object.assign(s, {
    stage,
    goal,
    x: goal.x,
    z,
    y: terrain.height(goal.x, z),
    time: 32,
    arrived: true,
    atStop: 2,
    dispatched: true,
    truckZ: Math.max(z, goal.z) + 22,
    truckGap: 22,
    truckFault: stage === 0,
  })
}

test('Aurore • raccord aux poignées et contournement du Bélier pour 72 positions et orientations', () => {
  const s = parked(0, 3)
  Object.assign(s, { truckDuty: 'ai', inspectorActive: true })
  const foot = boardingPose('gunner', 3.75)
  assert.equal(inspectorAccess(s), null)
  for (const x of [-13, 0, 13])
    for (let i = 0; i < 24; i++) {
      s.x = x
      s.yaw = (i * Math.PI) / 12
      s.inspectorTime = 3
      assert.equal(inspectorAccess(s), 1)
      const p = inspectorPose(s),
        c = Math.cos(s.yaw),
        r = Math.sin(s.yaw)
      assert.ok(dist(p, { x: s.x + c * foot.x - r * foot.z, z: s.z + r * foot.x + c * foot.z }) < 1e-8)
      assert.ok(delta(p.yaw + Math.PI, foot.yaw - s.yaw) < 1e-8)
      assert.equal(p.walkWeight, 0)
      let before = p
      for (let n = 1; n <= 300; n++) {
        s.inspectorTime = 3 + n / 50
        assert.equal(inspectorAccess(s), null)
        const now = inspectorPose(s)
        assert.ok(!onHull(s, now.x, now.z))
        assert.ok(!truckContact(s, terrain, now.x, now.z, 0.35))
        assert.ok(!terrain.blocked(now.x, now.z, 0.35))
        assert.ok(now.stride >= before.stride)
        assert.ok(dist(now, before) <= now.stride - before.stride + 1e-8)
        assert.ok(delta(now.yaw, before.yaw) < 0.32)
        before = now
      }
      assert.ok(dist(before, hoodPoint(s)) < 1e-8)
      assert.equal(before.walkWeight, 0)
      assert.ok(before.feet.every((f) => f.offset === 0 && f.height === 0))
      assert.equal(inspectorPose({ ...s, inspectorTime: 6 }).walkWeight, 1)
    }
})

test('Aurore • arrêt réel sans surveillance, clé au capot, pas au retour et reprise sans saut', () => {
  let s = parked(0, 5)
  Object.assign(s, { turret: 0.92, elevation: -0.14, hatch: 1, hatchOpen: true })
  assert.ok(issueIntervention(s, 'ai'))
  const tick = (actions = []) => step(s, { commander: { actions } }, 1 / 60)
  const until = (pred) => {
    for (let n = 0; n < 1800 && !pred(); n++) tick()
    assert.ok(pred(), s.objective)
  }
  tick()
  assert.equal(s.inspectorTime, 0)
  until(() => s.inspectorTime > 0)
  assert.equal(s.turret, 0)
  assert.equal(s.elevation, 0)
  until(() => s.inspectorTime > 5)
  tick(['hatch'])
  until(() => s.hatch === 0)
  const stopped = inspectorPose(s)
  assert.equal(stopped.motion, 'idle')
  assert.ok(!stopped.tool)
  for (let i = 0; i < 60; i++) tick()
  assert.deepEqual(inspectorPose(s), stopped)
  tick(['hatch'])
  until(() => s.inspection !== null)
  assert.ok(dist(inspectorPose(s), hoodPoint(s)) < 1e-8)
  assert.equal(inspectorPose(s).tool, 'wrench')
  tick(['hatch'])
  for (let i = 0; i < 180; i++) tick()
  assert.ok(!inspectorPose(s).tool)
  tick(['hatch'])
  until(() => s.hatch === 1)
  assert.equal(s.repairStart, null)
  assert.equal(inspectorPose(s).tool, 'wrench')
  until(() => s.repairStart !== null)
  assert.ok(!inspectorPose(s).tool)
  const tape = new Recorder()
  let prev = inspectorPose(s)
  while (s.inspectorTime > 3 && s.time < 110) {
    tick()
    const pose = inspectorPose(s)
    assert.ok(!pose.tool)
    assert.ok(pose.stride >= prev.stride - 1e-9)
    assert.ok(dist(prev, pose) < 0.041)
    assert.ok(delta(prev.yaw, pose.yaw) < 0.12)
    prev = pose
    tape.add(s)
  }
  assert.ok(inspectorAccess(s) > 0)
  const halfway = tape.pose((tape.start + tape.end) / 2)
  const pose = inspectorPose(halfway)
  assert.equal(pose.motion, 'walk')
  assert.ok(inspectorPose(tape.pose(halfway.time + 0.05)).stride > pose.stride)
  const saved = readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' })))
  assert.ok(saved)
  assert.equal(inspectorAccess(saved.s), inspectorAccess(s))
  s = saved.s
  until(() => s.stage === 1)
  assert.equal(s.inspectorTime, 0)
  assert.equal(s.truckFault, false)
  assert.equal(s.repairs, 1)
})

for (const team of ['Iris', 'Atlas'])
  test('Pompage • ' + team + ' rejoint le hayon en file puis disparaît à bord avant le départ', () => {
    const first = team === 'Iris' ? 0 : 2,
      waiting = 2 - first
    for (const offset of [-17, 5, 13, 17]) {
      const s = parked(3, offset)
      assert.ok(issueIntervention(s, team))
      const fixed = evacueePose(s, waiting)
      let before
      for (let i = 0; i <= 720; i++) {
        s.boarding = i / 720
        const pair = [first, first + 1].map((n) => evacueePose(s, n))
        assert.deepEqual(evacueePose(s, waiting), fixed)
        if (pair[0] && pair[1]) assert.ok(dist(...pair) > 0.75)
        for (const [index, p] of pair.entries()) {
          if (!p) continue
          assert.ok(!truckContact(s, terrain, p.x, p.z, 0.35))
          assert.ok(!onHull(s, p.x, p.z))
          assert.ok(!terrain.blocked(p.x, p.z, 0.35))
          assert.ok(!p.tool)
          if (before) {
            const q = before[index]
            assert.ok(dist(p, q) < 0.052)
            assert.ok(delta(p.yaw, q.yaw) < 0.13)
            assert.ok(p.stride >= q.stride - 1e-8)
          }
        }
        if (i === 599 || i === 719) {
          const person = pair[Number(i === 719)]
          assert.ok(person.elevation > 0.8 && person.feet.length === 2)
        }
        if (i === 600) assert.equal(pair[0], null)
        before = pair
      }
      assert.deepEqual(before, [null, null])
      s.evacuated = team
      for (let n = 0; n <= 420; n++) {
        advanceConvoy(s, terrain, 1 / 60, () => {})
        assert.equal(evacueePose(s, first + 1), null)
        for (const j of [waiting, waiting + 1]) {
          const p = evacueePose(s, j)
          assert.ok(!truckContact(s, terrain, p.x, p.z, 0.35))
        }
      }
      assert.ok(s.truckParked)
    }
  })

test('Scène • une seule représentation du tireur et deux personnes encore présentes après évacuation', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: { server: createHTTPServer() }, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { fieldScenery } = await vite.ssrLoadModule('/src/world-interventions.js')
  const brushes = new Proxy(
    {},
    { get: (_, key) => (key === 'getImageData' ? () => ({ data: new Uint8Array(4) }) : () => brushes) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  t.after(() => delete globalThis.document)
  const scene = new Scene(),
    camera = new PerspectiveCamera()
  const draw = fieldScenery(scene, terrain, {
    region: 'delta',
    low: true,
    steel: null,
    tiles: null,
    concrete: null,
  })
  const show = (s) => {
    camera.position.set(s.x, s.y + 3, s.z)
    draw(s, camera)
    scene.updateMatrixWorld()
    return scene.children.filter((o) => o.name.startsWith('À pied') && o.visible)
  }
  const s = parked(0, 5)
  Object.assign(s, { truckDuty: 'ai', inspectorTime: 3 })
  const tank = createTank(scene, { low: true })
  const people = () => {
    tank.update(s, 'outside', { yaw: 0, pitch: 0 }, 1 / 60, camera)
    show(s)
    const actors = []
    scene.traverseVisible((o) => {
      if (o.name.startsWith('À pied')) actors.push(o)
    })
    assert.equal(actors.length, 1)
    return actors[0].matrixWorld.clone()
  }
  const access = people()
  s.inspectorTime = 3.00001
  const ground = people()
  assert.ok(access.elements.every((v, i) => Math.abs(v - ground.elements[i]) < 0.001))
  const evacuation = parked(3, 5)
  Object.assign(evacuation, { evacOrder: 'Atlas', boarding: 0.75 })
  assert.equal(show(evacuation).length, 4)
  const steps = scene.getObjectByName('Marchepied d’Aurore')
  assert.ok(steps.visible)
  evacuation.boarding = 1
  assert.equal(show(evacuation).length, 2)
  assert.equal(steps.visible, false)
  evacuation.boarding = 0.75
  assert.equal(show(evacuation).length, 4)
  assert.ok(steps.visible)
})
