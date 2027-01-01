import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { createSim, step } from '../src/sim.js'
import { Recorder } from '../src/recorder.js'
import { WatchLog, PlatoonLog, receiveFilm } from '../src/watch-log.js'
import { startTrial, trialBrake, trialResult } from '../src/hangar-trial.js'
import { directDriver } from '../src/base-guide.js'

function brake(session, weather, fault) {
  assert.ok(startTrial(session, weather, fault))
  const s = session.s
  for (let i = 0; i < 420; i++) {
    const input = { actions: i ? [] : ['engine'], drive: 1, steer: 0 }
    directDriver(session, input)
    trialBrake(s, input)
    step(s, { driver: input }, 1 / 60)
    trialResult(session)
    if (s.trial.done) break
  }
  assert.ok(s.trial.done && s.guide.reconfirm)
  assert.equal(s.speed, 0)
  return s.trial.distance
}

test('Banc du hangar • essais reproductibles, pluie, nuit et deux pannes de freinage', () => {
  const s = createSim('training')
  const session = { s, role: 'driver', view: { pitch: 0, yaw: 0 }, center() {}, resetKeys() {}, notify() {} }
  const night = brake(session, 'night', 'none')
  const rain = brake(session, 'rain', 'none')
  const weak = brake(session, 'rain', 'weak')
  const lag = brake(session, 'clear', 'lag')
  const repeat = brake(session, 'night', 'none')
  assert.ok(Math.abs(repeat - night) < 1e-6)
  assert.ok(weak > rain && rain > night && lag > night)
  assert.equal(session.stops.length, 5)
  assert.ok(session.stops.every((r) => Math.abs(r.speed - 2.346) < 0.001))
  assert.equal(startTrial({ ...session, code: 'NET' }, 'rain', 'weak'), false)
  assert.equal(startTrial({ ...session, role: 'gunner' }, 'night', 'weak'), false)
  assert.equal(startTrial(session, 'rain', 'bad'), false)
})

test('Un incident et son repère survivent à vingt minutes et à dix tours de bande', () => {
  const log = new WatchLog(),
    tape = new Recorder()
  const s = { time: 0, guide: { reconfirm: false }, systems: { engine: 1 } }
  for (let i = 0; i <= 12600; i++) {
    s.time = i / 10
    s.guide.reconfirm = i >= 81 && i <= 102
    if (i === 200) s.systems.engine = 0.73
    tape.add(s)
    log.observe(tape)
    if (i === 131) log.mark(tape)
  }
  assert.equal(log.all.length, 2)
  assert.equal(tape.length, 1201)
  assert.equal(log.manual[0].tape.end, 13.1)
  assert.equal(log.automatic[0].time, 8.1)
  const clip = log.automatic[0].tape
  assert.ok(clip.start <= 1.2 && clip.end >= 12)
  assert.equal(clip.pose(8.1).guide.reconfirm, true)
  assert.equal(clip.pose(12).guide.reconfirm, false)
  assert.equal(clip.pose(12).systems.engine, 1)
  for (let i = 0; i < 15; i++) {
    tape.add({ ...s, time: 1300 + i * 2, incident: i % 2 === 0 })
    log.observe(tape)
    log.mark(tape)
  }
  assert.equal(log.automatic.length, 6)
  assert.equal(log.manual.length, 4)
  assert.ok(log.manual.every((e) => e.tape.length <= 151))
})

test('Peloton • deux caméras interpolées, dix secondes bornées, aucun message ni texte libre', () => {
  const log = new PlatoonLog()
  const match = { A: { state: createSim('training') }, B: { state: createSim('training') } }
  for (let i = 0; i < 151; i++) {
    for (const [team, { state: s }] of Object.entries(match)) {
      s.time = i / 10
      s.z = 810 - i / 10 + (team === 'A' ? 0 : 5)
      s.walkers = { loader: { x: 1, z: 2, stride: i / 10, yaw: 0, talking: true } }
      s.radio = [{ text: 'PRIVATE' }]
      s.notes = [{ name: 'PRIVATE' }]
      s.sketch = [{ label: 'PRIVATE' }]
      s.lastInstruction = { text: 'PRIVATE' }
    }
    log.record(match)
  }
  const wire = JSON.stringify(log.share())
  assert.ok(!/PRIVATE|talking|ticket|voice|sketch|notes/i.test(wire))
  assert.ok(wire.length < 1024 * 256)
  assert.equal(log.share(), null)
  const { A, B } = receiveFilm(JSON.parse(wire))
  assert.equal(A.start, 5)
  assert.equal(A.end, 15)
  assert.equal(B.length, 101)
  for (const t of [5, 8.125, 14.95, 15]) {
    assert.equal(A.pose(t).platoon.other.z, B.pose(t).z)
    assert.equal(B.pose(t).platoon.other.z, A.pose(t).z)
  }
  assert.equal(receiveFilm({ frames: [] }), undefined)
})
test('Partage réel • les deux chars reçoivent la même séquence et le serveur ignore le contenu du demandeur', async (t) => {
  const service = await createServer()
  const sockets = []
  t.after(async () => {
    for (const socket of sockets) socket.terminate()
    await service.close()
  })
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const path = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  async function connect(data) {
    const ws = new WebSocket(path)
    sockets.push(ws)
    const result = { send: (packet) => ws.send(JSON.stringify(packet)) }
    ws.on('message', (raw) => {
      const packet = JSON.parse(raw)
      result[packet.type] = packet
    })
    await once(ws, 'open')
    result.send({ type: 'join', name: 'PRIVATE', role: 'commander', ...data })
    await until(() => result.joined)
    return result
  }
  async function until(fn) {
    const limit = performance.now() + 8000
    while (!fn()) {
      if (performance.now() > limit) assert.fail('Pas de réponse du serveur')
      await wait(15)
    }
  }
  const a = await connect({ mode: 'training', platoon: true })
  const b = await connect({ code: a.joined.code, team: 'B' })
  const c = await connect({ mode: 'training' })
  c.send({ type: 'shareFilm' })
  a.send({ type: 'radio', text: 'PRIVATE' })
  await until(() => a.state?.state.time > 0.6 && c.error)
  b.send({ type: 'shareFilm', frames: ['PRIVATE'] })
  await until(() => a.platoonFilm && b.platoonFilm)
  assert.deepEqual(a.platoonFilm, b.platoonFilm)
  assert.ok(!JSON.stringify(a.platoonFilm).includes('PRIVATE'))
  assert.ok(!c.platoonFilm)
  const { A, B } = receiveFilm(b.platoonFilm)
  assert.equal(A.end, B.end)
  const end = A.end
  await until(() => a.state.state.time > end + 0.2)
  assert.equal(A.end, end)
})
