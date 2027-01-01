import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { createSim, step, rolesFor } from '../src/sim.js'
import { breakdown } from '../src/mission-flow.js'
import { CREW_TASKS } from '../src/crew-ai.js'
import { blocked } from '../src/terrain.js'
import { Recorder } from '../src/recorder.js'
import { decodeSnapshot } from '../src/net.js'

const dt = 1 / 60
const tap = (...actions) => ({ actions })
const chief = (...actions) => ({ commander: tap(...actions) })

function run(s, seconds, inputs = {}, until = () => false) {
  for (let n = 0; n < Math.round(seconds / dt); n++) {
    step(s, inputs, dt)
    if (until(s)) return
  }
  assert.ok(until(s) || s.phase === 'playing', s.outcome)
}

test('la relève ne déclenche ni commande fantôme ni modification rétroactive du replay', () => {
  for (const vehicle of ['belier', 'belierA']) {
    const s = createSim('mission', 'clear', { vehicle })
    const recorder = new Recorder()
    recorder.add(s)
    const first = s.crewAI
    assert.deepEqual(Object.keys(first), rolesFor(vehicle))
    step(s, { gunner: tap('slow', 'holdFire'), loader: {} }, dt)
    assert.equal(s.slow, false)
    assert.equal(s.holdFire, false)
    assert.deepEqual(Object.keys(s.crewAI), ['driver', 'commander'])
    run(s, 4)
    recorder.add(s)
    assert.equal(recorder.at(0).crewAI, first)
    assert.equal(first.driver.task, 'wait')
    assert.equal(recorder.at(1).crewAI.driver.task, 'drive')
    assert.deepEqual(Object.keys(s.crewAI).sort(), [...rolesFor(vehicle)].sort())
    const holding = s.crewAI
    run(s, 1)
    assert.equal(s.crewAI, holding)
    for (const order of Object.values(holding)) assert.ok(CREW_TASKS[order.task])
  }
})

test('le conducteur adapte son allure à la trappe, au sol, à la consigne et freine à la halte', () => {
  const s = createSim('mission', 'rain')
  step(s, chief('order', 'slow'), dt)
  run(s, 8, chief())
  assert.equal(s.speed, 6)
  step(s, chief('resume'), dt)
  run(s, 5, chief())
  // La puissance disponible aux chenilles limite la relance au-delà de 6 m/s.
  assert.ok(s.speed > 13 && s.speed < 14)
  run(s, 2, chief())
  assert.equal(s.speed, 15)
  step(s, chief('hatch'), dt)
  run(s, 3, chief())
  assert.equal(s.speed, 9)
  step(s, chief('order'), dt)
  assert.ok(s.brake)
  assert.equal(s.crewAI.driver.task, 'brake')
  run(s, 1.3, chief())
  assert.equal(s.speed, 0)
  assert.equal(s.crewAI.driver.task, 'wait')
  step(s, chief('slow', 'holdFire'), dt)
  assert.ok(s.slow && s.holdFire)
  step(s, { ...chief(), driver: {}, gunner: tap('fire') }, dt)
  assert.ok(!s.slow && !s.holdFire)
  assert.equal(s.shots, 1)
  assert.equal(s.crewAI.gunner, undefined)
})

test('la suspension du tir conserve le suivi et la reprise restitue les mêmes décisions après sauvegarde', () => {
  const s = createSim('training')
  step(s, chief('order', 'holdFire'), dt)
  run(s, 20, chief(), (state) => state.arrived)
  assert.ok(s.arrived)
  step(s, chief('mark'), dt)
  run(s, 3, chief())
  assert.ok(s.holdFire)
  assert.equal(s.crewAI.gunner.task, 'track')
  assert.ok(Math.abs(s.turret) > 0.1)
  assert.equal(s.shots, 0)
  const restored = JSON.parse(JSON.stringify(s))
  for (const state of [s, restored]) {
    step(state, chief('freeFire'), dt)
    assert.equal(state.shots, 1)
    assert.equal(state.hits, 1)
    assert.equal(state.carried, 'AP')
    assert.equal(state.loading, 0)
    run(state, 1, chief())
    assert.equal(state.crewAI.loader.task, 'load')
  }
  assert.deepEqual(restored, s)
})

test('le chargeur prépare un HE mobile, le tireur reprend le suivi avant de tirer', () => {
  const s = createSim('mission', 'clear', { operation: 'bastion' })
  run(s, 45, { gunner: {} }, (state) => state.marked >= 0)
  assert.ok(s.marked >= 0)
  run(s, 3, { gunner: {} })
  assert.equal(s.crewAI.loader.task, 'carry')
  assert.equal(s.carried, 'HE')
  assert.equal(s.ammo, 17)
  assert.equal(s.shots, 0)
  run(s, 0.4)
  assert.equal(s.shots, 0)
  run(s, 1, {}, (state) => state.shots > 0)
  assert.equal(s.shots, 1)
  assert.equal(s.ammo, 17)
  run(s, 5, {}, (state) => state.shots === 2)
  assert.equal(s.shot.round, 'HE')
  assert.equal(s.hits, 2)
})

test('le chef IA rabat sa trappe après interruption et laisse au joueur le contrôle de la sienne', () => {
  const s = createSim('mission', 'rain', { operation: 'echo' })
  run(s, 45, {}, (state) => state.scan > 0.25)
  assert.equal(s.crewAI.commander.task, 'scan')
  assert.ok(s.aiHatch && s.hatchOpen)
  const handover = structuredClone(s)
  run(s, 2, { driver: { drive: 1 } })
  assert.equal(s.scan, 0)
  assert.ok(!s.aiHatch && !s.hatchOpen)
  run(handover, 2, { commander: {}, driver: { drive: 1 } })
  assert.equal(handover.scan, 0)
  assert.ok(!handover.aiHatch && handover.hatchOpen)
})

test('le navigateur prévient en cas de détour prolongé sans répéter la consigne à chaque pas', () => {
  const s = Object.assign(createSim(), { engine: true, speed: 4, yaw: Math.PI, z: 602 })
  run(s, 8, { driver: { drive: 0.3 } })
  const warnings = s.radio.filter((m) => m.role === 'commander')
  assert.equal(warnings.length, 1)
  assert.match(warnings[0].text, /nord/)
})

test('le conducteur anticipe le mur du garage avant le choc et revient sur le parcours', () => {
  const s = Object.assign(createSim(), { z: 880, speed: 14, engine: true, time: 2 })
  let tookDetour = false
  for (let n = 0; n < 85 / dt && s.stage === 0; n++) {
    const before = s.speed
    step(s, {}, dt)
    assert.ok(!blocked(s.x, s.z))
    assert.ok(before - s.speed <= 10 * dt + 1e-8)
    if (s.crewAI.driver.task === 'detour') tookDetour = true
  }
  assert.equal(s.repairs, 0)
  assert.ok(tookDetour)
  assert.equal(s.stage, 1)
})

test('la panne choisit un spécialiste disponible et accepte une relève avant intervention', () => {
  for (const [vehicle, fault, first, fallback] of [
    ['belier', 'engine', 'driver', 'loader'],
    ['belier', 'tracks', 'loader', 'driver'],
    ['belierA', 'tracks', 'driver', 'gunner'],
    ['belierA', 'radio', 'commander', 'gunner'],
  ]) {
    const s = createSim('training', 'clear', { vehicle })
    breakdown(s, fault)
    run(s, 4)
    assert.equal(s.repairer, first)
    assert.equal(s.crewAI[first].task, 'assist')
    assert.equal(s.repair, 0)
    run(s, 5, { [first]: {} })
    assert.equal(s.repairer, fallback)
    assert.equal(s.crewAI[fallback].task, 'repair')
    assert.equal(s.crewAI[first], undefined)
    assert.equal(s.radio.at(-1).role, fallback)
    run(s, 5, { [first]: {} })
    assert.equal(s.repairs, 1)
    assert.equal(s.repairer, null)
    assert.equal(s.systems[fault], 1)
    if (vehicle === 'belierA') assert.ok(!s.radio.some((m) => m.role === 'loader'))
  }
})

test('la décision du chef et les équipages complets interrompent l’initiative de réparation', () => {
  const s = createSim()
  breakdown(s, 'tracks', true)
  run(s, 20, chief())
  assert.equal(s.repair, 0)
  step(s, chief('mark'), dt)
  assert.equal(s.decision, 'bypass')
  assert.equal(s.repairer, null)
  const team = Object.fromEntries(rolesFor(s.vehicle).map((role) => [role, {}]))
  breakdown(s, 'engine')
  run(s, 35, team)
  assert.equal(s.repair, 0)
  assert.deepEqual(s.crewAI, {})
  step(s, { ...team, gunner: tap('repair') }, dt)
  assert.equal(s.repairer, 'gunner')
  assert.equal(s.radio.at(-1).role, 'gunner')
})

test(
  'WebSocket • le serveur arbitre les consignes et publie le relais sans double occupation',
  { timeout: 8000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const socket = new WebSocket(url)
    const send = (packet) => socket.send(JSON.stringify(packet))
    const inbox = []
    socket.on('message', (data) => inbox.push(JSON.parse(data)))
    let s
    async function wait(condition) {
      const signal = AbortSignal.timeout(3000)
      while (true) {
        if (!inbox.length) await once(socket, 'message', { signal })
        const packet = inbox.shift()
        if (!['state', 'patch'].includes(packet.type)) continue
        s = decodeSnapshot(s, packet)
        assert.ok(s)
        for (const role of rolesFor(s.vehicle)) assert.notEqual(!!packet.occupants[role], !!s.crewAI[role])
        if (condition(s, packet.occupants)) return
      }
    }
    await once(socket, 'open')
    send({ type: 'join', role: 'commander', delta: true })
    await wait((state) => state.time > 0)
    send({ type: 'input', actions: ['slow', 'holdFire'] })
    await wait((state) => state.slow && state.holdFire)
    send({ type: 'role', role: 'gunner' })
    await wait((_, occupied) => occupied.gunner)
    assert.ok(!s.slow && !s.holdFire)
    send({ type: 'input', role: 'commander', actions: ['slow', 'holdFire', 'fire'] })
    await wait((state) => state.shots > 0)
    assert.ok(!s.slow && !s.holdFire)
    socket.close()
  },
)
