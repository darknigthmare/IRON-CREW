import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { encodeSnapshot, decodeSnapshot, FULL_INTERVAL } from '../src/net.js'

test('instantanés différentiels et complets équivalents pendant toute la mission Écho', (t) => {
  const s = createSim('mission', 'rain', { operation: 'echo' })
  const occupants = { commander: 'Chef', loader: 'Chargeur', driver: 'Pilote', gunner: 'Tireur' }
  let previous,
    client,
    frames = 0,
    bytes = 0,
    allBytes = 0,
    moving = false
  for (let tick = 0; s.phase === 'playing' && tick < 60 * s.deadline; tick++) {
    step(s, {}, 1 / 60)
    if (tick % 3 && s.phase === 'playing') continue
    const full = JSON.stringify({ type: 'state', state: s, occupants })
    const current = JSON.parse(full).state
    const packet = encodeSnapshot(frames % FULL_INTERVAL ? previous : null, current, occupants)
    const wire = JSON.stringify(packet)
    if (packet.targets?.some(([, d]) => 'x' in d)) moving = true
    client = decodeSnapshot(client, JSON.parse(wire))
    assert.deepEqual(client, current)
    previous = current
    allBytes += Buffer.byteLength(full)
    bytes += Buffer.byteLength(wire)
    frames++
  }
  assert.equal(client.phase, 'won')
  assert.ok(moving)
  assert.ok(bytes / allBytes < 0.4)
  t.diagnostic(frames + ' envois • ' + bytes + ' octets contre ' + allBytes + ' en état complet')
})

test('après perte de référence, ignorer le différentiel et reprendre au prochain état complet', () => {
  const state = createSim()
  const previous = structuredClone(state)
  step(state, {}, 1 / 60)
  const patch = encodeSnapshot(previous, state, {})
  const stale = { ...previous, time: -1 }
  assert.equal(decodeSnapshot(stale, patch), stale)
  assert.deepEqual(decodeSnapshot(stale, encodeSnapshot(null, state, {})), state)
  assert.equal(previous.time, 0)
})
