import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer as createHTTPServer } from 'node:http'
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three'
import { createServer } from 'vite'
import { createSim, step } from '../src/sim.js'
import { readCheckpoint } from '../src/career.js'
import { terrainFor } from '../src/terrain.js'
import { objective, updateMission } from '../src/mission-flow.js'
import { irisWalk } from '../src/iris-transfer.js'
import { cartContact, serviceCart } from '../src/inspection-traffic.js'
import { passengerPose } from '../src/passengers.js'
import {
  inspectorPose,
  inspectorAccess,
  interventionActions,
  issueIntervention,
  updateIntervention,
  hoodPoint,
  evacueePose,
  validInterventionSave,
  fieldBlocked,
} from '../src/interventions.js'

const terrain = terrainFor('delta')
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const inputs = { commander: { actions: [] } }
function parked(stage = 0) {
  const s = createSim('mission', 'clear', { operation: 'escorte', mapId: 'delta', interventions: true })
  const goal = s.route[stage],
    { x, z } = goal
  return Object.assign(s, {
    stage,
    goal,
    x,
    z,
    y: terrain.height(x, z),
    time: 32,
    atStop: 2,
    turret: 0,
    elevation: 0,
    arrived: true,
    dispatched: true,
    truckZ: z + 22,
    truckGap: 22,
    truckFault: stage === 0,
    hatch: 1,
    hatchOpen: true,
  })
}
function resume(s) {
  const restored = readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' })))
  assert.ok(restored)
  return restored.s
}

test('Aurore • desserte en mouvement, attente au bord du passage puis reprise sans demi-tour', () => {
  let s = parked()
  assert.ok(issueIntervention(s, 'ai'))
  let previous,
    stopped,
    wait = 0
  for (let n = 0; n < 1000 && s.inspection === null; n++) {
    step(s, inputs, 0.05)
    const p = inspectorPose(s),
      cart = serviceCart(s)
    assert.ok(!cartContact(cart, p.x, p.z, 0.4))
    assert.ok(fieldBlocked(s, cart.x, cart.z))
    if (previous) {
      assert.ok(p.stride >= previous.stride)
      assert.ok(dist(p, previous) <= 0.119)
    }
    if (s.inspectorBlocked === 'wait') {
      if (!stopped) {
        stopped = p
        s = resume(s)
        assert.deepEqual(inspectorPose(s), p)
      }
      wait += 0.05
      assert.equal(p.motion, 'idle')
      assert.equal(dist(p, stopped), 0)
    }
    previous = p
  }
  assert.ok(wait > 1 && wait < 4)
  assert.ok(dist(stopped, s) > 6)
  assert.equal(previous.tool, 'wrench')
  assert.ok(dist(previous, hoodPoint(s)) < 1e-6)
  assert.equal(s.radio.filter((m) => m.text.includes('J’attends ici')).length, 1)
  assert.ok(!validInterventionSave({ ...s, cartTime: -1 }))
})

test('Aurore • passage latéral devant un piéton qui entre sur le chemin, retour sur l’axe de la durite', () => {
  const s = parked()
  issueIntervention(s, 'ai')
  const pedestrian = { x: 1.75, z: 729 }
  let largest = 0,
    previous
  for (let i = 0; i < 1000 && s.inspection === null; i++) {
    s.time += 0.05
    updateIntervention(s, { commander: { walker: s.inspectorTime > 4 ? pedestrian : null } }, 0.05, () => {})
    const p = inspectorPose(s)
    largest = Math.max(largest, Math.abs(s.inspectorShift))
    assert.ok(!cartContact(serviceCart(s), p.x, p.z, 0.4))
    assert.ok(dist(p, pedestrian) > 0.84)
    if (previous) assert.ok(dist(p, previous) < 0.12)
    previous = p
  }
  assert.ok(largest > 0.7)
  assert.equal(s.inspectorShift, 0)
  assert.equal(previous.tool, 'wrench')
  assert.ok(dist(previous, hoodPoint(s)) < 1e-6)
})

for (const work of [false, true])
  test(
    'Aurore • rappel ' + (work ? 'pendant le serrage' : 'à mi-chemin') + ' puis reprise de la tâche',
    () => {
      let s = parked()
      assert.ok(issueIntervention(s, 'ai'))
      function until(done, check = () => {}) {
        for (let i = 0; i < 1500 && !done(); i++) {
          step(s, inputs, 0.05)
          check()
        }
        assert.ok(done(), s.objective)
      }
      until(() => (work ? s.inspectorWork >= 1.2 : s.inspectorTime >= 5))
      const elapsed = s.inspectorWork
      const stop = inspectorPose(s)
      assert.equal(stop.tool, work ? 'wrench' : undefined)
      assert.deepEqual(
        interventionActions(s).map((a) => a.id),
        ['recall'],
      )
      assert.ok(issueIntervention(s, 'recall'))
      assert.ok(!issueIntervention(s, 'recall'))
      until(() => s.inspectorTurn > 0.2)
      assert.equal(dist(inspectorPose(s), stop), 0)
      if (work) assert.ok(inspectorPose(s).reach < 0.25)
      s = resume(s)
      until(() => s.inspectorTurn >= 1)
      assert.equal(dist(inspectorPose(s), stop), 0)
      let access = false,
        last = inspectorPose(s)
      until(
        () => s.truckDuty === null,
        () => {
          const p = inspectorPose(s)
          assert.equal(p.tool, undefined)
          assert.ok(dist(p, last) < 0.12)
          if (inspectorAccess(s) !== null) access = true
          last = p
        },
      )
      assert.ok(access)
      assert.equal(s.inspectorTime, 0)
      assert.equal(s.truckFault, true)
      assert.equal(s.inspection, null)
      assert.equal(s.repairStart, null)
      assert.equal(s.inspectorWork, elapsed)
      assert.match(s.radio.at(-1).text, work ? /serrage à terminer/ : /Inspection du capot à faire/)
      s = resume(s)
      assert.ok(issueIntervention(s, 'ai'))
      until(() => s.inspection !== null)
      const restart = s.time
      until(() => s.repairStart !== null)
      assert.ok(Math.abs(s.time - restart - (2 - elapsed)) < 0.055)
      assert.ok(!issueIntervention(s, 'recall'))
      until(() => s.stage === 1)
      assert.equal(s.repairs, 1)
    },
  )

test('Sauvegardes Aurore • migration en cours de trajet, champs corrompus refusés', () => {
  const s = parked()
  Object.assign(s, { truckDuty: 'ai', inspectorTime: 6 })
  for (const key of [
    'cartTime',
    'cartZ',
    'inspectorWork',
    'inspectorExtra',
    'inspectorShift',
    'inspectorBlocked',
    'inspectorSidestep',
    'inspectorTurn',
    'recallAt',
    'seating',
  ])
    delete s[key]
  const current = resume(s)
  assert.equal(current.inspectorTime, 6)
  assert.equal(current.inspectorShift, 0)
  assert.equal(current.seating, 0)
  for (const fields of [
    { recallAt: 4 },
    { inspectorWork: 90 },
    { inspectorShift: 99 },
    { inspectorTurn: -1 },
    { seating: 20 },
  ])
    assert.ok(!validInterventionSave({ ...current, ...fields }))
})

for (const stage of [2, 3])
  test(
    'Iris • ' +
      (stage === 2 ? 'embarquement' : 'débarquement') +
      ' à trois arrêts, seul le dernier arrivant libère le char',
    () => {
      const times = []
      for (const offset of [-21, 0, 21]) {
        const s = createSim('mission', 'clear', { operation: 'iris', mapId: 'delta' })
        const goal = s.route[stage]
        Object.assign(s, {
          stage,
          goal,
          x: goal.x + offset,
          z: goal.z,
          arrived: true,
          rescued: true,
          serviced: true,
          atStop: 0,
        })
        for (const t of s.targets) t.down = true
        const people = [0, 1].map((i) => irisWalk(s, terrain.route, i))
        for (const [i, p] of people.entries()) {
          const speed = p.metres / (p.arrival - 0.36 * i)
          assert.ok(speed > 2.5 && speed < 2.8)
        }
        const last = Math.max(...people.map((p) => p.arrival))
        times.push(last)
        s.atStop = last - 0.1
        updateMission(s, inputs, 0.05)
        assert.equal(s.phase, 'playing')
        assert.equal(s.stage, stage)
        assert.match(objective(s), /1\/2/)
        updateMission(s, inputs, 0.1)
        if (stage === 2) assert.equal(s.stage, 3)
        else assert.equal(s.phase, 'won')
      }
      assert.ok(Math.max(...times) - Math.min(...times) > 6)
    },
  )

for (const team of ['Iris', 'Atlas'])
  test('Pompage • ' + team + ' saisit la rampe et occupe deux sièges avant la mise en mouvement', () => {
    let s = parked(3)
    assert.ok(issueIntervention(s, team))
    const first = team === 'Iris' ? 0 : 2
    const mounted = [null, null],
      gripped = [false, false]
    let resumed = false
    const start = s.truckZ
    for (let tick = 0; tick < 400 && !s.truckParked; tick++) {
      step(s, inputs, 0.05)
      if (s.seating > 1.3 && !resumed) {
        s = resume(s)
        resumed = true
      }
      if (s.seating < 3) assert.equal(s.truckZ, start)
      for (const j of [0, 1]) {
        const index = first + j
        const external = evacueePose(s, index),
          aboard = passengerPose(s, index)
        assert.ok(!!external !== !!aboard)
        if (external?.reach === 1 && external.holds.some((h) => Math.abs(h.x) === 0.42)) gripped[j] = true
        if (!aboard) continue
        if (mounted[j]) {
          assert.ok(dist(mounted[j], aboard) < 0.12)
          assert.ok(Math.abs(mounted[j].y - aboard.y) < 0.04)
        } else {
          assert.ok(aboard.y > 0.86 && aboard.y < 0.91)
          assert.ok(Math.abs(aboard.z + 3.98) < 0.027)
        }
        mounted[j] = aboard
      }
      if (mounted[1]) assert.ok(dist(...mounted) > 0.9)
    }
    assert.ok(resumed && s.truckParked)
    assert.ok(gripped.every(Boolean))
    assert.ok(mounted.every((p) => p.y === 1.35 && p.feet.every((f) => f.offset === -0.37)))
    assert.ok(mounted[0].x * mounted[1].x < 0)
    assert.equal(s.evacuated, team)
  })

test('Scène • hayon ouvert, transfert des quatre acteurs sans doublon et sièges solidaires du châssis', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: { server: createHTTPServer() }, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { fieldScenery } = await vite.ssrLoadModule('/src/world-interventions.js')
  const { convoyVehicle } = await vite.ssrLoadModule('/src/world-convoy.js')
  const brush = new Proxy(
    {},
    { get: (_, key) => (key === 'getImageData' ? () => ({ data: new Uint8Array(4) }) : () => brush) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => brush }) }
  t.after(() => delete globalThis.document)
  const scene = new Scene(),
    camera = new PerspectiveCamera()
  const kit = { region: 'delta', low: true, steel: null, tiles: null, concrete: null }
  const workers = fieldScenery(scene, terrain, kit),
    vehicle = convoyVehicle(scene, terrain, kit)
  function show(s) {
    camera.position.set(s.x, s.y + 3, s.z)
    vehicle(s, camera)
    workers(s, camera)
    scene.updateMatrixWorld()
    const actors = []
    scene.traverseVisible((o) => {
      if (o.name.startsWith('À pied')) actors.push(o)
    })
    return actors
  }
  const inspection = parked()
  issueIntervention(inspection, 'ai')
  inspection.cartTime = 3
  show(inspection)
  const cart = scene.getObjectByName('Desserte de maintenance')
  assert.ok(cart.visible)
  assert.equal(cart.position.x, serviceCart(inspection).x)
  Object.assign(inspection, { inspectorActive: true, inspectorTime: 9, inspection: inspection.time - 1 })
  const [inspector] = show(inspection)
  const wrench = inspector.getObjectByName('Clé à cliquet')
  const radiator = scene.getObjectByName('Aurore • camion de liaison')
  const socket = radiator.localToWorld(new Vector3(0.165, 1.36, 3.31))
  assert.ok(wrench.visible)
  assert.ok(wrench.getWorldPosition(new Vector3()).distanceTo(socket) < 0.001)
  const s = parked(3)
  issueIntervention(s, 'Atlas')
  s.boarding = 0.76
  const actors = show(s)
  assert.equal(actors.length, 4)
  assert.ok(!cart.visible)
  const truck = scene.getObjectByName('Aurore • camion de liaison')
  const passengers = scene.getObjectByName('Passagers d’Aurore')
  s.boarding = 1
  s.seating = 1.5
  assert.ok(show(s).every((o) => actors.includes(o)))
  assert.equal(passengers.children.length, 2)
  s.evacuated = 'Atlas'
  s.seating = 3
  show(s)
  const [a, b] = passengers.children
  assert.ok(a.position.x * b.position.x < 0)
  const saved = a.position.clone()
  const before = a.getWorldPosition(new Vector3())
  for (const actor of [a, b]) {
    // Un rayon à hauteur d'épaule doit atteindre le passager, sans
    // rencontrer de montant, de paroi ni de fermeture arrière.
    const start = truck.localToWorld(new Vector3(actor.position.x, 2.4, -5))
    const axis = new Vector3(0, 0, 1).transformDirection(truck.matrixWorld)
    const ray = new Raycaster(start, axis, 0, 2.95)
    assert.equal(ray.intersectObject(truck).length, 0)
  }
  Object.assign(s, { truckZ: s.truckZ - 7, truckOffset: -4, parking: 0.5 })
  assert.equal(show(s).length, 4)
  assert.ok(truck.matrixWorld.equals(passengers.matrixWorld))
  assert.ok(a.position.equals(saved))
  assert.ok(a.getWorldPosition(new Vector3()).distanceTo(before) > 5)
  Object.assign(s, { evacuated: null, boarding: 0.53, seating: 0 })
  assert.equal(show(s).length, 4)
  assert.ok(actors.every((o) => o.parent === scene))
})
