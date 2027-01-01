import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { ROLES, createSim, step } from '../src/sim.js'
import { decodeSnapshot, SnapshotBuffer } from '../src/net.js'
import { startPlatoon, tickPlatoon, transfer, moveWalkers, footInput } from '../src/crew-world.js'
import { hullBlocked } from '../src/hulls.js'

async function waitFor(condition) {
  const limit = performance.now() + 5000
  while (!condition()) {
    if (performance.now() > limit) assert.fail('Délai dépassé ' + condition)
    await wait(10)
  }
}
async function connect(url, join) {
  const ws = new WebSocket(url)
  const client = { ws, voice: [], send: (data) => ws.send(JSON.stringify(data)) }
  ws.on('message', (data, binary) => {
    if (binary) return client.voice.push(data)
    const m = JSON.parse(data)
    if (m.type === 'joined') client.id = m
    if (m.type === 'seats') client.seats = m
    if (m.type === 'error') client.error = m.message
    if (m.state) {
      client.state = decodeSnapshot(client.state, m)
      client.crew = m.occupants
    }
  })
  await once(ws, 'open')
  if (join) {
    client.send({ type: 'join', delta: true, reconnect: true, ...join })
    await waitFor(() => client.id && client.state)
  }
  return client
}

test('peloton • deux équipages de quatre, relais IA, voix, texte, marche et reprise', async (t) => {
  const service = await createServer()
  t.after(() => service.close())
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  const pilot = await connect(url, { mode: 'training', platoon: true, role: 'driver', mapId: 'delta' })
  const { code } = pilot.id
  assert.ok(pilot.id.platoon && !pilot.id.duel)
  assert.equal(pilot.id.team, 'A')
  const squad = (team) =>
    Promise.all(
      ROLES.map((role) => (team === 'A' && role === 'driver' ? pilot : connect(url, { code, team, role }))),
    )
  const [a, b] = await Promise.all([squad('A'), squad('B')])
  const everyone = [...a, ...b]
  await waitFor(() =>
    everyone.every((p) => p.state.platoon.other.players === 4 && Object.keys(p.crew).length === 4),
  )
  const observer = await connect(url)
  observer.send({ type: 'seats', code })
  await waitFor(() => observer.seats)
  assert.equal(observer.seats.platoon, true)
  assert.equal(observer.seats.occupied.B.length, 4)
  assert.equal(b[0].state.platoon.team, 'B')
  assert.equal(b[0].state.x, a[1].state.platoon.other.x)
  assert.notEqual(a[0].state.livery, b[0].state.livery)
  assert.equal(pilot.state.platoon.other.radio, undefined)
  const outsider = await connect(url, { role: 'commander', mode: 'training' })
  for (const p of [pilot, a[2], b[1], outsider]) p.send({ type: 'voice', enabled: true })
  b[1].send({ type: 'radio', text: 'Passage libre' })
  await waitFor(() => pilot.state.radio.some((line) => line.text === '[B] Passage libre'))
  pilot.ws.send(Buffer.alloc(320, 56))
  await waitFor(() => a[2].voice.length === 1 && b[1].voice.length === 1)
  assert.equal(outsider.voice.length, 0)
  assert.equal(a[1].voice.length, 0)
  const loader = a[2]
  loader.send({ type: 'exit', x: 999, yaw: 999 })
  await waitFor(() => b[0].state.platoon.other.walkers.loader)
  const w = b[0].state.platoon.other.walkers.loader
  assert.equal(w.x, 3.1)
  loader.send({ type: 'role', role: 'commander' })
  await waitFor(() => loader.error)
  assert.match(loader.error, /bord/)
  loader.send({
    type: 'input',
    walk: { yaw: 0, drive: 987, x: 700 },
    actions: ['engine', 'he', 'fire', 'hatch'],
  })
  pilot.send({ type: 'input', drive: 1, actions: ['engine'] })
  await waitFor(() => pilot.state.walkers.loader?.stride > 0.15)
  loader.send({ type: 'input', actions: ['repair', 'service:radio'] })
  await waitFor(() => pilot.state.walkers.loader?.tool === 'wrench')
  assert.equal(pilot.state.walkers.loader.x, w.x)
  assert.equal(pilot.state.walkers.loader.motion, 'repair')
  assert.equal(pilot.state.distance, 0)
  assert.equal(pilot.state.carried, '')
  const pos = pilot.state.walkers.loader.z
  const { ticket } = loader.id
  loader.ws.terminate()
  await waitFor(() => !pilot.crew.loader)
  const returned = await connect(url, { type: 'resume', code, ticket, team: 'B' })
  assert.equal(returned.id.team, 'A')
  assert.equal(returned.state.walkers.loader.z, pos)
  assert.equal(returned.state.walkers.loader.tool, 'wrench')
  await waitFor(() => !returned.state.walkers.loader.working)
  returned.send({ type: 'enter' })
  await waitFor(() => !pilot.state.walkers.loader)
  b[0].ws.terminate()
  await waitFor(() => b[1].state.crewAI.driver)
  const backup = await connect(url, { type: 'resume', ticket: b[0].id.ticket, code })
  assert.equal(backup.id.team, 'B')
  assert.equal(backup.id.role, 'driver')
  assert.ok(!backup.state.crewAI.driver)
  assert.equal(
    outsider.state.radio.some((m) => m.text === '[B] Passage libre'),
    false,
  )
})

const room = () => ({
  state: { ...createSim('training', 'clear', { mapId: 'delta' }), walkers: {} },
  crew: new Map(),
})
test('peloton • collision frontale, dégagement et circulation autour du second blindé', () => {
  const A = room(),
    B = room(),
    match = { A, B }
  startPlatoon(match)
  Object.assign(B.state, { x: 0, z: 785, yaw: Math.PI, engine: true })
  A.state.engine = true
  const forward = { driver: { drive: 1, actions: [] } }
  const reverse = { driver: { drive: -1, actions: [] } }
  tickPlatoon(match, forward, forward, 0)
  for (let i = 0; i < 380; i++) tickPlatoon(match, forward, forward, 1 / 60)
  const gap = A.state.z - B.state.z
  assert.ok(gap >= 6.7 && gap < 7.4)
  assert.equal(A.state.speed, 0)
  assert.equal(B.state.speed, 0)
  assert.equal(hullBlocked(A.state, A.state.x, A.state.z - 0.3), true)
  const before = A.state.distance
  for (let i = 0; i < 60; i++) tickPlatoon(match, forward, forward, 1 / 60)
  assert.equal(before, A.state.distance)
  for (let i = 0; i < 90; i++) tickPlatoon(match, reverse, reverse, 1 / 60)
  assert.ok(A.state.z - B.state.z > gap + 2)
  assert.equal(A.state.platoon.other.z, B.state.z)
  B.state.walkers.loader = { x: 0, z: A.state.z - 4 }
  assert.equal(hullBlocked(A.state, 0, A.state.z - 1), true)
})

test('débarquement • réparation au bon composant, corps bloqué par le châssis, portée de remontée', () => {
  const s = room().state
  s.systems.tracks = 0.82
  s.speed = 1
  assert.match(transfer(s, 'gunner', true), /Immobilisez/)
  s.speed = 0
  for (const role of ROLES) assert.equal(transfer(s, role, true), undefined)
  assert.equal(new Set(Object.values(s.walkers).map((w) => [w.x, w.z].join())).size, 4)
  const client = { input: { actions: [] } }
  const tick = () => {
    const inputs = { gunner: client.input }
    moveWalkers(s, inputs, 1 / 60)
    step(s, inputs, 1 / 60)
  }
  footInput(client, { actions: ['repair', 'service:engine'] })
  tick()
  assert.equal(s.fault, 'tracks')
  assert.equal(s.repairer, 'gunner')
  assert.match(transfer(s, 'gunner', false), /intervention/)
  for (let i = 0; i < 310; i++) tick()
  assert.equal(s.systems.tracks, 1)
  assert.equal(s.walkers.gunner.tool, null)
  footInput(client, { walk: { drive: 1, yaw: Math.PI / 2, run: true } })
  for (let i = 0; i < 45; i++) tick()
  assert.ok(s.walkers.gunner.x <= -2)
  footInput(client, { walk: { drive: -1, yaw: 0, run: true } })
  for (let i = 0; i < 60; i++) tick()
  assert.match(transfer(s, 'gunner', false), /Rapprochez/)
})

test('peloton • interpolation des chenilles, angles et pas des marcheurs', () => {
  const queue = new SnapshotBuffer()
  for (let i = 0; i < 2; i++) {
    const w = { stride: i, x: i, z: 4, yaw: i ? -3.1 : 3.1 }
    const other = { trackLeft: 2 * i, yaw: w.yaw, walkers: { driver: w } }
    queue.push(
      { time: i * 0.05, walkers: { loader: w }, platoon: { other }, phase: 'playing', targets: [] },
      i * 50,
    )
  }
  const pose = queue.pose(75)
  assert.ok(Math.abs(pose.platoon.other.trackLeft - 1) < 1e-8)
  assert.ok(Math.abs(pose.walkers.loader.x - 0.5) < 1e-8)
  assert.ok(Math.abs(pose.platoon.other.walkers.driver.yaw) > 3.13)
})
