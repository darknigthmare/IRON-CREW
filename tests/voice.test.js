import test from 'node:test'
import assert from 'node:assert/strict'
import { Interphone } from '../src/voice.js'
import { frameSize, sampleRate, voiceGain } from '../src/voice-format.js'
import { relayVoice } from '../src/voice-relay.js'

test('interphone • proximité, sélection des équipages, consentement et débit', () => {
  const room = () => ({ state: { x: 0, z: 0, walkers: {}, phase: 'playing' }, crew: new Map() })
  const A = room(),
    B = room()
  const seat = (room, role, voice = true) => {
    const heard = []
    const peer = { role, voice, heard, ws: { readyState: 1, bufferedAmount: 0, send: (p) => heard.push(p) } }
    room.crew.set(role, peer)
    return peer
  }
  const a = seat(A, 'driver'),
    b = seat(A, 'loader'),
    c = seat(B, 'commander'),
    d = seat(A, 'gunner', false)
  const match = { A, B }
  const frame = Buffer.alloc(frameSize, 17)
  relayVoice(match, A, a, frame, 0)
  assert.deepEqual(
    [a, b, c, d].map((p) => p.heard.length),
    [0, 1, 0, 0],
  )
  assert.deepEqual([...b.heard[0].subarray(0, 2)], [0, 255])
  assert.equal(b.heard[0].length, frameSize + 2)
  match.platoon = true
  A.state.walkers.driver = { x: 3, z: 0 }
  B.state.x = 100
  assert.equal(voiceGain(A.state, 'driver', B.state, 'commander'), 0)
  assert.equal(voiceGain(A.state, 'driver', A.state, 'loader'), 0.65)
  relayVoice(match, A, a, frame, 40)
  assert.equal(c.heard.length, 0)
  B.state.walkers.commander = { x: 17, z: 0 }
  assert.equal(voiceGain(A.state, 'driver', B.state, 'commander'), 0.5)
  for (let i = 0; i < 20; i++) relayVoice(match, A, a, frame, 80)
  assert.equal(c.heard.length, 3)
  assert.equal(c.heard[0][1], 128)
  a.voice = false
  relayVoice(match, A, a, frame, 500)
  a.voice = true
  relayVoice(match, A, a, frame.subarray(0, -1), 600)
  c.ws.bufferedAmount = 9000
  relayVoice(match, A, a, frame, 700)
  assert.equal(c.heard.length, 3)
})

test('interphone • permission tardive, relâchement, pause et écoute seule', async (t) => {
  // Doublures de navigateur, sans accès audio matériel.
  const globals = {
    document: Object.assign(new EventTarget(), { querySelector: () => null }),
    window: new EventTarget(),
  }
  const ready = []
  let stops = 0,
    opens = 0,
    presses = 0
  const stream = () => {
    const track = Object.assign(new EventTarget(), { stop: () => stops++ })
    return { getTracks: () => [track], getAudioTracks: () => [track] }
  }
  globals.navigator = {
    mediaDevices: {
      getUserMedia() {
        opens++
        return new Promise((resolve) => ready.push(() => resolve(stream())))
      },
    },
  }
  globals.AudioContext = class {
    audioWorklet = { addModule: async () => {} }
    resume() {
      return Promise.resolve()
    }
    close() {
      return Promise.resolve()
    }
    createMediaStreamSource() {
      return { connect() {}, disconnect() {} }
    }
  }
  globals.AudioWorkletNode = class {
    port = { close() {} }
    disconnect() {}
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => (original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]))
  }
  const events = new AbortController()
  let allowed = true
  const voice = new Interphone(
    { online: true, send: () => true, transmit: () => presses++ },
    { signal: events.signal, canTalk: () => allowed, notify: () => {} },
  )
  assert.equal(voice.enabled, false)
  await voice.press('P')
  await voice.enable()
  assert.equal(opens, 0)
  const delayed = voice.press('P')
  await Promise.resolve()
  voice.release()
  ready.shift()()
  await delayed
  assert.equal(stops, 1)
  assert.equal(presses, 0)
  const speak = voice.press(2)
  await Promise.resolve()
  ready.shift()()
  await speak
  const send = voice.capture.port.onmessage
  send({ data: new ArrayBuffer(frameSize) })
  assert.equal(presses, 1)
  allowed = false
  send({ data: new ArrayBuffer(frameSize) })
  assert.equal(presses, 1)
  assert.equal(stops, 2)
  events.abort()
  assert.equal(voice.enabled, false)
})

test('interphone • rééchantillonnage du processeur audio à 48 kHz et 44,1 kHz', async (t) => {
  let Capture
  globalThis.AudioWorkletProcessor = class {}
  globalThis.registerProcessor = (_name, c) => (Capture = c)
  t.after(() => {
    delete globalThis.AudioWorkletProcessor
    delete globalThis.registerProcessor
    delete globalThis.sampleRate
  })
  await import('../src/voice-capture.js')
  for (const hz of [48000, 44100]) {
    globalThis.sampleRate = hz
    const node = new Capture({ processorOptions: { size: frameSize, hz: sampleRate } })
    const frames = []
    node.port = { postMessage: (samples) => frames.push(new Int8Array(samples)) }
    for (let i = 0; i < hz; i += 128) node.process([[new Float32Array(Math.min(128, hz - i)).fill(0.5)]])
    assert.equal(frames.length, 25)
    assert.ok(frames.every((frame) => frame.length === 320 && frame.every((sample) => sample === 64)))
  }
})
