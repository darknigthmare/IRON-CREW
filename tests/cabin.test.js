import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { createSim, step } from '../src/sim.js'
import { cabinAction, cabinDriver, sights, maxStrokes, maxPoints } from '../src/cabin.js'
import { currentLine, readiness } from '../src/crew-briefing.js'
import { bridgeSite } from '../src/interventions.js'
import { terrainFor } from '../src/terrain.js'
import { say } from '../src/mission-flow.js'
import { decodeSnapshot, encodeSnapshot } from '../src/net.js'
import { relayVoice } from '../src/voice-relay.js'
import { frameSize } from '../src/voice-format.js'

const crew = { commander: 'Noé', driver: 'Ana', gunner: 'Maël' }
const issue = (s, role, action, options = {}) => cabinAction(s, role, { action, ...options }, crew)
const tick = (s, actions = [], drive = 0) =>
  step(
    s,
    {
      commander: { actions, observer: 'Noé' },
      driver: { actions: [], drive, observer: 'Ana' },
      gunner: { actions: [], observer: 'Maël' },
    },
    1 / 60,
  )

test('Appel humain · les lampes attendent la pression locale, le rappel vise un seul siège', () => {
  const s = createSim('training')
  tick(s, ['rollCall'])
  const seats = s.cabinCall.seats
  assert.ok(seats.commander.lit && seats.loader.lit)
  assert.ok(!seats.driver.lit && !seats.gunner.lit)
  for (let i = 0; i < 600; i++) tick(s)
  assert.equal(
    s.radio.some((m) => m.role === 'gunner' && /prêt/.test(m.text)),
    false,
  )
  tick(s, ['order'])
  assert.ok(s.departure.blocked)
  assert.match(s.departure.reasons, /Conduite.*réponse attendue/)
  assert.equal(issue(s, 'gunner', 'confirm', { target: 'driver' }), undefined)
  assert.equal(seats.driver.lit, false)
  assert.equal(seats.gunner.lit, true)
  assert.match(issue(s, 'driver', 'recall', { target: 'gunner' }), /chef/)
  assert.equal(issue(s, 'driver', 'confirm'), undefined)
  assert.equal(issue(s, 'commander', 'recall', { target: 'gunner' }), undefined)
  assert.equal(seats.gunner.lit, false)
  assert.equal(seats.driver.lit, true)
  tick(s)
  assert.match(s.departure.reasons, /Tireur/)
  assert.equal(issue(s, 'gunner', 'confirm'), undefined)
  tick(s)
  assert.ok(!s.departure.blocked && s.hold)
  tick(s, ['order'])
  assert.ok(!s.hold)
})

test('Retour de liaison · l’IA confirme sa présence, le joueur doit se signaler de nouveau', () => {
  const s = createSim('training', 'clear', { vehicle: 'belierA' })
  tick(s, ['rollCall'])
  assert.equal(Object.keys(s.cabinCall.seats).length, 3)
  assert.match(issue(s, 'commander', 'recall', { target: 'loader' }), /absent/)
  step(s, { commander: { actions: [] } }, 1 / 60)
  assert.equal(s.cabinCall.seats.driver.lit, true)
  tick(s)
  assert.equal(s.cabinCall.seats.driver.lit, false)
  s.walkers = { driver: { x: s.x + 5, z: s.z } }
  assert.match(issue(s, 'driver', 'confirm'), /indisponible/)
  assert.match(readiness(s)[0].text, /à pied/)
  delete s.walkers.driver
  s.incident = true
  assert.match(issue(s, 'driver', 'confirm'), /intervention/)
})

test('Relève · sur la route le refus conserve exactement la trajectoire, puis accord et prise des leviers', () => {
  const s = createSim('training')
  Object.assign(s, { hold: false, time: 2, speed: 5, engine: true })
  assert.match(issue(s, 'commander', 'offer'), /conducteur/)
  assert.equal(issue(s, 'driver', 'release'), undefined)
  const before = structuredClone(s)
  assert.equal(issue(s, 'commander', 'offer'), undefined)
  assert.match(issue(s, 'gunner', 'accept'), /conducteur/)
  assert.match(issue(s, 'driver', 'take'), /étape/)
  assert.equal(issue(s, 'driver', 'decline'), undefined)
  for (let i = 0; i < 35; i++) {
    tick(s, [], -1)
    tick(before)
    assert.equal(s.speed, before.speed)
    assert.equal(s.z, before.z)
  }
  assert.equal(issue(s, 'commander', 'offer'), undefined)
  assert.equal(issue(s, 'driver', 'accept'), undefined)
  assert.equal(cabinDriver(s, { drive: 1 }), undefined)
  assert.ok(cabinDriver(s, { drive: 1, actions: ['brake'] }).actions.includes('brake'))
  const speed = s.speed
  assert.equal(issue(s, 'driver', 'take'), undefined)
  assert.equal(s.speed, speed)
  tick(s, [], -1)
  assert.ok(s.speed < speed)
})

test('Relève interrompue · déconnexion, expiration et protection de la marche à pied', () => {
  const s = createSim('training')
  issue(s, 'driver', 'release')
  issue(s, 'commander', 'offer')
  issue(s, 'driver', 'accept')
  step(s, { commander: { actions: [] } }, 1 / 60)
  assert.equal(s.wheel.phase, 'ai')
  assert.match(issue(s, 'driver', 'take'), /étape/)
  issue(s, 'commander', 'offer')
  s.time += 47
  tick(s)
  assert.equal(s.wheel.reason, 'expired')
  s.hold = false
  s.walkers = { gunner: { x: s.x + 7, z: s.z } }
  for (let i = 0; i < 15; i++) tick(s, [], 1)
  assert.equal(s.speed, 0)
})

test('Croquis · limites de carte, validation et effacement réservé à son propre poste', () => {
  const s = createSim('training')
  const points = [
    [1, 820],
    [2, 810],
    [11, 806],
  ]
  const baseline = structuredClone(s)
  for (const path of [
    null,
    [],
    [[1, 2]],
    Array(maxPoints + 1).fill([1, 1]),
    [
      [0, 0],
      [1, 1e9],
    ],
    [
      [0, 0],
      [Infinity, 0],
    ],
    [
      [1, 2],
      [1, 2],
    ],
  ])
    assert.ok(issue(s, 'driver', 'draw', { points: path }))
  assert.equal(s.sketch, undefined)
  for (let i = 0; i < maxStrokes + 1; i++) {
    s.time = i
    assert.equal(
      issue(s, 'driver', 'draw', {
        points,
        label: '<svg>\n   Déviation très longue ' + i,
        role: 'commander',
        name: 'Fausse signature',
      }),
      undefined,
    )
  }
  assert.equal(s.sketch.length, maxStrokes)
  assert.equal(s.sketch[0].name, 'Ana')
  assert.equal(s.sketch[0].role, 'driver')
  assert.equal(s.sketch[0].time, 1)
  assert.ok(s.sketch[0].label.length <= 24 && !s.sketch[0].label.includes('<'))
  assert.match(issue(s, 'gunner', 'erase'), /Aucun/)
  assert.equal(issue(s, 'driver', 'erase'), undefined)
  const result = decodeSnapshot(baseline, JSON.parse(JSON.stringify(encodeSnapshot(baseline, s, crew))))
  assert.deepEqual(result.sketch, s.sketch)
})

test('Carnet du chef · deux fanions et une barrière portent heure, nom et cap, y compris après sauvegarde', () => {
  const s = createSim('mission', 'clear', { mapId: 'delta', operation: 'escorte', interventions: true })
  const terrain = terrainFor('delta')
  const bridge = bridgeSite(terrain)
  const z = bridge.z + 40,
    x = terrain.roadX(z)
  Object.assign(s, {
    x,
    z,
    y: terrain.height(x, z),
    yaw: 0,
    time: 100,
    stage: 1,
    goal: { label: 'Entrée', x, z: z - 20 },
  })
  assert.equal(issue(s, 'commander', 'look', { look: 0 }), undefined)
  assert.ok(s.notes.some((n) => n.kind === 'barrier' && n.label === 'Barrière du pont'))
  s.time += 50
  s.goal = { label: 'Sortie', x: x + 2, z: z - 15 }
  assert.equal(issue(s, 'commander', 'look', { look: 0 }), undefined)
  const saved = JSON.parse(JSON.stringify(s))
  const flags = saved.notes.filter((n) => n.kind === 'flag')
  assert.deepEqual(
    flags.map((n) => [n.name, n.time, n.bearing]),
    [
      ['Noé', 100, 0],
      ['Noé', 150, 8],
    ],
  )
  assert.equal(saved.notes.filter((n) => n.label === 'Barrière du pont').length, 1)
  s.notes = []
  s.crossing = 'bac'
  s.delay = 33
  sights(s, terrain, 'commander', 'Noé', 0, false)
  assert.ok(!s.notes.some((n) => n.label === 'Barrière du pont'))
  assert.match(issue(s, 'commander', 'look', { look: Math.PI }), /Aucun/)
})

test('Panne interphone · geste, arrêt forcé, voyant et reprise mesurée sans voix ni sous-titres', () => {
  const s = createSim('training')
  assert.match(issue(s, 'gunner', 'launch'), /chef/)
  assert.equal(issue(s, 'commander', 'launch'), undefined)
  assert.match(issue(s, 'commander', 'signal'), /vitesse/)
  Object.assign(s, { engine: true, speed: 5 })
  assert.equal(issue(s, 'commander', 'signal'), undefined)
  say(s, 'radio', 'Test muet')
  assert.equal(currentLine(s), undefined)
  assert.match(issue(s, 'commander', 'signal'), /arrêt complet/)
  for (let i = 0; i < 60; i++) tick(s, [], 1)
  assert.equal(s.speed, 0)
  assert.equal(s.silentDrill.stage, 'stopped')
  assert.ok(s.silentDrill.metres > 0)
  assert.equal(issue(s, 'commander', 'signal'), undefined)
  for (let i = 0; i < 20; i++) tick(s, [], 1)
  assert.equal(s.silentDrill.stage, 'complete')
  assert.equal(s.silentDrill.active, false)
  assert.ok(s.speed > 0.8)
  assert.equal(currentLine(s), undefined)
  say(s, 'radio', 'Liaison rétablie')
  assert.equal(currentLine(s).text, 'Liaison rétablie')
})

test('Panne interphone · aucun son privé émis ou reçu dans la cabine coupée', () => {
  const messages = []
  const sender = { voice: true, role: 'commander' }
  const listener = {
    voice: true,
    role: 'driver',
    ws: { readyState: 1, bufferedAmount: 0, send: (p) => messages.push(p) },
  }
  const match = {
    platoon: true,
    A: { state: { phase: 'playing', walkers: {} }, crew: new Map([['commander', sender]]) },
    B: { state: { phase: 'playing', walkers: {} }, crew: new Map([['driver', listener]]) },
  }
  const send = () => relayVoice(match, match.A, sender, Buffer.alloc(frameSize))
  match.B.state.silentDrill = { active: true }
  send()
  match.A.state.silentDrill = { active: true }
  match.B.state.silentDrill.active = false
  send()
  assert.equal(messages.length, 0)
  match.A.state.silentDrill.active = false
  send()
  assert.equal(messages.length, 1)
})

async function connect(url) {
  const ws = new WebSocket(url)
  const queue = []
  ws.on('message', (data) => queue.push(JSON.parse(data)))
  await once(ws, 'open')
  return {
    ws,
    send(msg) {
      ws.send(JSON.stringify(msg))
    },
    async wait(type, accept = () => true) {
      const signal = AbortSignal.timeout(6000)
      while (true) {
        const msg = queue.shift()
        if (!msg) await once(ws, 'message', { signal })
        else if (msg.type === type && accept(msg)) return msg
      }
    },
  }
}

test('Salon · le croquis et les témoins sont répliqués et le tracé survit à la reprise du poste', async (t) => {
  const service = await createServer()
  t.after(() => service.close())
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  const chef = await connect(url)
  chef.send({ type: 'join', role: 'commander', name: 'Noé', mode: 'training' })
  const { code } = await chef.wait('joined')
  const pilot = await connect(url)
  pilot.send({ type: 'join', code, role: 'driver', name: 'Ana', reconnect: true })
  const { ticket } = await pilot.wait('joined')
  chef.send({ type: 'input', actions: ['rollCall'] })
  await pilot.wait('state', (msg) => msg.state.cabinCall?.seats.driver.lit === false)
  pilot.send({ type: 'cabin', action: 'confirm' })
  await chef.wait('state', (msg) => msg.state.cabinCall?.seats.driver.lit)
  chef.send({
    type: 'cabin',
    action: 'draw',
    points: [
      [20, 740],
      [42, 716],
    ],
    label: 'Contourner',
  })
  const frame = await pilot.wait('state', (msg) => msg.state.sketch?.length === 1)
  assert.equal(frame.state.sketch[0].name, 'Noé')
  const close = once(pilot.ws, 'close')
  pilot.ws.close(4000)
  await close
  await chef.wait('state', (msg) => !msg.occupants.driver)
  const next = await connect(url)
  next.send({ type: 'resume', code, ticket })
  await next.wait('joined')
  const after = await next.wait('state')
  assert.deepEqual(after.state.sketch, frame.state.sketch)
})

test('Levier tenu pendant la proposition · le pilote automatique attend un retour au neutre', () => {
  const s = createSim('training')
  issue(s, 'driver', 'release')
  issue(s, 'commander', 'offer')
  issue(s, 'driver', 'accept')
  tick(s, [], 1)
  assert.equal(s.wheel.phase, 'accepted')
  tick(s, [], 0.02)
  assert.equal(s.wheel.phase, 'accepted')
  tick(s, [], 0.35)
  assert.equal(s.wheel.phase, 'manual')
})

test('Un départ suspendu ne reprend pas sur une simple accélération après le dernier voyant', () => {
  const s = createSim('training')
  s.engine = true
  tick(s, ['rollCall', 'order'])
  issue(s, 'driver', 'confirm')
  issue(s, 'gunner', 'confirm')
  for (let i = 0; i < 30; i++) tick(s, [], 1)
  assert.equal(s.speed, 0)
  assert.equal(s.departure.blocked, false)
  tick(s, ['order'], 1)
  assert.ok(s.speed > 0)
})

test('Pendant le guidage de sortie, les exercices de panne ne se superposent pas', () => {
  const s = createSim('training')
  s.guide = { traffic: true }
  assert.match(issue(s, 'commander', 'launch'), /guidage/)
  assert.match(issue(s, 'driver', 'release'), /guide/)
  delete s.guide
  assert.equal(issue(s, 'commander', 'launch'), undefined)
  s.incident = true
  assert.equal(issue(s, 'commander', 'cancel'), undefined)
  assert.equal(s.silentDrill.active, false)
})

test('Le chef propose un siège vide. Le joueur qui le rejoint observe la conduite avant de prendre le relais.', () => {
  const s = createSim('training')
  const cmd = { actions: [], observer: crew.commander }
  const offer = cabinAction(s, 'commander', { action: 'offer' }, { commander: crew.commander })
  assert.equal(offer, undefined)
  Object.assign(s, { time: 3, hold: false })
  for (let i = 0; i < 42; i++) step(s, { commander: cmd }, 1 / 60)
  assert.ok(s.speed > 0)
  const speed = s.speed
  tick(s, [], -1)
  assert.ok(s.speed > speed)
  assert.equal(s.wheel.phase, 'offered')
  assert.equal(issue(s, 'driver', 'accept'), undefined)
  step(s, { driver: { observer: 'Autre pilote', actions: [], drive: 0 } }, 1 / 60)
  assert.equal(s.wheel.phase, 'ai')
  assert.match(issue(s, 'driver', 'take'), /étape/)
})
