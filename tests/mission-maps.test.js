import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { createServer } from '../server.js'
import { createSim, step } from '../src/sim.js'
import { createDuel, tickDuel } from '../src/duel.js'
import { boarding } from '../src/lobby.js'
import { readCheckpoint } from '../src/career.js'
import {
  getRoute,
  makeTargets,
  missionBrief,
  DEFAULT_CUSTOM,
  OPERATIONS,
  routeMetres,
  customMinutes,
  validateCustom,
} from '../src/missions.js'
import { MAPS, terrainFor } from '../src/terrain.js'

test('l’ancienne carrière reprend sur le Val d’Orne, une carte inconnue est refusée', () => {
  const s = createSim()
  assert.equal(s.mapId, 'orne')
  delete s.mapId
  assert.equal(readCheckpoint({ role: 'driver', s }).s.mapId, 'orne')
  for (const mapId of ['inconnue', '', 1, null, [], {}, '__proto__']) {
    assert.throws(() => createSim('training', 'clear', { mapId }), /Carte invalide/)
    assert.equal(validateCustom(DEFAULT_CUSTOM, mapId), null)
    assert.equal(readCheckpoint({ role: 'driver', s: { ...s, mapId } }), undefined)
  }
  assert.equal(
    boarding({ join: true, lobby: { occupied: { A: [] } }, team: 'A', mapId: 'delta' }).mapId,
    'orne',
  )
  assert.match(missionBrief('echo', 'cimes'), /neige/)
  assert.throws(() => createSim('mission', 'clear', { branch: 1 }), /Itinéraire/)
  assert.equal(readCheckpoint({ role: 'driver', s: { ...s, branchActive: 'oui' } }), undefined)
})

for (const { id: mapId } of MAPS) {
  test(mapId + ' • bifurcation aller-retour, consigne différée et relève du conducteur', () => {
    const terrain = terrainFor(mapId)
    const fork = terrain.branch
    const middle = (fork.start + fork.end) / 2
    const custom = { ...DEFAULT_CUSTOM, sites: [1, 0], count: 2, incident: false, returnHome: false }
    const s = createSim('mission', 'rain', { mapId, operation: 'custom', custom })
    const order = { actions: ['branch'] }
    step(s, { gunner: order }, 1 / 30)
    assert.ok(s.branch)
    assert.match(s.radio.at(-1).text, new RegExp(fork.name))
    let turns = 0
    while (s.phase === 'playing') {
      const mid = Math.abs(middle - s.z) < 1
      const reroute = mid && turns === 0
      if (mid && turns === s.stage) turns++
      step(s, reroute ? { gunner: order } : {}, 1 / 30)
      if (s.z >= fork.start || s.z <= fork.end) continue
      assert.equal(s.branchActive, s.stage === 0)
      const expected = s.stage === 0 ? fork.xAt(s.z) : terrain.roadX(s.z)
      assert.ok(Math.abs(s.x - expected) < 1)
    }
    assert.equal(turns, 2)
    assert.equal(s.phase, 'won')
    assert.ok(!s.branch && !s.branchActive)

    const x = fork.xAt(middle)
    const manual = Object.assign(createSim('mission', 'clear', { mapId }), {
      x,
      z: middle,
      y: terrain.height(x, middle),
    })
    step(manual, { driver: order, commander: {} }, 1 / 30)
    assert.equal(manual.branch, false)
    assert.equal(manual.branchActive, true)
    for (let n = 0; n < 180; n++) step(manual, {}, 1 / 30)
    assert.ok(manual.distance > 0)
    assert.ok(Math.abs(manual.x - fork.xAt(manual.z)) < 6.5)
  })

  test(mapId + ' • longueur de route et délai de l’exercice le plus long', () => {
    const custom = { ...DEFAULT_CUSTOM, sites: [2, 0, 3, 1], task: 'defense', count: 4, minutes: 8 }
    const s = createSim('mission', 'rain', { mapId, operation: 'custom', custom, branch: true })
    const main = routeMetres(s.route, mapId, false)
    const via = routeMetres(s.route, mapId, true)
    assert.ok(via > main)
    assert.equal(routeMetres(s.route, mapId), via)
    assert.equal(s.deadline, customMinutes(custom, mapId) * 60)
    assert.equal(s.deadline, mapId === 'orne' ? 480 : 600)
    for (let i = 0; s.phase === 'playing' && i < 20 * s.deadline + 1; i++) step(s, {}, 1 / 20)
    assert.equal(s.phase, 'won', s.objective)
    assert.equal(s.hits, 16)
    assert.ok(Math.abs(s.distance - via) < 100)
  })

  test(mapId + ' • postes, terrain d’essai, objectifs et reprise locale', () => {
    const terrain = terrainFor(mapId)
    assert.ok(missionBrief('iris', mapId).includes(terrain.route[0].label))
    const custom = { ...DEFAULT_CUSTOM, sites: [2, 0, 3, 1] }
    const route = getRoute('custom', custom, mapId)
    assert.deepEqual(
      route.slice(0, -1).map((stop) => stop.label),
      custom.sites.map((i) => terrain.route[i].label),
    )
    assert.equal(route.at(-1).x, terrain.trainingGoal.x)
    const targets = makeTargets('custom', route, mapId)
    const s = createSim('mission', 'rain', { mapId, operation: 'custom', custom })
    assert.deepEqual(s.route, route)
    assert.deepEqual(
      s.targets,
      targets.map((t) => ({ ...t, y: terrain.height(t.x, t.z), down: false })),
    )
    assert.equal(s.y, terrain.height(s.x, s.z))
    for (let i = 0; i < 300; i++) step(s, {}, 1 / 30)
    const saved = readCheckpoint(JSON.parse(JSON.stringify({ role: 'driver', s }))).s
    for (let i = 0; i < 100; i++) {
      step(saved, {}, 1 / 30)
      step(s, {}, 1 / 30)
    }
    assert.deepEqual(saved, s)
    for (const vehicle of ['belier', 'belierA']) {
      const exercise = createSim('training', 'clear', { mapId, vehicle })
      assert.notEqual(exercise.goal, terrain.trainingGoal)
      assert.deepEqual(exercise.goal, terrain.trainingGoal)
      step(exercise, { gunner: { actions: ['order'] } }, 1 / 30)
      for (let i = 0; i < 40 * 30 && exercise.hits < exercise.targets.length; i++) step(exercise, {}, 1 / 30)
      assert.equal(exercise.hits, terrain.trainingTargets.length)
      assert.equal(exercise.ammo, 18)
      assert.ok(terrain.trainingTargets.every((t) => !t.down))
    }
  })
}

test('des opérations simultanées conservent leurs propres routes, reliefs et disques mobiles', () => {
  assert.deepEqual(MAPS.map(({ id }) => id).sort(), ['cimes', 'delta', 'orne'])
  for (const { id: operation } of OPERATIONS) {
    const runs = MAPS.map(({ id }) => createSim('mission', 'rain', { mapId: id, operation }))
    for (let i = 0; runs.some((s) => s.phase === 'playing') && i < runs[0].deadline * 20 + 1; i++) {
      for (const s of runs) {
        if (s.phase !== 'playing') continue
        step(s, {}, 1 / 20)
        const terrain = terrainFor(s.mapId)
        if (i % 20 === 0) {
          assert.equal(s.y, terrain.height(s.x, s.z))
          assert.ok(!terrain.blocked(s.x, s.z))
          for (const t of s.targets) assert.equal(t.y, terrain.height(t.x, t.z))
        }
      }
    }
    for (const s of runs) {
      assert.equal(s.phase, 'won', [operation, s.mapId, s.goal.label, s.objective].join(' • '))
      assert.equal(s.hits, s.targets.length)
      assert.equal(s.shots, s.hits + (s.road?.fired ?? 0))
    }
  }
})

test('le duel partage une carte et conserve deux états indépendants', () => {
  const duel = createDuel(createSim('mission', 'clear', { mapId: 'cimes', operation: 'echo' }))
  const { A, B } = duel.states
  assert.equal(A.mapId, B.mapId)
  assert.notEqual(A.route, B.route)
  for (let i = 0; i < 45 * 30; i++) tickDuel(duel, { gunner: {} }, { driver: {} }, 1 / 30)
  assert.ok(A.distance > 0)
  assert.equal(A.y, terrainFor('cimes').height(A.x, A.z))
  assert.equal(B.distance, 0)
  assert.equal(B.mapId, 'cimes')
  tickDuel(duel, { gunner: { actions: ['branch'] } }, { driver: {} }, 1 / 30)
  assert.equal(A.branch, true)
  assert.equal(B.branch, false)
  assert.ok(!('branch' in B.duel.rival))
})

async function client(url) {
  const ws = new WebSocket(url)
  const inbox = []
  ws.on('message', (message) => inbox.push(JSON.parse(message)))
  await once(ws, 'open')
  return {
    send(data) {
      ws.send(JSON.stringify(data))
    },
    pending(type) {
      return inbox.filter((packet) => packet.type === type).length
    },
    async wait(type, accept = () => true) {
      const signal = AbortSignal.timeout(3000)
      while (true) {
        if (!inbox.length) await once(ws, 'message', { signal })
        const packet = inbox.shift()
        if (packet.type === type && accept(packet)) return packet
      }
    },
  }
}

test(
  'WebSocket • pas de différentiel vide en attente, l’interphone du duel reste actif',
  { timeout: 6000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const host = await client('ws://127.0.0.1:' + service.server.address().port + '/crew')
    host.send({ type: 'join', role: 'commander', mapId: 'delta', duel: true, delta: true })
    const initial = await host.wait('state')
    assert.equal(initial.state.duel.status, 'waiting')
    await sleep(350)
    assert.equal(host.pending('patch'), 0)
    host.send({ type: 'radio', text: 'Essai interphone' })
    const update = await host.wait('patch')
    assert.equal(update.state.radio.at(-1).text, 'Essai interphone')
    assert.equal(update.base, initial.state.time)
  },
)

test(
  'WebSocket • seuls les créateurs de la partie choisissent le terrain du groupe et du duel',
  { timeout: 9000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    for (const [mapId, duel] of [
      ['cimes', false],
      ['delta', false],
      ['delta', true],
    ]) {
      const [host, guest] = await Promise.all([client(url), client(url)])
      host.send({ type: 'join', role: 'driver', mapId: 'inconnue' })
      assert.match((await host.wait('error')).message, /Carte invalide/)
      host.send({
        type: 'join',
        role: 'driver',
        mapId,
        branch: true,
        duel,
        operation: 'custom',
        custom: DEFAULT_CUSTOM,
      })
      const joined = await host.wait('joined')
      assert.equal(joined.mapId, mapId)
      assert.ok(joined.branch)
      const { code } = joined
      guest.send({ type: 'seats', code })
      const lobby = await guest.wait('seats')
      const team = duel ? 'B' : 'A'
      assert.equal(lobby.mapId, mapId)
      assert.equal(boarding({ join: true, lobby, team }).branch, true)
      assert.equal(boarding({ join: true, lobby, team, mapId: 'orne' }).mapId, mapId)
      guest.send({ type: 'join', role: 'loader', mapId: 'orne', branch: false, code, team })
      assert.equal((await guest.wait('joined')).mapId, mapId)
      const { state } = await guest.wait('state')
      assert.equal(state.mapId, mapId)
      assert.ok(state.branch)
      assert.deepEqual(state.route, getRoute('custom', DEFAULT_CUSTOM, mapId))
      guest.send({ type: 'role', role: 'gunner', mapId: 'orne' })
      assert.equal((await guest.wait('joined')).mapId, mapId)
      assert.equal((await guest.wait('state', (m) => m.occupants.gunner)).state.mapId, mapId)
      if (!duel) {
        guest.send({ type: 'input', actions: ['branch'] })
        assert.ok(!(await host.wait('state', (m) => !m.state.branch)).state.branch)
        host.send({ type: 'role', role: 'commander' })
        await host.wait('joined')
        guest.send({ type: 'input', actions: ['branch', 'fire'] })
        const denied = await host.wait('state', (m) => m.state.shots === 1)
        assert.equal(denied.state.branch, false)
        host.send({ type: 'input', actions: ['branch'] })
        const accepted = await guest.wait('state', (m) => m.state.shots === 1 && m.state.branch)
        assert.equal(accepted.state.mapId, mapId)
      }
    }
  },
)

test(
  'WebSocket • le chef de char choisit une halte connue de son terrain d’essai',
  { timeout: 9000 },
  async (t) => {
    const service = await createServer()
    t.after(() => service.close())
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    const url = 'ws://127.0.0.1:' + service.server.address().port + '/crew'
    const [host, guest] = await Promise.all([client(url), client(url)])
    host.send({ type: 'join', role: 'commander', mode: 'training', mapId: 'cimes' })
    const { code } = await host.wait('joined')
    guest.send({ type: 'join', role: 'gunner', code })
    await guest.wait('joined')
    const terrain = terrainFor('cimes')
    guest.send({ type: 'input', actions: ['visit:6', 'fire'] })
    host.send({ type: 'input', actions: ['visit:8', 'visit:1,2', 'visit:07'] })
    const denied = await host.wait('state', (m) => m.state.shots > 0)
    assert.deepEqual(denied.state.goal, terrain.trainingGoal)
    host.send({ type: 'input', actions: ['visit:7'], x: 14, z: 42 })
    const accepted = await guest.wait('state', (m) => m.state.visit === '7')
    assert.deepEqual(accepted.state.goal, terrain.route[7])
    assert.deepEqual(accepted.state.route, [terrain.route[7]])
    host.send({ type: 'input', actions: ['visit:range'] })
    const back = await guest.wait('state', (m) => m.state.visit === 'range')
    assert.deepEqual(back.state.goal, terrain.trainingGoal)
  },
)
