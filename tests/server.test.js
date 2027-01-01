import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from '../server.js'
import { WebSocket } from 'ws'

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
