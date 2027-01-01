import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { cabinAction } from '../src/cabin.js'
import { markerPost, sightAngles, opticalContact, binocularFov } from '../src/pathfinder.js'
import { planRoute, canTransmit } from '../src/crew-coordination.js'
import { chassisOf, powertrain } from '../src/mobility.js'
import { WatchLog, screenCue } from '../src/watch-log.js'
import { Recorder } from '../src/recorder.js'
import { packLog, restoreLog } from '../src/field-log.js'
import { startPlatoon, tickPlatoon, moveWalkers } from '../src/crew-world.js'
import { beginRelief } from '../src/delta-platoon.js'
import { lockSite, surveyGround, vergePair, exchangeSurvey } from '../src/relief.js'
import { trialPlot } from '../src/hangar-trial.js'
import { say } from '../src/mission-flow.js'

const dt = 1 / 60
function platoon() {
  const room = () => ({
    crew: new Map([['commander', {}]]),
    state: { ...createSim('training', 'clear', { mapId: 'delta' }), walkers: {} },
  })
  const m = { A: room(), B: room(), platoon: true }
  startPlatoon(m)
  return m
}
test('Jumelles · grossissement angulaire et ligne de vue avec dévers, tourelle, pluie et nuit', () => {
  const t = terrainFor('orne')
  const s = createSim()
  for (const zoom of [4, 7]) {
    const ratio = Math.tan((73 * Math.PI) / 360) / Math.tan((binocularFov(zoom) * Math.PI) / 360)
    assert.ok(Math.abs(ratio - zoom) < 1e-10)
    Object.assign(s, { pitch: 0.19, roll: -0.1, turret: 1.75, hatch: 1, yaw: -0.47 })
    const glass = { ...sightAngles(s, markerPost(t, s.goal)), zoom }
    assert.equal(opticalContact(s, t, glass)?.label, s.goal.label)
    assert.equal(opticalContact(s, t, { ...glass, pitch: 1.22 }), undefined)
    assert.notEqual(opticalContact({ ...s, weather: 'rain' }, t, glass)?.label, s.goal.label)
    assert.notEqual(opticalContact({ ...s, night: true }, t, glass)?.label, s.goal.label)
    assert.equal(opticalContact(s, { ...t, blocked: () => true }, glass), undefined)
    assert.equal(opticalContact({ ...s, walkers: { commander: {} } }, t, glass), undefined)
  }
})
test('Conducteur · le pisteur humain garde la parole, le suppléant répond après son départ', () => {
  const s = createSim()
  const request = { driver: { actions: ['askScout'] } }
  step(s, { ...request, commander: {} }, dt)
  assert.equal(s.radio.at(-1).role, 'driver')
  assert.match(s.radio.at(-1).text, /Pisteur/)
  s.time = 4
  step(s, request, dt)
  assert.equal(s.radio.at(-1).role, 'commander')
  assert.match(s.radio.at(-1).text, /Belvédère/)
  assert.ok(s.scoutLook.until > s.time)
  const id = s.messageId
  step(s, request, dt)
  assert.equal(s.messageId, id)
})
test('La délégation conserve les observations. Le micro en panne reçoit sans émettre.', () => {
  const s = createSim('training')
  const crew = { driver: 'Lou', commander: 'Noé', gunner: 'Rose' }
  const send = (role, action, target) => cabinAction(s, role, { action, target, look: 0 }, crew)
  assert.match(send('driver', 'keeper', 'driver'), /chef/)
  assert.equal(send('commander', 'keeper', 'gunner'), undefined)
  assert.equal(send('gunner', 'look'), undefined)
  assert.equal(s.notes[0].keeper, 'gunner')
  send('commander', 'keeper', 'commander')
  assert.equal(s.notes.length, 1)
  send('commander', 'breakMic', 'driver')
  assert.equal(canTransmit(s, 'driver'), false)
  assert.equal(canTransmit(s, 'commander'), true)
  const id = s.messageId
  say(s, 'driver', 'test')
  assert.equal(s.messageId, id)
  say(s, 'commander', 'test de réception')
  assert.equal(s.messageId, id + 1)
  assert.ok(send('driver', 'fixMic'))
  send('driver', 'testMic')
  send('driver', 'relayHand')
  s.speed = 1
  assert.ok(send('driver', 'fixMic'))
  s.speed = 0
  send('driver', 'fixMic')
  assert.ok(canTransmit(s, 'driver'))
})
test('Bélier · route plate, marche arrière, point mort et régimes propres à la variante', () => {
  for (const vehicle of ['belier', 'belierA']) {
    const s = createSim('training', 'clear', { vehicle })
    const ch = chassisOf(s)
    assert.equal(powertrain(s).rpm, 0)
    s.engine = true
    for (let i = 0; i < 950; i++) step(s, { driver: { drive: 1 } }, dt)
    assert.ok(Math.abs(s.speed * 3.6 - ch.road) < 0.001)
    assert.equal(powertrain(s).gear, String(ch.gears))
    for (let i = 0; i < 500; i++) step(s, { driver: { drive: -1 } }, dt)
    assert.ok(Math.abs(s.speed * 3.6 + ch.reverse) < 0.001)
    assert.match(powertrain(s).gear, /^R/)
  }
})
test('Peloton · le chef A arbitre et reporte le trait du deuxième char sur les deux cartes', () => {
  const m = platoon()
  const msg = (team, action, site = 2, choice = 'B') =>
    planRoute(m, team, 'commander', { action, site, branch: team === 'B', choice })
  m.B.state.sketch = [
    {
      role: 'commander',
      points: [
        [0, 1],
        [9, 9],
      ],
    },
  ]
  assert.equal(msg('A', 'propose', 0), undefined)
  assert.equal(msg('B', 'propose'), undefined)
  assert.ok(msg('A', 'decide'))
  assert.equal(msg('A', 'vote'), undefined)
  assert.ok(msg('B', 'decide'))
  assert.equal(msg('A', 'decide'), undefined)
  for (const s of [m.A.state, m.B.state]) {
    assert.equal(s.visit, '2')
    assert.equal(s.branch, true)
    assert.deepEqual(s.sketch.at(-1).points, [
      [0, 1],
      [9, 9],
    ])
    assert.ok(s.hold)
  }
})
test('Pont · la même aire, sondée après une averse, déplace les deux repères de repli', () => {
  const m = platoon(),
    t = terrainFor('delta'),
    a = m.A.state,
    b = m.B.state
  const p = vergePair(t, false, 1)
  const walker = (a.walkers.driver = { ...p.mud })
  surveyGround(a, walker, 'driver')
  exchangeSurvey(a, b, say)
  const before = b.groundReports[p.key]
  planRoute(m, 'A', 'commander', { action: 'shower' })
  a.time = 31
  surveyGround(a, walker, 'driver')
  exchangeSurvey(a, b, say)
  const after = b.groundReports[p.key]
  assert.ok(before.grip > after.grip)
  assert.ok(Math.abs(before.firm.z - after.firm.z) > 5)
  assert.equal(t.blocked(after.firm.x, after.firm.z, 4), false)
})
test('Crue du Delta · contrôle des positions, verrou du départ et reprise IA du deuxième équipage', () => {
  const m = platoon()
  beginRelief(m)
  const a = m.A.state,
    b = m.B.state
  const points = lockSite()
  const work = (s, point) => {
    s.walkers.driver = { ...point, stride: 0, steps: 0, yaw: 0 }
    moveWalkers(s, { driver: { actions: ['repair'] } }, dt)
    delete s.walkers.driver
    tickPlatoon(m, {}, {}, dt)
  }
  work(b, points.marks[0])
  assert.equal(b.stakes, 0)
  work(a, points.mud)
  assert.ok(b.sampled)
  work(a, points.cargo)
  work(b, points.marks[0])
  assert.equal(a.stakes, 1)
  for (let i = 0; i < 120; i++) tickPlatoon(m, { driver: { drive: 1, actions: i ? [] : ['engine'] } }, {}, dt)
  assert.equal(a.distance, 0)
  m.B.crew.clear()
  for (let i = 0; i < 4200 && a.phase === 'playing'; i++) tickPlatoon(m, {}, {}, 1 / 30)
  assert.equal(a.stakes, 2)
  assert.equal(a.phase, 'won')
  assert.equal(b.phase, 'won')
})
test('Carnet · quatre repères avec leurs postes, une photo et un incident après sauvegarde', () => {
  const log = new WatchLog(),
    tape = new Recorder(),
    s = createSim()
  for (let i = 0; i < 200; i++) {
    s.time = i / 10
    s.incident = i === 40
    tape.add(s, 'driver')
    log.observe(tape)
    if (i % 40 === 39) log.mark(tape)
  }
  const value = structuredClone(
    packLog({ log, s, runId: 'a', photos: [{ src: 'data:image/jpeg;base64,QQ==', zoom: 7, time: 1 }] }),
  )
  const restored = { log: new WatchLog(), s, runId: 'b' }
  assert.equal(restoreLog(restored, value), false)
  restored.runId = 'a'
  assert.ok(restoreLog(restored, value))
  assert.equal(restored.photos.length, 1)
  assert.equal(restored.log.manual.length, 4)
  assert.equal(restored.log.automatic.length, 1)
  assert.equal(restored.log.manual[0].role, 'driver')
  assert.equal(restored.log.manual[0].tape.end, 19.9)
})
test('Débriefing · le chef seul dirige le film partagé et les trois derniers essais ont les mêmes axes', () => {
  const m = { A: {}, screen: { from: 1, end: 11, next: 0 } }
  const command = { time: 4, playing: false, rate: 1, end: 11 }
  assert.ok(!screenCue(m, m.A, 'driver', command, 100))
  assert.ok(!screenCue(m, m.A, 'commander', { ...command, time: 0 }, 100))
  assert.equal(screenCue(m, m.A, 'commander', command, 100).time, 4)
  assert.ok(!screenCue(m, m.A, 'commander', command, 105))
  const plots = trialPlot(
    Array.from({ length: 5 }, (_, i) => ({
      curve: [
        [0, 10, 0],
        [1, 0, 1 + i],
      ],
      weather: 'clear',
      fault: 'none',
    })),
  )
  assert.equal(plots.match(/<polyline/g).length, 6)
})

test('Le pisteur conseille le pilote avant un lacet visible. La crête et le chef humain coupent cette annonce.', async () => {
  const { visibleBend } = await import('../src/pathfinder.js')
  const { guideDriver } = await import('../src/crew-ai.js')
  const { radioCues } = await import('../src/scout-voice.js')
  const s = {
    ...createSim(),
    time: 10,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 10,
    radio: [],
    goal: { x: 12, z: -150 },
  }
  const road = (z) => Math.max(0, -z - 16.5)
  const t = {
    ...terrainFor('orne'),
    height: () => 0,
    blocked: () => false,
    roadScale: () => 1,
    roadX: road,
    branchAt: () => null,
    branches: [],
  }
  assert.equal(visibleBend(s, t, road), 'Virage à droite.')
  assert.equal(
    visibleBend(s, t, (z) => -road(z)),
    'Virage à gauche.',
  )
  assert.equal(visibleBend(s, { ...t, height: () => 40 }, road), undefined)
  guideDriver(s, { driver: {}, commander: {} }, say, t)
  assert.equal(s.radio.length, 0)
  guideDriver(s, { driver: {} }, say, t)
  assert.equal(s.radio.at(-1)?.text, 'Virage à droite.')
  assert.equal(radioCues(s.radio.at(-1))[0][0], 'Virage à droite.')
  const spoken = (text) => radioCues({ role: 'commander', text }).map(([line]) => line)
  assert.deepEqual(spoken('Belvédère dans l’axe, environ 360 mètres. Reste dans l’axe de la route.'), [
    'Repère dans l’axe.',
    'Reste dans l’axe de la route.',
  ])
  assert.deepEqual(spoken('À la fourche, à gauche • La Mine.'), ['À la fourche, à gauche.'])
  assert.deepEqual(spoken('Des nouvelles du convoi ?'), [])
})
