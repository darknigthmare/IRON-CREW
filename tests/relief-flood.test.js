import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer as createHTTPServer } from 'node:http'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { createServer } from 'vite'
import { createSim, step } from '../src/sim.js'
import { readCheckpoint } from '../src/career.js'
import { terrainFor } from '../src/terrain.js'
import { passengerPose, ramp } from '../src/passengers.js'
import { truckContact, truckPose } from '../src/convoy.js'
import {
  lockSite,
  floodPoint,
  floodDepth,
  reliefPanel,
  vergePair,
  surveyGround,
  bridgeSite,
} from '../src/relief.js'
import { startPlatoon, tickPlatoon, moveWalkers } from '../src/crew-world.js'
import {
  fieldAction,
  fieldBlocked,
  interventionActions,
  issueIntervention,
  signalBearing,
  ringPoint,
  validInterventionSave,
  evacueePose,
} from '../src/interventions.js'
import { loadTrolley, stepTrolley, cartFrame, bench } from '../src/trolley.js'

const terrain = terrainFor('delta')
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const flood = (vehicle = 'belier') =>
  createSim('mission', 'rain', {
    mapId: 'delta',
    operation: 'escorte',
    interventions: true,
    flood: true,
    vehicle,
  })
function resume(s) {
  const saved = readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' })))
  assert.ok(saved, 'Reprise à ' + s.goal.task)
  return saved.s
}

test('Peloton • sondage à pied, partage sur les deux cartes et repli réel sur le terrain ferme', () => {
  for (const alternate of [true, false])
    for (const direction of [1, -1]) {
      const room = () => ({
        state: { ...createSim('training', 'clear', { mapId: 'delta', branch: alternate }), walkers: {} },
        crew: new Map(),
      })
      const match = { A: room(), B: room() }
      startPlatoon(match)
      const a = match.A.state,
        b = match.B.state
      const { mud, firm, key } = vergePair(terrain, alternate, direction)
      assert.ok(!terrain.blocked(mud.x, mud.z, 0.35))
      assert.ok(!terrain.blocked(firm.x, firm.z, 4))
      const actions = () => ({ gunner: { actions: ['repair'] } })
      assert.equal(surveyGround(a, mud, 'gunner'), false)
      a.walkers.gunner = { x: mud.x + 5, z: mud.z, heading: 0, steps: 0, stride: 0, yaw: 0 }
      moveWalkers(a, actions(), 0.05)
      assert.ok(!a.groundReports)
      Object.assign(a.walkers.gunner, mud)
      moveWalkers(a, actions(), 0.05)
      assert.ok(a.groundReports?.[key])
      delete a.walkers.gunner
      const site = bridgeSite(terrain, alternate)
      const at = alternate ? terrain.alternateX : terrain.roadX
      for (const [s, d] of [
        [a, -direction],
        [b, direction],
      ]) {
        const z = site.z + d * (s === a ? 64 : 88) * Math.cos(site.yaw)
        Object.assign(s, {
          x: at(z),
          z,
          yaw: Math.atan2(at(z - 1) - at(z + 1), 2) + (d > 0 ? 0 : Math.PI),
          branchActive: alternate,
          engine: true,
          speed: 13,
          time: 2,
        })
      }
      const input = { gunner: {} }
      tickPlatoon(match, input, input, 0)
      assert.deepEqual(b.groundReports[key].firm, firm)
      assert.match(b.radio.at(-1).text, /sol meuble/)
      assert.equal(
        reliefPanel(a),
        reliefPanel(b).replace(/proche à \d+ m/, reliefPanel(a).match(/proche à \d+ m/)[0]),
      )
      const visit = (d) => ({ gunner: { actions: [d > 0 ? 'visit:1' : 'visit:0'] } })
      tickPlatoon(match, visit(-direction), visit(direction), 0.05)
      assert.ok(
        b.bridgeWait?.checked,
        JSON.stringify({ alternate, direction, wait: b.bridgeWait, pass: a.bridgeWait }),
      )
      let parked = false
      for (let i = 0; i < 1300 && !(a.arrived && b.arrived); i++) {
        tickPlatoon(match, input, input, 0.05)
        if (b.bridgeWait?.parked && !b.speed) {
          assert.ok(dist(b, firm) < 2.5)
          parked = true
        }
        assert.ok(dist(b, mud) > 4.4, 'Le véhicule a touché le sol meuble')
      }
      assert.ok(parked && a.arrived && b.arrived)
    }
})

test('Relève • montée des eaux, balisage local et refus des ordres et horloges invalides', () => {
  const s = flood(),
    goal = s.route[1]
  assert.ok(s.flood)
  const { mud, marks } = lockSite()
  Object.assign(s, {
    stage: 1,
    goal,
    duty: 'beacons',
    arrived: true,
    time: 37,
    x: goal.x,
    z: goal.z,
    truckZ: goal.z + 22,
    truckGap: 22,
    dispatched: true,
  })
  assert.match(reliefPanel(s, mud), /circle cx=/)
  const inputs = { driver: {} }
  step(s, inputs, 0.05)
  assert.ok(s.transportReady)
  assert.ok(!issueIntervention(s, 'digue'))
  assert.ok(!issueIntervention(s, 'bac'))
  fieldAction(s, marks[0])
  assert.ok(!s.sampled)
  assert.match(fieldAction(s, mud), /Sol meuble/)
  assert.equal(s.sampled, true)
  fieldAction(s, marks[1])
  assert.equal(s.stakes, 0)
  fieldAction(s, marks[0])
  fieldAction(s, marks[1])
  assert.deepEqual(
    interventionActions(s).map((a) => a.id),
    ['bac'],
  )
  const bridge = bridgeSite(terrain, true)
  const z = bridge.z + 16,
    x = terrain.alternateX(z)
  assert.equal(fieldBlocked(s, x, z), false)
  for (let i = 0; i < 500; i++) step(s, inputs, 0.05)
  assert.equal(floodDepth(s), 1)
  assert.ok(fieldBlocked(s, x, z))
  for (const bad of [
    { stakes: 4 },
    { water: Infinity },
    { sampleAt: 5000 },
    { duty: 'rogue' },
    { crossing: 'digue' },
  ])
    assert.equal(validInterventionSave({ ...s, ...bad }), false)
  assert.equal(resume(s).water, 24)
})

for (const [duty, team, vehicle] of [
  ['beacons', 'Iris', 'belier'],
  ['transport', 'Atlas', 'belierA'],
])
  test('Relève après la crue • parcours entier, reprise, assistance, arrêt et treuil · ' + team, () => {
    let s = flood(vehicle)
    const complete = new Set(),
      raised = new Set()
    let last,
      handshake = 0,
      braked = false,
      conversed = false
    const first = team === 'Iris' ? 0 : 2
    for (let i = 0; i < 35000 && s.phase === 'playing'; i++) {
      const chief = { actions: [] }
      if (!i) chief.actions.push('order')
      if (s.goal.task === 'truck') issueIntervention(s, duty)
      if (s.goal.task === 'crossing' && s.arrived && !s.crossing) {
        const p = floodPoint(s)
        if (p) {
          fieldAction(s, p)
          assert.ok(!terrain.blocked(p.x, p.z, 0.36))
          assert.ok(!truckContact(s, terrain, p.x, p.z, 0.36))
        }
        issueIntervention(s, 'bac')
      }
      if (s.goal.task === 'semaphore' && s.arrived) {
        if (!s.hatchOpen) chief.actions.push('hatch')
        chief.binoculars = signalBearing(s)
        if (s.scan === 1) chief.actions.push('mark')
      }
      if (s.goal.task === 'evacuation' && !s.evacOrder) issueIntervention(s, team)
      if (s.goal.task === 'hitch' && s.arrived && !s.hooked) fieldAction(s, ringPoint(s))
      step(s, { commander: chief }, 0.05)
      if (s.arrived && !complete.has(s.stage)) {
        complete.add(s.stage)
        s = resume(s)
      }
      if (s.evacOrder && s.stage === 3) {
        const pair = [first, first + 1].map((n) => passengerPose(s, n))
        if (!pair[0]) {
          const walkers = [first, first + 1].map((n) => evacueePose(s, n))
          assert.ok(dist(...walkers) > 0.68)
          continue
        }
        if (!s.evacuated && s.seating < 0.92 && s.boarding >= 0.6) {
          assert.equal(pair[0].y, pair[1].y)
          assert.equal(pair[0].z, pair[1].z)
          assert.equal(pair[0].clasp.weight, 1)
          assert.equal(pair[1].clasp.weight, 1)
          assert.ok(Math.abs(pair[0].x - pair[0].clasp.point.x) < 0.04)
          assert.ok(s.truckSpeed < 1e-8)
          if (handshake === 20) s = resume(s)
          handshake++
        }
        if (last && !s.evacuated) {
          assert.ok(dist(pair[0], last) < 0.088)
          assert.ok(Math.abs(pair[0].y - last.y) < 0.026)
        }
        last = pair[0]
        if (s.evacuated && !s.truckParked) {
          assert.ok(!pair.some((p) => p.stand))
          if (pair.some((p) => p.talking)) conversed = true
          if (pair.every((p) => p.brace > 0.85)) braked = true
          assert.ok(!truckContact(s, terrain, s.x, s.z, 3.8))
        }
        if (s.truckParked) {
          assert.ok(s.truckSpeed < 1e-8)
          for (const [n, p] of pair.entries()) if (p.stand === 1) raised.add(n)
        }
      }
    }
    assert.equal(s.phase, 'won', s.goal.task + ' ' + s.objective + ' ' + s.z)
    assert.ok(braked && conversed && handshake > 155)
    assert.equal(raised.size, 2)
    assert.equal(complete.size, 6)
    assert.ok(s.recovered && s.sampled && s.transportReady)
    assert.equal(s.stakes, 2)
    assert.equal(s.duty, duty)
    assert.equal(s.evacuated, team)
    assert.equal(s.crossing, 'bac')
    assert.ok(s.distance > 8000)
  })

test('Desserte • pente, retenue, blocage indépendant des roues et reprise pendant le geste', (t) => {
  const storage = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { setItem: (k, v) => storage.set(k, v), getItem: (k) => storage.get(k) },
  })
  t.after(() =>
    descriptor
      ? Object.defineProperty(globalThis, 'localStorage', descriptor)
      : delete globalThis.localStorage,
  )
  function start(vehicle = 'belier') {
    const s = { workshop: true, vehicle, time: 0 }
    loadTrolley(s)
    return s
  }
  let s = start()
  const p = cartFrame(s.trolley)
  assert.equal(fieldBlocked(s, p.x, p.z), true)
  const w = { x: p.handle.x, z: p.handle.z - 0.65 }
  fieldAction(s, w)
  const wait = (n) => {
    for (let j = 0; j < n; j++) {
      s.time += 0.05
      stepTrolley(s, w, 0.05)
    }
  }
  wait(12)
  assert.ok(s.trolley.speed > 0 && s.trolley.travel > 0)
  fieldAction(s, w)
  wait(10)
  assert.ok(s.trolley.reach > 0 && s.trolley.reach < 1)
  s = start()
  assert.ok(s.trolley.reach > 0 && s.trolley.reach < 1)
  wait(60)
  assert.ok(s.trolley.reach === 1 && s.trolley.speed === 0 && s.trolley.travel < bench.run)
  for (const [i, wheel] of cartFrame(s.trolley).wheels.entries()) {
    const walker = { x: wheel.x, z: wheel.z - 0.59 }
    fieldAction(s, walker)
    if (i === 0) fieldAction(s, walker)
    assert.equal(s.trolley.brakes, i === 0 ? 1 : 3)
    s = start()
  }
  wait(30)
  assert.equal(s.trolley.reach, 0)
  assert.equal(start().trolley.brakes, 3)
  assert.equal(start('belierA').trolley.brakes, 0)
  assert.match(reliefPanel(s), /Deux roues bloquées/)
})

test('Scène • contacts des gants sur la rampe et à la desserte, équipements et niveau de la crue', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: { server: createHTTPServer() }, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { fieldScenery } = await vite.ssrLoadModule('/src/world-interventions.js')
  const brush = new Proxy(
    {},
    { get: (_, key) => (key === 'getImageData' ? () => ({ data: new Uint8Array(4) }) : () => brush) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => brush }) }
  t.after(() => delete globalThis.document)
  const scene = new Scene(),
    camera = new PerspectiveCamera()
  const kit = { region: 'delta', low: true, steel: null, tiles: null, concrete: null }
  const workers = fieldScenery(scene, terrain, kit)
  const find = (name) => scene.getObjectByName(name)
  function show(s, p = s) {
    camera.position.set(p.x, terrain.height(p.x, p.z) + 3, p.z)
    workers(s, camera)
    scene.updateMatrixWorld()
    const actors = []
    scene.traverseVisible((o) => {
      if (o.name.startsWith('À pied')) actors.push(o)
      assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name)
    })
    return actors
  }
  const shop = {
    workshop: true,
    x: 0,
    z: 820,
    mapId: 'delta',
    time: 4,
    trolley: { travel: 0.71, reach: 1, brakes: 1, speed: 0 },
  }
  const [helper] = show(shop)
  assert.ok(find('Pédale -1').rotation.x < 0 && find('Pédale 1').rotation.x > 0)
  const hand = (body, k) =>
    body.getObjectByName(k === 1 ? 'Gant droit' : 'Gant gauche').getWorldPosition(new Vector3())
  for (const k of [-1, 1]) {
    const target = find('Desserte • frein manuel').localToWorld(new Vector3(0.872, 1.005, -k * 0.195))
    assert.ok(hand(helper, k).distanceTo(target) < 0.008)
  }
  const s = flood(),
    lock = lockSite()
  Object.assign(s, { stakes: 1, transportReady: true, sampled: true, water: 12 })
  show(s, lock.mud)
  assert.ok(!helper.visible)
  assert.ok(find('Crue • feu 1').visible && !find('Crue • feu 2').visible)
  assert.ok(find('Crue • relais déployé').visible)
  const sheet = find('Crue • Digue est')
  const p = sheet.geometry.attributes.position
  const rest = p.getY(86)
  s.water = 24
  show(s, lock.mud)
  assert.ok(Math.abs(p.getY(86) - rest - 0.5) < 1e-5)
  const goal = s.route[3]
  Object.assign(s, { x: goal.x, z: goal.z, goal, stage: 3, time: 352, dispatched: true, truckZ: goal.z + 22 })
  for (const team of ['Iris', 'Atlas']) {
    s.evacOrder = team
    let previous
    show(s)
    const cargo = find('Passagers d’Aurore')
    for (let i = 0; i < 270; i += 4) {
      s.time += 4 / 30
      s.boarding = Math.min(1, 0.598 + i / 600)
      s.seating = Math.max(0, i / 30 - 8.04)
      const bodies = show(s)
      assert.equal(bodies.length, 4)
      const side = team === 'Iris' ? -1 : 1
      const linked = team === 'Iris' ? ['Lina Tran', 'Malik Fall'] : ['Jules Perrin', 'Éric Vallet']
      const pair = linked.map((name) => bodies.find((b) => b.name.endsWith(name)))
      const hands = [hand(pair[0], side), hand(pair[1], -side)]
      assert.ok(hands[0].distanceTo(hands[1]) < 0.056, JSON.stringify({ i, hands, team }))
      if (previous) assert.ok(hands[0].distanceTo(previous) < 0.2)
      previous = hands[0]
      if (s.boarding > 0.6) {
        const local = cargo.worldToLocal(pair[0].getWorldPosition(new Vector3()))
        const height = ramp.deck * Math.min(1, (ramp.start + local.z) / (ramp.start - ramp.end))
        assert.ok(Math.abs(height - local.y) < 1e-6)
      }
    }
    assert.ok(find('Rampe double • Aurore').visible)
    const p0 = truckPose(s)
    s.evacuated = team
    s.parking = 0.82
    show(s)
    const actor = cargo.getObjectByName('À pied · ' + (team === 'Iris' ? 'Lina Tran' : 'Jules Perrin'))
    const side = team === 'Iris' ? -1 : 1
    for (const k of [-1, 1]) {
      const expected = cargo.localToWorld(new Vector3(side * 0.68 + k * 0.335, 2.22, -2.25))
      assert.ok(hand(actor, k).distanceTo(expected) < 0.001)
    }
    assert.equal(find('Rampe double • Aurore').visible, false)
    assert.equal(truckPose(s).z, p0.z)
    s.evacuated = null
    s.parking = 0
  }
  Object.assign(s, {
    evacOrder: 'Iris',
    evacuated: 'Iris',
    truckParked: true,
    truckSpeed: 0,
    truckOffset: -8,
    parking: 1,
    truckZ: goal.z - 50,
    gateTime: s.time - 6,
  })
  const people = show(s)
  assert.equal(people.length, 4)
  assert.ok(find('Rampe double • Aurore').visible)
  const hands = () => [
    hand(
      people.find((body) => body.name.endsWith('Lina Tran')),
      1,
    ),
    hand(
      people.find((body) => body.name.endsWith('Malik Fall')),
      -1,
    ),
  ]
  const [a, b] = hands()
  assert.ok(a.distanceTo(b) < 0.056, JSON.stringify({ a, b }))
  Object.assign(s, { refugeJoined: true, refugeDistance: 1, gateTime: s.time - 13 })
  show(s)
  const [c, d] = hands()
  assert.ok(c.distanceTo(d) < 0.065, JSON.stringify({ c, d }))
  Object.assign(shop.trolley, { lift: 5, loaded: true, brakes: 3, reach: 0 })
  show(shop)
  assert.ok(find('Palan • élingues').visible)
  assert.ok(find('Desserte • frein manuel').position.y > 2)
  Object.assign(shop.trolley, { lift: 9, straps: 1 })
  show(shop)
  assert.ok(!find('Palan • élingues').visible)
  assert.ok(find('Arrimage • sangle -1').visible)
  assert.ok(!find('Arrimage • sangle 1').visible)
  assert.ok(!find('Passagers d’Aurore').visible)
})
