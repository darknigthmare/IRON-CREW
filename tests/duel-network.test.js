import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { decodeSnapshot } from '../src/net.js'
import { aimAt, LIFT_RATE, TURN_RATE, ROLES } from '../src/sim.js'

async function waitFor(check, timeout = 6000) {
  const end = performance.now() + timeout
  while (!check()) {
    if (performance.now() > end) assert.fail('Délai dépassé pour ' + check)
    await sleep(20)
  }
}

async function connect(url, team, role, options) {
  const ws = new WebSocket(url)
  const client = { ws, send: (packet) => ws.send(JSON.stringify(packet)) }
  ws.on('message', (data) => {
    const packet = JSON.parse(data)
    if (packet.type === 'joined') client.joined = packet
    if (packet.type === 'error') client.error = packet.message
    if (packet.type === 'state' || packet.type === 'patch') {
      client.state = decodeSnapshot(client.state, packet)
      client.occupants = packet.occupants
    }
  })
  await once(ws, 'open')
  client.send({ type: 'join', team, role, name: team + '-' + role, delta: true, ...options })
  await waitFor(() => client.joined && client.state)
  assert.equal(client.joined.team, team)
  assert.equal(client.joined.role, role)
  return client
}

const axis = (n) => Math.max(-1, Math.min(1, n))

// Utiliser uniquement les commandes publiques. Aucune avance forcée du temps
// ni écriture de la position, de la visée ou des stocks sur le serveur.
test(
  'duel complet • huit clients simultanés, conflit de siège, relève et retour du chargeur',
  { timeout: 80000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const custom = { sites: [0], task: 'fixed', count: 2, incident: false, returnHome: false, minutes: 8 }
    const a = { driver: await connect(url, 'A', 'driver', { duel: true, operation: 'custom', custom }) }
    const b = {}
    const { code } = a.driver.joined
    await Promise.all(
      ['A', 'B'].flatMap((team) =>
        ROLES.map(async (role) => {
          const crew = team === 'A' ? a : b
          if (!crew[role]) crew[role] = await connect(url, team, role, { code })
        }),
      ),
    )
    const all = () => [...Object.values(a), ...Object.values(b)]
    const full = (client) =>
      Object.keys(client.occupants).length === 4 && client.state.duel.rival.players === 4
    await waitFor(() => all().every(full))
    assert.equal(all().length, 8)
    a.loader.send({ type: 'role', role: 'driver' })
    await waitFor(() => a.loader.error)
    assert.match(a.loader.error, /occupé/)
    assert.equal(a.loader.occupants.loader, 'A-loader')
    await waitFor(() => all().every((c) => c.state.duel.status === 'racing'), 10000)
    for (const crew of [a, b]) {
      crew.driver.send({ type: 'input', actions: ['engine'] })
      crew.loader.send({ type: 'input', actions: ['he'] })
      crew.commander.send({ type: 'input', actions: ['hatch'] })
    }
    await waitFor(() => [a, b].every((c) => c.driver.state.engine && c.gunner.state.carried === 'HE'))
    let relief = false
    while (a.driver.state.duel.status === 'racing' && a.driver.state.time < 55) {
      for (const crew of [a, b]) {
        const s = crew.driver.state
        if (s.z - s.goal.z > 24) crew.driver.send({ type: 'input', drive: crew === a ? 1 : 0.5 })
        else crew.driver.send({ type: 'input', actions: ['brake'] })
      }
      const s = a.gunner.state
      if (s.hits === 1 && !relief) {
        a.loader.ws.close()
        await waitFor(() => !a.gunner.occupants.loader && a.gunner.state.loading > 0)
        assert.equal(a.gunner.state.carried, 'HE')
        a.loader = await connect(url, 'A', 'loader', { code })
        await waitFor(() => all().every(full))
        relief = true
      }
      if (s.arrived && s.marked < 0) a.commander.send({ type: 'input', actions: ['mark'] })
      if (s.marked >= 0 && s.round) {
        const { turn, lift } = aimAt(s, s.targets[s.marked])
        const ready = Math.hypot(turn, lift) < 0.012
        a.gunner.send({
          type: 'input',
          turn: ready ? 0 : axis(turn / (0.2 * TURN_RATE)),
          lift: ready ? 0 : axis(lift / (0.2 * LIFT_RATE)),
          actions: ready ? ['fire'] : [],
        })
      }
      await sleep(60)
    }
    assert.ok(relief)
    await waitFor(() => all().every((c) => c.state.duel.status === 'finished'))
    assert.ok(all().every(full))
    for (const client of all()) {
      assert.equal(client.state.duel.winner, 'A')
      assert.equal(client.state.phase, client.joined.team === 'A' ? 'won' : 'lost')
      assert.equal(client.state.time, a.driver.state.time)
      assert.ok(client.state.distance > 0)
    }
    assert.equal(a.driver.state.hits, 2)
    assert.equal(a.driver.state.shot.round, 'HE')
    assert.equal(b.driver.state.duel.rival.hits, 2)
    t.diagnostic(
      'A • ' +
        a.driver.state.hits +
        ' / 2 en ' +
        a.driver.state.time.toFixed(2) +
        ' s. B • ' +
        b.driver.state.hits +
        ' / 2.',
    )
    for (const client of all()) client.ws.close()
  },
)
