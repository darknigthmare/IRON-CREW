import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { readCheckpoint } from '../src/career.js'
import { Recorder } from '../src/recorder.js'
import { createTank } from '../src/tank.js'
import { getRoute, INTERVENTION_MINUTES } from '../src/missions.js'
import {
  bridgeSite,
  fieldAction,
  fieldBlocked,
  fieldHint,
  hoodPoint,
  interventionActions,
  issueIntervention,
  ringPoint,
  semaphore,
  signalBearing,
  signalVisible,
  towPivot,
  validInterventionSave,
} from '../src/interventions.js'

const terrain = terrainFor('delta')
function resume(s) {
  const saved = readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' })))
  assert.ok(saved, 'sauvegarde illisible à l’étape ' + s.stage)
  return saved.s
}
const start = (options = {}) =>
  createSim('mission', 'rain', { operation: 'escorte', mapId: 'delta', interventions: true, ...options })
const at = (s, n) => {
  s.stage = n
  s.goal = s.route[n]
  s.x = s.goal.x
  s.z = s.goal.z
  s.y = terrain.height(s.x, s.z)
  s.dispatched = true
  s.truckZ = s.z + 22
  s.truckGap = 22
  s.arrived = true
  s.atStop = 6
  return s
}

test('Interventions • les anciennes escortes et les autres missions gardent leur contrat', () => {
  const legacy = createSim('mission', 'clear', { operation: 'escorte', mapId: 'delta' })
  assert.deepEqual(legacy.route, getRoute('escorte', null, 'delta'))
  assert.equal(legacy.deadline, 24 * 60)
  assert.equal(legacy.interventions, undefined)
  assert.equal(
    createSim('training', 'clear', { operation: 'escorte', interventions: true }).interventions,
    undefined,
  )
  assert.equal(createSim('mission', 'clear', { interventions: true }).interventions, undefined)
  assert.equal(start().deadline, INTERVENTION_MINUTES * 60)
  assert.equal(issueIntervention(legacy, 'bac'), false)
  for (const change of [
    { truckDuty: 'pilot' },
    { delay: -1 },
    { signal: 'invalid' },
    { inspection: 50 },
    { towing: true },
    { towZ: NaN },
    { boarding: 2 },
    { evacOrder: 'invalid' },
    { evacuated: 'Iris', waitingTeam: 'Iris' },
  ]) {
    const s = { ...start(), ...change }
    assert.equal(validInterventionSave(s), false)
    assert.equal(readCheckpoint({ s, role: 'commander' }), undefined)
  }
  assert.equal(fieldAction(legacy, { x: 0, z: 820 }), null)
})

test('Aurore • inspection située, temporisée et rejouable uniquement au capot', () => {
  const s = at(start(), 0)
  step(s, { commander: { actions: [] } }, 0.05)
  assert.ok(s.truckFault)
  assert.equal(issueIntervention(s, 'bac'), false)
  assert.ok(issueIntervention(s, 'human'))
  const cap = hoodPoint(s)
  assert.equal(fieldBlocked(s, cap.x, cap.z), false)
  const wrong = { x: cap.x, z: cap.z + 9 }
  assert.equal(fieldAction(s, wrong), fieldHint(s, wrong))
  assert.equal(s.inspection, null)
  assert.match(fieldAction(s, cap), /Durite/)
  fieldAction(s, cap)
  assert.equal(s.repairStart, null)
  const z = s.truckZ
  for (let n = 0; n < 45; n++) step(s, { driver: { actions: [] } }, 0.05)
  assert.equal(s.truckZ, z)
  assert.equal(s.stage, 0)
  fieldAction(s, wrong)
  assert.equal(s.repairStart, null)
  assert.match(fieldAction(s, cap), /resserré/)
  assert.equal(issueIntervention(s, 'ai'), false)
  assert.equal(s.truckFault, true)
  for (let n = 0; n < 90; n++) step(s, { driver: { actions: [] } }, 0.05)
  assert.equal(s.truckFault, false)
  assert.equal(s.stage, 1)
  assert.equal(s.repairs, 1)
})

test('Franchissement • la voie est verrouillée jusqu’à la fin du délai, y compris après reprise', () => {
  for (const [id, duration] of [
    ['digue', 12],
    ['bac', 32],
  ]) {
    let s = at(start(), 1)
    assert.ok(issueIntervention(s, id))
    const blocked = (alternate) => {
      const p = bridgeSite(terrain, alternate)
      return fieldBlocked(s, p.x, p.z, 2.1)
    }
    for (let i = 0; i < duration * 20 - 1; i++) {
      if (i === 90) s = resume(s)
      step(s, { commander: { actions: ['branch'] } }, 0.05)
    }
    assert.equal(s.branch, id === 'digue')
    assert.ok(blocked(true) && blocked(false))
    assert.equal(s.stage, 1)
    for (let i = 0; i < 2; i++) step(s, {}, 0.05)
    assert.equal(s.stage, 2)
    assert.equal(s.delay, duration)
    assert.equal(blocked(true), id === 'bac')
    assert.equal(blocked(false), id === 'digue')
    assert.equal(issueIntervention(s, 'bac'), false)
  }
})

test('Sémaphore • axe réel de caméra, relief, visée continue, trappe, brume et transmission', (t) => {
  withCanvas(t)
  const s = at(start(), 2)
  const camera = new T.PerspectiveCamera(21, 16 / 9, 0.02, 2400)
  const tank = createTank(new T.Scene())
  const p = semaphore(terrain)
  s.hatch = 1
  s.hatchOpen = true
  s.passedBridge = true
  for (let k = 0; k < 8; k++) {
    Object.assign(s, { yaw: k * 0.7, turret: -k * 0.28, pitch: Math.sin(k) * 0.12, roll: Math.cos(k) * 0.11 })
    tank.update(s, 'commander', { ...signalBearing(s), optic: true, stable: true }, 1 / 60, camera)
    camera.updateMatrixWorld()
    const pos = new T.Vector3(p.x, p.y, p.z).project(camera)
    assert.ok(Math.hypot(pos.x, pos.y) < 1e-8)
  }
  const view = signalBearing(s)
  assert.ok(signalVisible(s, view))
  assert.equal(signalVisible(s, { ...view, yaw: view.yaw + 0.12 }), false)
  assert.equal(signalVisible(s, null), false)
  assert.equal(signalVisible({ ...s, hatch: 0 }, view), false)
  assert.equal(signalVisible({ ...s, atStop: 0 }, view), false)
  assert.equal(
    signalVisible(s, view, {
      ...terrain,
      height: (x, z) => terrain.height(x, z) + (Math.abs(z - s.z + 42) < 4 ? 100 : 0),
    }),
    false,
  )
  const observe = (aim, actions = []) =>
    step(s, { commander: { actions, binoculars: aim ? signalBearing(s) : null } }, 0.05)
  observe(false, ['mark'])
  assert.equal(s.reports, 0)
  for (let n = 0; n < 26; n++) observe(true)
  assert.ok(s.scan > 0)
  observe(false)
  assert.equal(s.scan, 0)
  for (let n = 0; n < 43; n++) observe(true)
  assert.equal(s.scan, 1)
  assert.equal(s.reports, 0)
  observe(true, ['mark'])
  assert.equal(s.reports, 1)
  assert.equal(s.stage, 3)
})

test('Évacuation • les deux places sont réservées à l’équipe en attente à la rotation suivante', () => {
  const s = at(start({ waitingTeam: 'Atlas' }), 3)
  assert.deepEqual(
    interventionActions(s).map((a) => a.id),
    ['Atlas'],
  )
  assert.equal(issueIntervention(s, 'Iris'), false)
  assert.ok(issueIntervention(s, 'Atlas'))
  for (let i = 0; i < 400; i++) step(s, { commander: { actions: [] } }, 0.05)
  assert.equal(s.evacuated, 'Atlas')
  assert.equal(s.waitingTeam, 'Iris')
  assert.equal(s.truckParked, true)
  assert.equal(s.truckOffset, -8)
  assert.equal(s.stage, 4)
  assert.match(start({ waitingTeam: s.waitingTeam }).radio.at(-1).text, /Iris/)
})

test('Remorquage • la charge ralentit la montée et la bande conserve les débattements', () => {
  const drive = (towing, pitch) => {
    const s = start()
    Object.assign(s, { engine: true, towing, pitch, truckParked: true, towX: 0, towZ: s.z + 9.8, towYaw: 0 })
    step(s, { driver: { drive: 1, actions: [] } }, 0.05)
    return s
  }
  const s = drive(true, 0.14)
  assert.ok(s.speed > 0 && s.speed < drive(false, 0.14).speed && s.speed < drive(true, 0).speed)
  const tape = new Recorder()
  tape.add(s)
  const startZ = s.towZ
  for (let i = 0; i < 20; i++) step(s, { driver: { drive: 1, steer: 0.25, actions: [] } }, 0.05)
  tape.add(s)
  assert.ok(s.towZ < startZ)
  assert.ok(s.towTrackLeft !== s.towTrackRight)
  const middle = tape.pose(0.55)
  assert.ok(middle.towZ > s.towZ && middle.towZ < startZ)
})

for (const [passage, duty, team] of [
  ['digue', 'ai', 'Iris'],
  ['bac', 'human', 'Atlas'],
]) {
  test('Delta • parcours entier par ' + passage + ', avec reprise en marche et au treuil', (t) => {
    let s = start({ vehicle: passage === 'bac' ? 'belierA' : 'belier' })
    const completed = new Set()
    for (let n = 0; s.phase === 'playing' && n < 35000; n++) {
      const chief = { actions: [] }
      if (!n) chief.actions.push('order')
      if (s.truckFault && !s.truckDuty) assert.ok(issueIntervention(s, duty))
      if (s.truckFault && duty === 'human') fieldAction(s, hoodPoint(s))
      if (s.truckFault && duty === 'ai' && !s.hatchOpen) chief.actions.push('hatch')
      if (s.goal.task === 'crossing' && !s.crossing) issueIntervention(s, passage)
      if (s.goal.task === 'semaphore' && s.arrived) {
        if (!s.hatchOpen) chief.actions.push('hatch')
        chief.binoculars = signalBearing(s)
        if (s.scan === 1) chief.actions.push('mark')
      }
      if (s.goal.task === 'evacuation' && !s.evacOrder) issueIntervention(s, team)
      if (s.goal.task === 'hitch' && s.arrived && !s.hooked) {
        assert.ok(fieldBlocked(s, s.towX, s.towZ))
        fieldAction(s, s)
        assert.equal(s.hooked, false)
        fieldAction(s, ringPoint(s))
        assert.ok(s.hooked)
        const x = s.towX
        step(s, { commander: { outside: true }, driver: {} }, 0.05)
        assert.equal(x, s.towX)
      }
      step(s, { commander: chief }, 0.05)
      if (!completed.has(s.stage) && (s.arrived || s.towing)) {
        completed.add(s.stage)
        s = resume(s)
      }
      if (s.towing) {
        const p = towPivot(s.x, s.z, s.yaw)
        assert.ok(Math.abs(Math.hypot(p.x - s.towX, p.z - s.towZ) - 6.6) < 1e-6)
      }
    }
    assert.equal(s.phase, 'won', s.objective)
    assert.ok(s.distance > 8000)
    assert.equal(s.breaks, 0)
    assert.equal(s.recovered, true)
    assert.equal(s.evacuated, team)
    assert.equal(s.reports, 1)
    assert.equal(s.truckLanes & 1, passage === 'digue' ? 1 : 0)
    assert.ok(s.towZ > 808 && Math.abs(s.towX) < 7 && s.z > 818)
    assert.equal(completed.size, 6)
    t.diagnostic(Math.round(s.distance) + ' m en ' + Math.round(s.time) + ' secondes')
  })
}

function withCanvas(t) {
  const brushes = new Proxy(
    {},
    { get: (_, key) => (key === 'getImageData' ? () => ({ data: new Uint8Array(4) }) : () => brushes) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  t.after(() => delete globalThis.document)
}

test('Rendu • capot et intervenant, passage, signal, équipes et suspension du blindé tracté', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { fieldScenery } = await vite.ssrLoadModule('/src/world-interventions.js')
  const { convoyVehicle } = await vite.ssrLoadModule('/src/world-convoy.js')
  withCanvas(t)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const textures = {
    region: 'delta',
    low: true,
    steel: null,
    steelN: null,
    tiles: null,
    tilesN: null,
    concrete: null,
    concreteN: null,
  }
  const draw = fieldScenery(scene, terrain, textures),
    truck = convoyVehicle(scene, terrain, textures)
  const s = start()
  function show(i) {
    at(s, i)
    camera.position.set(s.x, s.y + 3, s.z)
    draw(s, camera)
    truck(s, camera)
    scene.updateMatrixWorld()
    scene.traverseVisible((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name))
  }
  Object.assign(s, { truckFault: true, inspectorTime: 6, truckDuty: 'ai' })
  show(0)
  assert.ok(scene.getObjectByName('Capot de visite').visible)
  s.truckFault = false
  show(1)
  assert.ok(scene.getObjectByName('PONT FERMÉ').visible)
  Object.assign(s, { crossing: 'bac', delay: 32 })
  show(2)
  assert.ok(scene.getObjectByName('Bac de liaison').visible)
  assert.ok(scene.getObjectByName('Sémaphore de secours').visible)
  show(3)
  assert.equal(scene.children.filter((o) => o.name.startsWith('À pied') && o.visible).length, 4)
  s.hooked = true
  show(4)
  assert.ok(scene.getObjectByName('Bélier immobilisé').visible)
  show(5)
  assert.equal(scene.getObjectByName('Bélier immobilisé').visible, false)
})
