import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim, hint } from '../src/sim.js'
import { DEFAULT_CUSTOM } from '../src/missions.js'
import { createDuel, tickDuel } from '../src/duel.js'

const dt = 1 / 60
const idle = { driver: {} }
function race() {
  const custom = {
    ...DEFAULT_CUSTOM,
    sites: [0],
    task: 'moving',
    count: 2,
    incident: false,
    returnHome: false,
  }
  return createDuel(createSim('mission', 'clear', { operation: 'custom', custom }))
}

function advance(match, seconds, a, b) {
  for (let i = 0; i < seconds / dt && !match.winner; i++) tickDuel(match, a, b, dt)
}

test('Duel • départ commun, deux postes identiques, commandement et tir indépendants', () => {
  const match = race()
  const { A, B } = match.states
  assert.notEqual(A.targets, B.targets)
  assert.match(hint(A, 'driver'), /attente/)
  assert.match(hint(B, 'driver'), /attente/)
  const drive = { driver: { actions: ['engine'], drive: 1 } }
  const fire = { gunner: { actions: ['fire'] } }
  advance(match, 6, drive, {})
  assert.equal(A.time, 0)
  assert.equal(A.duel.status, 'waiting')
  advance(match, 3, drive, fire)
  assert.equal(A.duel.remaining, 2)
  assert.equal(A.engine, false)
  assert.equal(B.shots, 0)
  advance(match, 1, drive, {})
  assert.equal(match.status, 'waiting')
  advance(match, 5, drive, fire)
  assert.equal(match.status, 'racing')
  assert.equal(A.time, 0)
  assert.equal(B.shots, 0)
  tickDuel(match, drive, fire, dt)
  assert.ok(A.engine && !B.engine)
  assert.equal(A.shots, 0)
  assert.equal(B.shots, 1)
  assert.equal(A.time, B.time)
  assert.equal(A.duel.rival.players, 1)
  assert.ok(!('radio' in A.duel.rival))
})

function reload(s) {
  const actions = s.carried ? (!s.round && !s.loading ? ['load'] : []) : ['he']
  return { loader: { actions } }
}
for (const winner of ['A', 'B', 'draw']) {
  test('Duel • arbitrage sans avantage d’ordre • ' + winner, () => {
    const match = race()
    const { A, B } = match.states
    for (let tick = 0; tick < 80 / dt && !match.winner; tick++) {
      const a = winner === 'B' ? idle : reload(A)
      const b = winner === 'A' ? idle : reload(B)
      tickDuel(match, a, b, dt)
    }
    assert.equal(match.status, 'finished')
    assert.equal(match.winner, winner)
    assert.equal(A.duel.winner, B.duel.winner)
    assert.equal(A.phase, winner === 'A' ? 'won' : 'lost')
    assert.equal(B.phase, winner === 'B' ? 'won' : 'lost')
    assert.equal(A.duel.rival.hits, B.hits)
    assert.equal(B.duel.rival.hits, A.hits)
    assert.ok(A.time === B.time && A.time > 25)
  })
}

test('Duel • relève IA, reconnexion, pause si vide et forfait', () => {
  const match = race()
  const { A, B } = match.states
  advance(match, 6, idle, idle)
  advance(match, 4, {}, idle)
  assert.ok(A.distance > 0 && B.distance === 0)
  const time = A.time
  advance(match, 32, {}, {})
  assert.equal(A.time, time)
  advance(match, 1, idle, idle)
  assert.equal(match.absent.A, 0)
  advance(match, 31, idle, {})
  assert.equal(match.winner, 'A')
  assert.match(A.outcome, /forfait/)
})

test('Duel • un échec sectoriel garde le résultat en attente de l’arrivée adverse', () => {
  const custom = {
    ...DEFAULT_CUSTOM,
    sites: [0],
    task: 'defense',
    count: 2,
    incident: false,
    returnHome: false,
  }
  const match = createDuel(createSim('mission', 'clear', { operation: 'custom', custom }))
  const { A, B } = match.states
  advance(match, 120, { gunner: {} }, idle)
  assert.ok(A.duel.eliminated && B.duel.rival.eliminated)
  assert.equal(A.phase, 'playing')
  assert.equal(match.winner, null)
  const frozen = A.time
  for (let i = 0; i < 80 / dt && !match.winner; i++) tickDuel(match, idle, reload(B), dt)
  assert.equal(A.time, frozen)
  assert.equal(match.winner, 'B')
  assert.equal(A.phase, 'lost')
  assert.equal(B.phase, 'won')
})
