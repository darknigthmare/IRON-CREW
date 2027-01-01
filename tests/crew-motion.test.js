import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { createSim, step } from '../src/sim.js'
import { createDuel, tickDuel } from '../src/duel.js'
import { transfer, footInput, moveWalkers, finishWork } from '../src/crew-world.js'
import { SnapshotBuffer } from '../src/net.js'

const dt = 1 / 60
const state = () => ({ ...createSim('training', 'clear'), walkers: {} })
const input = (walk, actions = []) => {
  const p = { input: { actions: [] } }
  footInput(p, { walk, actions })
  return p.input
}
const tick = (s, commands) => {
  moveWalkers(s, commands, dt)
  step(s, commands, dt)
  finishWork(s)
}

test('marche réseau • cap réel distinct du regard, recul et contact sur une seule composante', () => {
  const s = state()
  transfer(s, 'gunner', true)
  const w = s.walkers.gunner
  tick(s, { gunner: input({ yaw: 0, steer: 1 }) })
  assert.equal(w.yaw, 0)
  assert.equal(w.heading, Math.PI / 2)
  assert.equal(w.motion, 'walk')
  tick(s, { gunner: input({ yaw: 0, drive: -1 }) })
  assert.equal(Math.abs(w.heading), Math.PI)
  assert.equal(w.yaw, 0)
  for (let i = 0; i < 35; i++) tick(s, { gunner: input({ yaw: 0, steer: -1 }) })
  assert.equal(w.motion, 'idle')
  const { x, z, stride } = w
  tick(s, { gunner: input({ yaw: 0, drive: 1, steer: -1 }) })
  assert.equal(w.x, x)
  assert.ok(w.z < z)
  assert.equal(w.heading, 0)
  assert.ok(Math.abs(w.stride - stride - (z - w.z)) < 1e-8)
})

test('intervention • la prise de clé arrête le mouvement, sa fin libère le poste au même pas', () => {
  const s = state()
  s.systems.tracks = 0.74
  transfer(s, 'loader', true)
  const w = s.walkers.loader
  const { x, z } = w
  tick(s, { loader: input({ drive: 1, yaw: 0 }, ['repair']) })
  assert.deepEqual([w.x, w.z, w.stride], [x, z, 0])
  assert.equal(w.tool, 'wrench')
  assert.equal(w.heading, -Math.PI / 2)
  assert.match(transfer(s, 'loader', false), /Terminez/)
  for (let i = 0; i < 310 && s.incident; i++) tick(s, {})
  assert.equal(s.repairs, 1)
  assert.deepEqual([w.tool, w.motion, w.working], [null, 'idle', false])
  assert.equal(transfer(s, 'loader', false), undefined)
  s.systems.engine = 0.64
  tick(s, { loader: { actions: ['repair'] } })
  assert.equal(s.repairer, 'loader')
  assert.match(transfer(s, 'loader', true), /Terminez/)
})

test('relève • poste réservé à pied, conduite inhibée et retour du tireur IA après départ', () => {
  const s = state()
  s.engine = true
  s.turret = 1
  transfer(s, 'gunner', true)
  const driver = { drive: 1, steer: 1, actions: [] }
  tick(s, { driver })
  assert.equal(s.turret, 1)
  assert.equal(s.crewAI.gunner, undefined)
  assert.equal(s.distance, 0)
  assert.equal(transfer(s, 'gunner', false), undefined)
  tick(s, { driver })
  assert.equal(s.distance, 0)
  assert.ok(s.crewAI.gunner)
  assert.ok(s.turret < 1)
})

test('duel • le frein de sécurité ne compte pas comme un second joueur', () => {
  const duel = createDuel({ ...createSim(), walkers: {} })
  duel.status = duel.states.A.duel.status = duel.states.B.duel.status = 'racing'
  const { A, B } = duel.states
  A.time = 3
  A.hold = false
  transfer(A, 'loader', true)
  const pilot = { driver: { actions: [] } }
  for (const present of [true, false]) {
    const a = present ? { loader: { actions: [] } } : {}
    moveWalkers(A, a, dt)
    tickDuel(duel, a, pilot, dt)
    assert.equal(B.duel.rival.players, present ? 1 : 0)
    assert.equal(A.speed, 0)
    assert.equal(duel.absent.A, present ? 0 : dt)
  }
})

test('instantanés • marcher dès le premier déplacement, ranger la clé, empêcher le croisement de la coque', () => {
  const w = { x: 3, z: 820, yaw: 0, heading: 0, tool: null, stride: 0, motion: 'idle' }
  function middle(a, b) {
    const q = new SnapshotBuffer()
    for (const [i, walker] of [a, b].entries()) {
      const walkers = { loader: walker }
      q.push(
        { time: i * 0.05, phase: 'playing', targets: [], walkers, platoon: { other: { walkers } } },
        i * 50,
      )
    }
    const pose = q.pose(75)
    assert.deepEqual(pose.walkers, pose.platoon.other.walkers)
    return pose.walkers.loader
  }
  const moving = { ...w, x: 3.1, stride: 0.1, motion: 'walk', heading: Math.PI / 2 }
  const start = middle(w, moving)
  assert.equal(start.motion, 'walk')
  assert.equal(start.heading, Math.PI / 2)
  assert.ok(Math.abs(start.stride - 0.05) < 1e-8)
  const afterWork = middle({ ...w, motion: 'repair', working: true, tool: 'wrench' }, moving)
  assert.equal(afterWork.tool, null)
  assert.equal(afterWork.motion, 'walk')
  assert.equal(afterWork.working, false)
  assert.equal(middle(moving, { ...moving, motion: 'idle' }).motion, 'idle')
  assert.equal(middle(w, { ...w, x: -3 }).x, w.x)
  assert.equal(w.motion, 'idle')
})

test('coupure WebSocket en marche • le salon vide restitue un équipier arrêté à la même position', async (t) => {
  const service = await createServer()
  t.after(() => service.close())
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  async function connect(data) {
    const ws = new WebSocket(url)
    const messages = []
    ws.on('message', (data) => messages.push(JSON.parse(data)))
    await once(ws, 'open')
    ws.send(JSON.stringify(data))
    return {
      ws,
      async waitFor(type, accept = () => true) {
        const signal = AbortSignal.timeout(6000)
        while (true) {
          if (!messages.length) await once(ws, 'message', { signal })
          const message = messages.shift()
          if (message.type === 'error') assert.fail(message.message)
          if (message.type === type && accept(message)) return message
        }
      },
    }
  }
  const guest = await connect({ type: 'join', mode: 'training', role: 'loader', reconnect: true })
  const { ticket, code } = await guest.waitFor('joined')
  guest.ws.send(JSON.stringify({ type: 'exit' }))
  guest.ws.send(JSON.stringify({ type: 'input', walk: { yaw: 0, drive: 1 } }))
  const walking = await guest.waitFor('state', (m) => m.state.walkers.loader?.motion === 'walk')
  guest.ws.terminate()
  await once(guest.ws, 'close')
  const resumed = await connect({ type: 'resume', code, ticket })
  const atRest = (await resumed.waitFor('state')).state.walkers.loader
  assert.ok(atRest.stride >= walking.state.walkers.loader.stride)
  assert.equal(atRest.motion, 'idle')
  const later = (await resumed.waitFor('state')).state.walkers.loader
  assert.equal(later.z, atRest.z)
  assert.equal(later.stride, atRest.stride)
})

test('liaison silencieuse • reposer les pieds et interrompre la parole sans altérer la trame reçue', () => {
  const q = new SnapshotBuffer()
  const walker = { motion: 'walk', talking: true, stride: 0.13, x: 4, z: 780 }
  const frame = {
    time: 2,
    targets: [],
    phase: 'playing',
    walkers: { driver: walker },
    platoon: { other: { walkers: { gunner: walker, loader: { motion: 'repair', tool: 'wrench' } } } },
  }
  q.push(frame, 0)
  const still = q.pose(3500)
  assert.equal(still.walkers.driver.motion, 'idle')
  assert.equal(still.walkers.driver.talking, false)
  assert.equal(still.platoon.other.walkers.gunner.motion, 'idle')
  assert.equal(still.platoon.other.walkers.loader.tool, 'wrench')
  assert.equal(still.walkers.driver.stride, walker.stride)
  assert.equal(still, q.pose(3700))
  assert.equal(walker.motion, 'walk')
  assert.equal(walker.talking, true)
  q.push(frame, 4000)
  assert.equal(q.pose(4001), frame)
})

test('allure • le passage à la course conserve la phase et la cadence dépend du déplacement accepté', () => {
  const s = state()
  transfer(s, 'gunner', true)
  const w = s.walkers.gunner
  assert.equal(w.steps, 0)
  assert.equal(w.stepLength, 0.62)
  const walk = (run) => tick(s, { gunner: input({ yaw: 0, drive: 1, run }) })
  for (let i = 0; i < 60; i++) walk(false)
  const before = { ...w }
  assert.ok(Math.abs(w.steps - 3.65 / (0.39 + 0.19 * 3.65)) < 1e-8)
  for (let i = 0; i < 60; i++) walk(true)
  assert.ok(Math.abs(w.stride - before.stride - 6.4) < 1e-8)
  assert.ok(Math.abs(w.steps - before.steps - 6.4 / (0.39 + 0.19 * 6.4)) < 1e-8)
  assert.ok(w.steps - before.steps < 4)
  const after = { ...w }
  tick(s, { gunner: input({ yaw: 0, drive: 0 }) })
  assert.equal(w.steps, after.steps)
  const q = new SnapshotBuffer()
  for (const [i, walker] of [before, after].entries())
    q.push({ time: i * 0.05, phase: 'playing', targets: [], walkers: { gunner: walker } }, i * 50)
  const mid = q.pose(75).walkers.gunner
  assert.ok(Math.abs(mid.steps - (before.steps + after.steps) / 2) < 1e-8)
  assert.ok(Math.abs(mid.stepLength - (before.stepLength + after.stepLength) / 2) < 1e-8)
})
