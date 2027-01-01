import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, hint, step } from '../src/sim.js'
import { moveWalkers, transfer } from '../src/crew-world.js'

const dt = 1 / 60
function run(s, inputs, seconds) {
  for (let i = 0; i < Math.round(seconds / dt); i++) step(s, inputs, dt)
}

function range(options) {
  const s = createSim('training', 'clear', options)
  s.x = s.goal.x
  s.z = s.goal.z
  return s
}

test('inspection solo • les bots attendent la remontée avant de désigner les disques et de tirer', () => {
  for (const vehicle of ['belier', 'belierA']) {
    const s = range({ vehicle })
    run(s, { driver: { outside: true } }, 12)
    assert.equal(s.marked, -1)
    assert.equal(s.shots, 0)
    assert.equal(s.crewAI.gunner.task, 'wait')
    run(s, { driver: {} }, 12)
    assert.equal(s.hits, s.targets.length)
  }
})

test('inspection coopérative • une désignation en cours ne fait pas tourner la tourelle à côté du pilote', () => {
  const s = range()
  s.walkers = {}
  run(s, { driver: {} }, 2.7)
  assert.ok(s.marked >= 0)
  const turn = s.turret
  assert.equal(transfer(s, 'driver', true), undefined)
  for (let i = 0; i < 300; i++) {
    const inputs = { driver: { actions: [] }, commander: {} }
    moveWalkers(s, inputs, dt)
    step(s, inputs, dt)
  }
  assert.equal(s.shots, 0)
  assert.equal(s.turret, turn)
  assert.match(hint(s, 'commander'), /retour de l’équipage/)
  assert.equal(transfer(s, 'driver', false), undefined)
  run(s, { driver: {}, commander: {} }, 0.4)
  assert.equal(s.shots, 0)
  run(s, { driver: {}, commander: {} }, 1)
  assert.equal(s.hits, 1)
})

test('relève au pas de tir • le chef sait comment libérer le conducteur si la vue est masquée', () => {
  const s = range({ mapId: 'cimes' })
  s.x -= 25
  run(s, { driver: {} }, 6)
  assert.ok(s.obstructed)
  run(s, { commander: {} }, 2)
  assert.equal(s.speed, 0)
  assert.equal(s.shots, 0)
  assert.match(hint(s, 'commander'), /O pour laisser le conducteur/)
  step(s, { commander: { actions: ['order'] } }, dt)
  run(s, { commander: {} }, 12)
  assert.ok(s.arrived && !s.obstructed)
  assert.ok(Math.abs(s.x - s.goal.x) < 6)
  step(s, { commander: { actions: ['mark'] } }, dt)
  run(s, { commander: {} }, 5)
  assert.equal(s.hits, 1)
})

test('relève tireur → chargeur • le bot demande une seule fois une munition après un tir manqué', () => {
  const s = range()
  run(s, { gunner: { turn: 0.9 } }, 7)
  step(s, { gunner: { actions: ['fire'] } }, dt)
  assert.equal(s.hits, 0)
  assert.ok(s.marked >= 0 && !s.round && s.carried)
  const calls = () => s.radio.filter((m) => m.role === 'gunner' && /attends le chargement/.test(m.text))
  run(s, { loader: {} }, 2)
  assert.equal(calls().length, 0)
  run(s, { loader: {} }, 8)
  assert.equal(calls().length, 1)
  step(s, { loader: { actions: ['load'] } }, dt)
  run(s, { loader: {} }, 3)
  assert.equal(s.hits, 1)
})

test('peloton • le pilote IA freine avant une caisse ou un piéton et repart quand la voie se dégage', () => {
  for (const pedestrian of [false, true]) {
    const s = createSim('training', 'rain')
    const other = { x: pedestrian ? 12 : 0, z: s.z - 30, yaw: 0, walkers: {} }
    if (pedestrian) other.walkers.loader = { x: 0, z: other.z }
    s.platoon = { team: 'A', other }
    step(s, { gunner: { actions: ['visit:0'] } }, dt)
    let slowing = false
    for (let i = 0; i < 600; i++) {
      const last = s.speed
      step(s, { gunner: {} }, dt)
      assert.ok(last - s.speed <= 10 * dt + 1e-8, 'collision brutale')
      if (s.crewAI.driver.task === 'brake') slowing = true
    }
    assert.ok(slowing)
    assert.equal(s.speed, 0)
    assert.equal(s.crewAI.driver.task, 'wait')
    assert.ok(s.z - other.z > (pedestrian ? 6 : 9))
    assert.equal(s.radio.filter((m) => /Passage occupé/.test(m.text)).length, 1)
    other.x = 12
    delete other.walkers.loader
    run(s, { gunner: {} }, 4)
    assert.ok(s.z < other.z)
    assert.equal(s.crewAI.driver.task, 'drive')
  }
})

test('Aurore • le poste du tireur ne répond pas pendant sa sortie, même à la reprise hors axe', () => {
  const s = createSim('mission', 'clear', { operation: 'escorte', vehicle: 'belierA', interventions: true })
  Object.assign(s, {
    x: s.goal.x,
    z: s.goal.z,
    dispatched: true,
    truckZ: s.goal.z + 22,
    truckGap: 22,
    truckFault: true,
    truckDuty: 'ai',
    inspectorTime: 1,
    turret: 0.4,
    elevation: 0.1,
  })
  const inputs = { gunner: { turn: 1, lift: 1, actions: ['fire', 'he'] } }
  run(s, inputs, 2)
  assert.equal(s.shots, 0)
  assert.equal(s.nextRound, 'AP')
  assert.equal(s.elevation, 0)
  assert.equal(s.turret, 0)
  s.inspectorTime = 0
  step(s, inputs, dt)
  assert.equal(s.shots, 1)
  assert.equal(s.nextRound, 'HE')
})
