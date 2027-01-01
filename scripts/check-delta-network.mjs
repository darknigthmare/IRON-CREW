// Deux clients du jeu, moteur serveur en temps réel. Aucun accès aux salles
// en mémoire. Les seules commandes de marche sont les axes et le regard.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { decodeSnapshot } from '../src/net.js'
import { lockSite, beaconPorter } from '../src/relief.js'
import { receiveFilm } from '../src/watch-log.js'
import { markerPost, sightAngles } from '../src/pathfinder.js'
import { terrainFor } from '../src/terrain.js'

async function connect(url, team, role) {
  const ws = new WebSocket(url)
  const inbox = []
  let state,
    patches = 0
  ws.on('message', (data) => {
    const packet = JSON.parse(data)
    if (packet.type === 'patch' || packet.type === 'state') {
      if (packet.type === 'patch') {
        assert.equal(packet.base, state.time)
        patches++
      }
      state = decodeSnapshot(state, packet)
    } else inbox.push(packet)
  })
  await once(ws, 'open')

  const send = (type, options = {}) => ws.send(JSON.stringify({ type, ...options }))
  async function wait(label, check, ms = 15000) {
    const signal = AbortSignal.timeout(ms)
    while (true) {
      const error = inbox.find((p) => p.type === 'error')
      if (error) throw new Error(team + ' · ' + error.message)
      const result = check()
      if (result) return result
      try {
        await once(ws, 'message', { signal })
      } catch (e) {
        const { time, stage, walkers, hold, speed, objective } = state ?? {}
        throw new Error(
          team + ' · ' + label + ' · ' + JSON.stringify({ time, stage, walkers, hold, speed, objective }),
          { cause: e },
        )
      }
    }
  }
  function message(type) {
    return wait(
      type,
      () => {
        const index = inbox.findIndex((p) => p.type === type)
        return index >= 0 && inbox.splice(index, 1)[0]
      },
      5000,
    )
  }
  const until = (label, check, ms) => wait(label, () => state && check(state) && state, ms)
  const person = (s) => s.walkers[role]
  async function transfer(type) {
    send(type, { animated: true })
    await until(type + ' début', (s) => s.access?.crossings?.[role]?.exit === (type === 'exit'))
    await until(type + ' fin', (s) => !s.access.crossings[role] && !!person(s) === (type === 'exit'))
  }
  async function walk(point) {
    await until('marche vers ' + JSON.stringify(point), (s) => {
      const w = person(s)
      assert.ok(w && !w.working)
      const dx = point.x - w.x,
        dz = w.z - point.z
      if (Math.hypot(dx, dz) < 0.6) {
        send('input', { walk: { drive: 0 } })
        return true
      }
      send('input', { walk: { drive: 1, run: true, yaw: Math.atan2(dx, dz) } })
    })
  }
  async function work(point, check) {
    await walk(point)
    assert.equal(check(state), false)
    send('input', { actions: ['repair'] })
    const s = await until('intervention', (s) => check(s) && person(s).working)
    assert.equal(person(s).serviceKey, 'radio')
    await until('rangement', (s) => !person(s).working)
  }
  return {
    send,
    message,
    until,
    transfer,
    walk,
    work,
    async close() {
      ws.close(1000)
      await once(ws, 'close')
    },
    get state() {
      return state
    },
    get patches() {
      return patches
    },
  }
}

const service = await createServer()
try {
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
  const [a, b] = await Promise.all([connect(url, 'A', 'commander'), connect(url, 'B', 'driver')])
  const clients = [a, b]
  const both = (label, check) => Promise.all(clients.map((peer) => peer.until(label, check)))
  a.send('join', {
    name: 'Alice',
    role: 'commander',
    mode: 'training',
    mapId: 'delta',
    weather: 'rain',
    floodExercise: true,
    platoon: true,
    delta: true,
  })
  const { code, team } = await a.message('joined')
  assert.equal(team, 'A')
  b.send('seats', { code })
  const lobby = await b.message('seats')
  assert.equal(lobby.floodExercise, true)
  assert.deepEqual(lobby.occupied, { A: ['commander'], B: [] })
  b.send('join', { code, team: 'B', role: 'driver', name: 'Bruno', delta: true })
  assert.equal((await b.message('joined')).team, 'B')
  const [startA, startB] = await both('deux équipages', (s) => s.platoon.other.players === 1)
  assert.equal(startA.duty, 'transport')
  assert.equal(startB.duty, 'beacons')
  assert.equal(startA.platoon.other.x, startB.x)
  assert.equal(startB.platoon.other.x, startA.x)
  const report = (text) => console.log(a.state.time.toFixed(2) + ' s · ' + text)
  report('Écluse sous la pluie, deux équipages connectés')

  b.send('input', { drive: 1, actions: ['engine', 'branch', 'visit:1'] })
  const parked = await b.until('départ interdit', (s) => s.time > startB.time + 0.35)
  assert.equal(parked.speed, 0)
  assert.equal(parked.goal.task, 'crossing')
  assert.equal(parked.branch, false)
  await Promise.all(clients.map((peer) => peer.transfer('exit')))
  const site = lockSite()
  // B arrive avant A. Une tentative de pose sans sondage doit échouer.
  await b.walk(site.marks[0])
  b.send('input', { actions: ['repair'] })
  const waiting = await b.until('attente du sondage', (s) =>
    s.radio.some((line) => line.text.includes('Attendez le reste')),
  )
  assert.equal(waiting.stakes, 0)
  assert.equal(waiting.sampled, false)
  assert.ok(a.state.platoon.other.walkers.driver)
  report('Sorties terminées, pose prématurée refusée')

  await a.work(site.mud, (s) => s.sampled)
  await both('sondage', (s) => s.sampled)
  assert.equal(beaconPorter(a.state), null, 'Aurore ne pose pas les balises du peloton')
  assert.equal(a.state.stakes, 0)
  await Promise.all([
    a.work(site.cargo, (s) => s.transportReady),
    b.work(site.marks[0], (s) => s.stakes === 1),
  ])
  await both('relais et premier feu', (s) => s.transportReady && s.stakes === 1)
  assert.equal(a.state.stage, 0)
  report('Sondage, relais et premier feu synchronisés')
  await b.work(site.marks[1], (s) => s.stakes === 2)
  await both('second feu', (s) => s.stakes === 2)
  for (const peer of clients) {
    assert.equal(peer.state.stage, 0)
    assert.equal(peer.state.speed, 0)
    assert.ok(peer.state.water > 0)
  }
  report('Second feu confirmé, les chars attendent les équipiers à pied')

  await Promise.all(
    clients.map(async (peer) => {
      await peer.walk({ x: peer.state.x, z: peer.state.z - 4.9 })
      await peer.transfer('enter')
    }),
  )
  const [lead, rear] = await both('départ', (s) => s.stage === 1)
  assert.equal(lead.goal.label, 'Les Docks')
  assert.deepEqual(lead.goal, rear.goal)
  assert.equal(lead.water, rear.water)
  assert.ok(Math.abs(rear.releaseAt - lead.releaseAt - 7) < 1e-6)
  await a.until('départ du transport', (s) => s.speed > 0.1)
  assert.ok(a.state.time >= lead.releaseAt)
  b.send('input', { drive: 1, actions: ['engine'] })
  const locked = await b.until(
    'départ différé de B',
    (s) => s.platoon.other.speed > 0.1 && s.time >= lead.releaseAt + 1,
  )
  assert.equal(locked.speed, 0)
  assert.equal(locked.distance, 0)
  report('Transport en route, second char toujours immobilisé')

  a.send('shareFilm')
  const [filmA, filmB] = await Promise.all(clients.map((peer) => peer.message('platoonFilm')))
  assert.deepEqual(filmA, filmB)
  const { A, B } = receiveFilm(filmB)
  assert.equal(A.end, B.end)
  assert.ok(A.length >= 3)
  for (const tape of [A, B]) {
    const frame = tape.at(tape.length - 1)
    assert.equal(frame.stakes, 2)
    assert.ok(frame.floodExercise && frame.sampled && frame.transportReady)
  }
  const cue = { end: A.end, time: A.at(1).time, rate: 1, playing: false }
  a.send('screenCue', cue)
  assert.deepEqual(await b.message('screenCue'), { type: 'screenCue', ...cue })
  report('Extrait commun de ' + A.length + ' images, pause synchronisée')
  await b.until('fin du délai', (s) => s.time >= rear.releaseAt)
  b.send('input', { drive: 1, actions: ['engine'] })
  await b.until('départ du second char', (s) => s.speed > 0.1)
  await a.until('retour de position du second char', (s) => s.platoon.other.speed > 0.1)
  assert.ok(a.patches && b.patches)
  report('Départs vérifiés, ' + (a.patches + b.patches) + ' trames différentielles décodées')
  // Laisser les deux conducteurs automatiques rejoindre le point suivant.
  b.send('role', { role: 'commander' })
  assert.equal((await b.message('joined')).role, 'commander')
  const [endA, endB] = await Promise.all(
    clients.map((peer) => peer.until('arrivée aux Docks', (s) => s.phase !== 'playing', 150000)),
  )
  assert.equal(endA.phase, 'won')
  assert.equal(endB.phase, 'won')
  assert.equal(endA.outcome, endB.outcome)
  assert.equal(endA.time, endB.time)
  assert.ok(Math.hypot(endA.x - endA.goal.x, endA.z - endA.goal.z) < 26)
  report('Transport aux Docks, victoire simultanée')
  await Promise.all(clients.map((peer) => peer.close()))

  // Second essai avec les deux humains à bord du même char.
  const [chief, driver] = await Promise.all([connect(url, 'A', 'commander'), connect(url, 'A', 'driver')])
  chief.send('join', { role: 'commander', name: 'Alice', delta: true })
  driver.send('join', {
    role: 'driver',
    name: 'Bruno',
    code: (await chief.message('joined')).code,
    delta: true,
  })
  await driver.message('joined')
  driver.send('input', { actions: ['askScout'] })
  const request = await chief.until('appel U', (s) =>
    s.radio.some((line) => line.role === 'driver' && line.text.includes('Pisteur')),
  )
  assert.ok(!request.scoutLook)
  chief.send('input', { actions: ['observeMarker'], look: 0, binoculars: { pitch: 1.2, zoom: 7 } })
  await driver.until('réponse du pisteur', (s) =>
    s.radio.some((line) => line.role === 'commander' && line.text.includes('jumelles')),
  )
  const { goal, mapId } = chief.state
  const point = markerPost(terrainFor(mapId), goal)
  const { yaw, pitch } = sightAngles(chief.state, point)
  chief.send('input', { actions: ['observeMarker'], look: yaw, binoculars: { pitch, zoom: 7 } })
  const sight = await driver.until('point identifié', (s) =>
    s.radio.some(
      (line) => line.role === 'commander' && line.text.includes(goal.label) && line.text.includes('mètres'),
    ),
  )
  assert.ok(
    sight.notes.some((n) => n.name === 'Alice' && n.kind === 'sign' && n.x === point.x && n.z === point.z),
  )
  console.log(
    'Appel U, recherche aux jumelles et annonce de « ' + goal.label + ' » par le pisteur humain vérifiés.',
  )
} finally {
  await service.close()
}
