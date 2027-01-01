import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { CrewLink } from '../src/crew-link.js'
import { reservations } from '../src/crew-server.js'
import { SnapshotBuffer } from '../src/net.js'

async function serve(t) {
  const service = await createServer()
  t.after(() => service.close())
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  return 'ws://127.0.0.1:' + service.server.address().port + '/crew'
}

async function connect(url) {
  const ws = new WebSocket(url)
  const inbox = []
  ws.on('message', (data) => inbox.push(JSON.parse(data)))
  await once(ws, 'open')
  return {
    ws,
    send(msg) {
      ws.send(JSON.stringify(msg))
    },
    async wait(type, accept = () => true) {
      const signal = AbortSignal.timeout(5000)
      while (true) {
        if (!inbox.length) await once(ws, 'message', { signal }).catch(() => assert.fail(type + ' ' + accept))
        const msg = inbox.shift()
        if (msg.type === type && accept(msg)) return msg
      }
    },
  }
}

test('reprise • relais IA du chargeur, place réservée, reprise complète et départ volontaire', async (t) => {
  const url = await serve(t)
  const [pilot, guest, observer] = await Promise.all([connect(url), connect(url), connect(url)])
  pilot.send({ type: 'join', role: 'gunner', operation: 'escorte', mapId: 'cimes' })
  const identity = await pilot.wait('joined')
  const { code } = identity
  assert.equal(identity.ticket, undefined)
  guest.send({ type: 'join', code, role: 'loader', name: 'Jules', reconnect: true, delta: true })
  const { ticket } = await guest.wait('joined')
  assert.ok(ticket)
  const withLoader = await pilot.wait('state', (m) => m.occupants.loader)
  assert.equal(withLoader.state.operation, 'escorte')
  assert.ok(!JSON.stringify(withLoader).includes(ticket))
  const request = { type: 'resume', code, ticket }
  observer.send(request)
  assert.equal((await observer.wait('error')).retry, true)
  guest.send({ type: 'input', actions: ['he'] })
  await pilot.wait('state', (m) => m.state.carried === 'HE')
  pilot.send({ type: 'input', actions: ['fire'] })
  await pilot.wait('state', (m) => m.state.shots === 1)
  guest.ws.terminate()
  const relay = await pilot.wait('state', (m) => !m.occupants.loader && m.state.loading > 0)
  assert.ok(relay.state.crewAI.loader)
  observer.send({ type: 'seats', code })
  const lobby = await observer.wait('seats')
  assert.ok(!JSON.stringify(lobby).includes(ticket))
  assert.ok(lobby.occupied.A.includes('loader'))
  pilot.send({ type: 'role', role: 'loader' })
  assert.match((await pilot.wait('error')).message, /réservé/)
  observer.send({ type: 'join', code, role: 'loader', name: 'Jules' })
  assert.match((await observer.wait('error')).message, /réservé/)
  observer.send({ ...request, ticket: 'inconnu' })
  assert.match((await observer.wait('error')).message, /expirée/)
  observer.send({ ...request, role: 'commander', name: 'Inconnu', mapId: 'delta', team: 'B' })
  const joined = await observer.wait('joined')
  assert.equal(joined.role, 'loader')
  assert.equal(joined.mapId, 'cimes')
  const sync = await observer.wait('state')
  assert.equal(sync.occupants.loader, 'Jules')
  assert.ok(!sync.state.crewAI.loader)
  assert.ok(sync.state.time >= relay.state.time)
  assert.ok(sync.state.carried === 'HE' || sync.state.round === 'HE')
  assert.equal((await observer.wait('patch')).base, sync.state.time)
  observer.ws.close(1000)
  await pilot.wait('state', (m) => m.state.time > sync.state.time && !m.occupants.loader)
  pilot.send({ type: 'role', role: 'loader' })
  assert.equal((await pilot.wait('joined')).role, 'loader')
})

test('reprise • le ticket reste lié au camp et suit le dernier changement de poste', async (t) => {
  const url = await serve(t)
  const [a, b, r] = await Promise.all([connect(url), connect(url), connect(url)])
  a.send({ type: 'join', duel: true, role: 'driver', name: 'Alpha' })
  const { code } = await a.wait('joined')
  b.send({ type: 'join', code, team: 'B', role: 'commander', name: 'Bravo', reconnect: true })
  const { ticket } = await b.wait('joined')
  b.send({ type: 'role', role: 'driver' })
  assert.equal((await b.wait('joined')).role, 'driver')
  await a.wait('state', (m) => m.state.duel.status === 'countdown')
  b.ws.terminate()
  await a.wait('state', (m) => m.state.duel.status === 'waiting' && m.state.duel.rival.players === 0)
  r.send({ type: 'resume', code, ticket, team: 'A', role: 'commander' })
  const joined = await r.wait('joined')
  assert.equal(joined.role, 'driver')
  assert.equal(joined.team, 'B')
  const frame = await r.wait('state')
  assert.deepEqual(frame.occupants, { driver: 'Bravo' })
  assert.equal(frame.state.duel.status, 'countdown')
})

test('reprise • expiration à l’échéance sans prolongation par consultation', () => {
  const room = {
    held: new Map([
      ['commander', { until: 20000 }],
      ['driver', { until: 23000 }],
    ]),
  }
  assert.equal(reservations(room, 19999).size, 2)
  assert.deepEqual([...reservations(room, 20000).keys()], ['driver'])
  assert.equal(reservations(room, 30000).size, 0)
})

async function until(test) {
  const deadline = performance.now() + 5000
  while (!test()) {
    if (performance.now() > deadline) assert.fail('Délai dépassé')
    await sleep(10)
  }
}

test('client web • perte, reprise du salon vide, mesure aller-retour et annulation', async (t) => {
  const url = await serve(t)
  const joins = [],
    labels = [],
    notices = [],
    failures = []
  let type,
    interruptions = 0
  const link = new CrewLink(url, {
    joined: (role, code) => joins.push({ role, code }),
    frame: (msg) => {
      type ??= msg.type
    },
    status: (label) => labels.push(label),
    notify: (text) => notices.push(text),
    disconnected: (text) => failures.push(text),
    interrupted: () => {
      interruptions++
    },
  })
  t.after(() => link.close())
  await link.connect({ role: 'gunner', mode: 'training' })
  await until(() => labels.some((line) => line.includes('ms')))
  assert.equal(type, 'state')
  const old = link.socket
  old.close(4000)
  await until(() => interruptions === 1)
  type = undefined
  assert.equal(link.send({ type: 'input', actions: ['fire'] }), false)
  assert.match(link.label, /Reconnexion/)
  await until(() => joins.length === 2)
  assert.equal(type, 'state')
  assert.deepEqual(joins[1], joins[0])
  assert.notEqual(link.socket, old)
  assert.equal(link.send({ type: 'input' }), true)
  assert.equal(notices.length, 1)
  link.socket.close(4000)
  await until(() => interruptions === 2)
  link.close()
  await sleep(350)
  assert.equal(joins.length, 2)
  assert.deepEqual(failures, [])
})

test('interpolation • camion, chenilles en sens opposés et états sans camion', () => {
  const poses = new SnapshotBuffer()
  const start = { time: 0, yaw: 0, turret: 0, recoil: 0, targets: [], phase: 'playing' }
  const a = { ...start, truckZ: 20, truckDistance: 80, trackLeft: 1, trackRight: -1 }
  const b = { ...a, time: 0.05, truckZ: 18, truckDistance: 84, trackLeft: 3, trackRight: -3 }
  poses.push(a, 0)
  poses.push(b, 50)
  const pose = poses.pose(75)
  assert.equal(pose.truckZ, 19)
  assert.equal(pose.truckDistance, 82)
  assert.equal(pose.trackLeft, 2)
  assert.equal(pose.trackRight, -2)
  poses.push(start, 100)
  poses.push({ ...start, time: 0.05 }, 150)
  assert.equal(poses.pose(175).truckZ, undefined)
})

test('client web • refus initial et annulation pendant l’embarquement sans nouvelle tentative', async (t) => {
  const url = await serve(t)
  const denied = new CrewLink(url, {})
  await assert.rejects(denied.connect({ role: 'invalide' }), /Poste invalide/)
  assert.equal(denied.closed, true)
  const cancelled = new CrewLink(url, {})
  const boarding = cancelled.connect({ role: 'driver' })
  cancelled.close()
  await assert.rejects(boarding, /annulé/)
  assert.equal(cancelled.attempt, 0)
})

test('client web • liaison silencieuse, délai borné et retour au briefing sans créer un autre salon', async (t) => {
  const url = await serve(t)
  const failures = []
  const link = new CrewLink(url, {
    joined: () => {},
    frame: () => {},
    status: () => {},
    interrupted: () => {},
    disconnected: (message) => failures.push(message),
  })
  t.after(() => link.close())
  await link.connect({ role: 'commander' })
  // Avancer uniquement l'échéance locale, sans accélérer l'horloge du serveur.
  const realTimeout = globalThis.setTimeout
  t.mock.method(globalThis, 'setTimeout', (fn, delay, ...args) =>
    realTimeout(fn, delay === 20000 ? 1 : delay, ...args),
  )
  link.lastReceived = performance.now() - 10000
  link.ping()
  assert.equal(link.online, false)
  await until(() => link.closed)
  assert.equal(failures.length, 1)
  assert.match(failures[0], /Rejoignez/)
  assert.equal(link.resume, null)
  assert.equal(link.socket, null)
})
