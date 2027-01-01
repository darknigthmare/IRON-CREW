import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from '../server.js'
import { WebSocket } from 'ws'
import { boarding } from '../src/lobby.js'

async function connect(url) {
  const ws = new WebSocket(url)
  const messages = []
  ws.on('message', (data) => messages.push(JSON.parse(data)))
  await once(ws, 'open')
  return {
    send(packet) {
      ws.send(JSON.stringify(packet))
    },
    close() {
      ws.close()
    },
    async wait(type, condition = () => true) {
      const deadline = AbortSignal.timeout(4500)
      while (true) {
        const next = messages.shift()
        if (!next) await once(ws, 'message', { signal: deadline })
        else if (next.type === type && condition(next)) return next
      }
    },
  }
}

test(
  'quatre postes en réseau, réplication, refus des conflits et reprise IA',
  { timeout: 14_000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const [driver, gunner, loader, commander] = await Promise.all(
      Array.from({ length: 4 }, () => connect(url)),
    )
    driver.send({ type: 'join', role: 'driver', mode: 'training', weather: 'dusk', name: 'Lou' })
    const { code } = await driver.wait('joined')
    assert.match(code, /^[A-Z0-9]{5}$/)
    gunner.send({ type: 'join', code, role: 'driver' })
    assert.match((await gunner.wait('error')).message, /occupé/)
    for (const [peer, role] of [
      [gunner, 'gunner'],
      [loader, 'loader'],
      [commander, 'commander'],
    ]) {
      peer.send({ type: 'join', code: code.toLowerCase(), role, name: role })
      assert.equal((await peer.wait('joined')).mode, 'training')
    }
    gunner.send({ type: 'role', role: 'driver' })
    assert.match((await gunner.wait('error')).message, /occupé/)
    gunner.send({
      type: 'input',
      role: 'driver',
      x: 700,
      drive: 30,
      actions: ['engine', 'hatch', 'he', 'fire'],
    })
    const first = await driver.wait('state', (m) => m.state.shots > 0)
    assert.deepEqual(first.occupants, {
      driver: 'Lou',
      gunner: 'gunner',
      loader: 'loader',
      commander: 'commander',
    })
    assert.equal(first.state.weather, 'dusk')
    assert.equal(first.state.shot.id, 1)
    gunner.send({ type: 'radio', text: '   Besoin   du chargeur ! ', role: 'driver' })
    const radio = await commander.wait('state', (m) => m.state.radio.at(-1)?.text === 'Besoin du chargeur !')
    assert.equal(radio.state.radio.at(-1).role, 'gunner')
    assert.equal(first.state.carried, '')
    assert.ok(!first.state.hatchOpen && !first.state.engine)
    assert.equal(first.state.x, 0)
    commander.send({ type: 'input', actions: ['hatch'] })
    loader.send({ type: 'input', actions: ['he'] })
    const held = await gunner.wait('state', (m) => m.state.carried === 'HE' && m.state.hatch > 0)
    assert.ok(held.state.hatch <= 1)
    loader.close()
    const takeover = await driver.wait('state', (m) => !m.occupants.loader && m.state.loading > 0)
    assert.equal(takeover.state.carried, 'HE')
    assert.equal(takeover.occupants.gunner, 'gunner')
    const reconnected = await connect(url)
    reconnected.send({ type: 'join', code, role: 'loader', name: 'Camille' })
    await reconnected.wait('joined')
    const loaded = await commander.wait('state', (m) => m.state.round === 'HE')
    assert.equal(loaded.occupants.loader, 'Camille')
    assert.equal(loaded.state.hatch, 1)
    assert.equal(loaded.state.shots, 1)

    driver.close()
    await reconnected.wait('state', (m) => !m.occupants.driver)
    reconnected.send({ type: 'role', role: 'driver' })
    assert.equal((await reconnected.wait('joined')).role, 'driver')
    reconnected.send({ type: 'input', drive: 1, actions: ['engine'] })
    const moving = await gunner.wait('state', (m) => m.state.speed > 0)
    assert.equal(moving.occupants.driver, 'Camille')
    assert.ok(!moving.occupants.loader)
    reconnected.close()
    commander.close()
    gunner.close()
  },
)

test('validation du salon, changement de rôle et gel de la partie vide', { timeout: 8000 }, async (t) => {
  const service = await createServer()
  t.after(() => service.close())
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  const first = await connect(url)
  for (const [field, value] of [
    ['mode', 'unknown'],
    ['role', 'unknown'],
    ['name', {}],
    ['code', 12345],
  ]) {
    first.send({ type: 'join', role: 'commander', [field]: value })
    await first.wait('error')
  }
  first.send({ type: 'join', role: 'commander', name: 'Élodie' })
  const { code, mode } = await first.wait('joined')
  assert.equal(mode, 'mission')
  first.send({ type: 'input', actions: ['hatch'] })
  const stop = await first.wait('state', (m) => m.state.hatch === 1)
  assert.equal(stop.occupants.commander, 'Élodie')
  first.close()
  await new Promise((resolve) => setTimeout(resolve, 450))
  const second = await connect(url)
  second.send({ type: 'join', code, role: 'driver' })
  const resume = await second.wait('state')
  assert.ok(resume.state.time - stop.state.time < 0.3)
  assert.equal(resume.state.hatch, 1)
  second.send({ type: 'input', drive: 1234, actions: ['engine', 'unknown', 'engine'] })
  const next = await second.wait('state', (m) => m.state.engine && m.state.speed > 0)
  assert.ok(next.state.speed < 17 && !next.state.shots)
  second.close()
})

test(
  'salle personnalisée • validation, deux protocoles compatibles et configuration imposée aux arrivants',
  { timeout: 8000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const first = await connect(url)
    const custom = {
      sites: [2, 0],
      task: 'defense',
      minutes: 18,
      count: 3,
      incident: true,
      returnHome: false,
    }
    const join = {
      type: 'join',
      role: 'driver',
      mode: 'mission',
      operation: 'custom',
      custom,
      livery: 'sable',
      delta: true,
    }
    for (const bad of [
      { custom: null },
      { custom: { ...custom, sites: [10] } },
      { operation: 42 },
      { livery: [] },
    ]) {
      first.send({ ...join, ...bad })
      await first.wait('error')
    }
    first.send(join)
    const welcome = await first.wait('joined')
    const snapshot = await first.wait('state')
    assert.equal(snapshot.state.livery, 'sable')
    assert.equal(snapshot.state.route.length, 2)
    assert.equal(snapshot.state.operation, 'custom')
    const patch = await first.wait('patch')
    assert.equal(patch.base, snapshot.state.time)
    assert.equal(patch.state.route, undefined)
    const second = await connect(url)
    second.send({ type: 'join', code: welcome.code, role: 'commander', operation: 'echo', livery: 'ardoise' })
    const identity = await second.wait('joined')
    assert.deepEqual(identity.custom, custom)
    assert.equal(identity.livery, 'sable')
    const sync = await first.wait('state', (m) => m.occupants.commander)
    const complete = await second.wait('state')
    assert.deepEqual(sync, complete)
    const after = await first.wait('patch', (m) => m.base === sync.state.time)
    const legacy = await second.wait('state', (m) => m.state.time === after.state.time)
    assert.equal(legacy.state.deadline, 1080)
    assert.deepEqual(after.occupants, legacy.occupants)
    first.close()
    second.close()
  },
)

test(
  'duel en réseau • affectation autoritaire, départ synchronisé et isolation des contrôles',
  { timeout: 14000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const [a, b] = await Promise.all([connect(url), connect(url)])
    a.send({ type: 'join', duel: true, role: 'driver', team: 'B', name: 'Alpha' })
    const start = await a.wait('joined')
    assert.equal(start.team, 'A')
    assert.equal(start.duel, true)
    const { code } = start
    await a.wait('state', (m) => m.state.duel.status === 'waiting')
    a.send({ type: 'input', actions: ['engine'], drive: 1 })
    b.send({ type: 'join', code, team: 'C', role: 'driver' })
    assert.match((await b.wait('error')).message, /Équipe/)
    b.send({ type: 'join', code, team: 'B', role: 'driver', name: 'Bravo' })
    assert.equal((await b.wait('joined')).team, 'B')
    const countdown = await b.wait('state', (m) => m.state.duel.status === 'countdown')
    assert.deepEqual(countdown.occupants, { driver: 'Bravo' })
    assert.equal(countdown.state.duel.rival.players, 1)
    b.send({ type: 'input', actions: ['engine'], drive: 1 })
    a.send({ type: 'role', team: 'B', role: 'gunner' })
    assert.match((await a.wait('error')).message, /équipe/)
    await a.wait('state', (m) => m.state.duel.remaining === 2)
    const racing = await a.wait('state', (m) => m.state.duel.status === 'racing')
    assert.deepEqual(racing.occupants, { driver: 'Alpha' })
    assert.equal(racing.state.engine, false)
    a.send({ type: 'input', team: 'B', role: 'driver', actions: ['engine'], drive: 1 })
    const moved = await a.wait('state', (m) => m.state.speed > 0)
    assert.equal(moved.state.duel.team, 'A')
    const stationary = await b.wait('state', (m) => m.state.time >= moved.state.time)
    assert.equal(stationary.state.engine, false)
    assert.equal(stationary.state.distance, 0)
    a.close()
    b.close()
  },
)

test(
  'Bélier 04 A • identité du véhicule, refus du chargeur et cycle à la relève du tireur',
  { timeout: 10000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const [pilot, gunner] = await Promise.all([connect(url), connect(url)])
    pilot.send({ type: 'join', role: 'driver', vehicle: 'incorrect' })
    assert.match((await pilot.wait('error')).message, /Véhicule/)
    pilot.send({ type: 'join', role: 'loader', vehicle: 'belierA' })
    assert.match((await pilot.wait('error')).message, /chargeur/)
    pilot.send({ type: 'join', role: 'driver', vehicle: 'belierA' })
    const { code, vehicle } = await pilot.wait('joined')
    assert.equal(vehicle, 'belierA')
    gunner.send({ type: 'join', role: 'loader', code, vehicle: 'belier' })
    assert.match((await gunner.wait('error')).message, /chargeur/)
    gunner.send({ type: 'join', role: 'gunner', code, vehicle: 'belier', name: 'Camille' })
    assert.equal((await gunner.wait('joined')).vehicle, 'belierA')
    gunner.send({ type: 'role', role: 'loader', vehicle: 'belier' })
    assert.match((await gunner.wait('error')).message, /chargeur/)
    gunner.send({ type: 'input', actions: ['he', 'fire'] })
    const cycling = await pilot.wait('state', (m) => m.state.loading > 0)
    assert.equal(cycling.state.vehicle, 'belierA')
    assert.equal(cycling.state.carried, 'HE')
    assert.equal(cycling.occupants.gunner, 'Camille')
    assert.equal(cycling.occupants.loader, undefined)
    gunner.close()
    const ready = await pilot.wait('state', (m) => !m.occupants.gunner && m.state.round === 'HE')
    assert.equal(ready.state.ammo, 17)
    assert.equal(ready.state.loading, 0)
    pilot.close()
  },
)

test('consultation des postes par code et par camp avant embarquement', async (t) => {
  const service = await createServer()
  t.after(() => service.close())
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  const [pilot, guest] = await Promise.all([connect(url), connect(url)])
  pilot.send({ type: 'join', role: 'driver', vehicle: 'belierA', duel: true, operation: 'echo', name: 'Lou' })
  const { code } = await pilot.wait('joined')
  guest.send({ type: 'seats', code: '?????' })
  assert.match((await guest.wait('error')).message, /introuvable/)
  guest.send({ type: 'seats', code: code.toLowerCase() })
  const lobby = await guest.wait('seats')
  assert.deepEqual(lobby, {
    type: 'seats',
    vehicle: 'belierA',
    operation: 'echo',
    mode: 'mission',
    custom: null,
    occupied: { A: ['driver'], B: [] },
  })
  const setup = { vehicle: 'belier', join: true, lobby, team: 'A' }
  assert.deepEqual(boarding(setup).free, ['gunner', 'commander'])
  assert.deepEqual(boarding({ ...setup, team: 'B' }).free, ['driver', 'gunner', 'commander'])
  assert.deepEqual(boarding({ ...setup, join: false }).free, ['driver', 'gunner', 'loader', 'commander'])
  guest.send({ type: 'join', code, role: 'driver', team: 'B' })
  assert.equal((await guest.wait('joined')).team, 'B')
  pilot.close()
  guest.close()
})
