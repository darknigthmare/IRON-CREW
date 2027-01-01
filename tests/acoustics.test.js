import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AudioRig } from '../src/audio.js'
import { channels, groundSound, listeningFrame, servoMotion, trackMotion } from '../src/acoustics.js'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' ≠ ' + y)

test('son • le panier suit la tourelle, le conducteur et les chenilles restent dans la caisse', () => {
  const s = createSim()
  const front = listeningFrame(s, 'gunner').sources
  assert.ok(front.loader.pan < -0.8 && front.right.pan > 0)
  assert.ok(listeningFrame(s, 'loader').sources.gunner.pan > 0.8)
  const driver = listeningFrame(s, 'driver').sources
  s.yaw = 0.75
  s.turret = Math.PI
  const rear = listeningFrame(s, 'gunner').sources
  close(rear.loader.pan, front.loader.pan)
  assert.ok(rear.right.pan < 0)
  const other = listeningFrame(s, 'driver').sources
  close(other.engine.pan, driver.engine.pan)
  close(other.right.pan, driver.right.pan)
  assert.ok(other.loader.pan > 0 && driver.loader.pan < 0)
  for (const name of channels) assert.ok(Math.abs(other[name].pan) < 1)
  close(listeningFrame(s, 'gunner', null, Math.PI).sources.loader.pan, -front.loader.pan)
})

test('son • un demi-tour à pied inverse les sources et la distance atténue les bruits du char', () => {
  const s = createSim()
  for (const yaw of [0, 0.83, Math.PI]) {
    s.yaw = yaw
    const px = s.x - 2.67 * Math.sin(yaw)
    const pz = s.z + 2.67 * Math.cos(yaw)
    const near = { x: px + 4, z: pz }
    const at = (walker, look) => listeningFrame(s, 'outside', walker, look).sources.engine
    close(at(near, 0).pan, -0.86)
    close(at(near, Math.PI).pan, 0.86)
    close(at({ x: px + 20, z: pz }, 0).level, at(near, 0).level / 5)
  }
})

test('son • ouverture progressive de la trappe et pluie assourdie au siège avant', () => {
  const s = createSim('mission', 'rain')
  assert.equal(listeningFrame(s, 'commander').exposure, 0)
  s.hatch = 0.5
  const half = listeningFrame(s, 'commander').exposure
  s.hatch = 1
  close(half * 2, listeningFrame(s, 'commander').exposure)
  assert.ok(half > listeningFrame(s, 'loader').exposure)
  assert.ok(listeningFrame(s, 'loader').exposure > listeningFrame(s, 'driver').exposure)
  assert.equal(listeningFrame(s, 'outside', { x: 0, z: 820 }).exposure, 1)
})

test('son • pas sur dalle, gravier, neige et boue des deux côtés et sur les routes secondaires', () => {
  const s = createSim('mission', 'rain')
  assert.equal(groundSound(s, 0, 820).kind, 'slab')
  assert.equal(groundSound(s, 0, 820).wet, 0)
  assert.equal(groundSound(s, 0, 715).kind, 'gravel')
  assert.equal(groundSound(s, 25, 715).kind, 'mud')
  s.departureWeather = 'rain'
  s.weather = 'dusk'
  s.skyStart = 0
  s.time = 45
  close(groundSound(s, 0, 715).wet, 0.5)
  s.time = 90
  assert.equal(groundSound(s, 25, 715).kind, 'grass')
  const terrain = terrainFor('orne')
  for (const b of terrain.branches) {
    const z = (b.start + b.end) / 2
    assert.equal(groundSound(s, b.xAt(z), z).kind, 'gravel')
  }
  const alps = createSim('mission', 'rain', { mapId: 'cimes' })
  assert.equal(groundSound(alps, 0, 715).kind, 'snow')
  assert.equal(groundSound(alps, 0, 715).wet, 0)
})

test('son • le servomoteur ne s’emballe pas en franchissant le sud', () => {
  const here = { turret: Math.PI - 0.001, elevation: 0 }
  const there = { turret: -Math.PI + 0.001, elevation: 0 }
  close(servoMotion(here, there, 0.05), 0.002 / (0.05 * 0.29))
})

test('son • Aurore reste muet au garage, puis suit la position réelle du camion', () => {
  const s = createSim('mission', 'clear', { operation: 'escorte' })
  assert.equal(listeningFrame(s, 'driver').escort, null)
  for (let i = 0; i < 600 && !s.dispatched; i++) step(s, {}, 1 / 20)
  assert.ok(s.dispatched)
  const rear = listeningFrame(s, 'driver').escort
  assert.ok(rear.level > 0 && rear.level < 0.2)
  const truck = listeningFrame(s, 'outside', { x: s.x + 5, z: s.truckZ }).escort
  assert.ok(truck.pan < 0 && truck.level > rear.level)
})

test('son • pivot sans avancer et maintien du roulement entre deux états réseau', () => {
  const s = createSim('training')
  const prev = { ...s }
  s.engine = true
  for (let i = 0; i < 50; i++) step(s, { driver: { steer: 1 } }, 1 / 20)
  close(s.distance, 0)
  const l = trackMotion(prev, s, 0),
    r = trackMotion(prev, s, 1)
  assert.ok(l.knock && r.knock && l.effort > 0)
  close(l.effort, r.effort)
  const frozen = { ...s, efforts: [l.effort, r.effort] }
  assert.deepEqual(trackMotion(frozen, s, 0), { effort: l.effort, knock: false })
  for (let i = 0; i < 20; i++) step(s, { driver: { steer: 1, drive: 1 } }, 1 / 20)
  assert.ok(trackMotion(frozen, s, 0).effort > trackMotion(frozen, s, 1).effort)
})

test('son • l’annonce d’ouverture est conservée à la pause et réarmée entre missions', () => {
  const rig = new AudioRig({ volume: 0.5 })
  rig.radioId = 1
  rig.idle()
  assert.equal(rig.radioId, 1)
  rig.idle(true)
  assert.equal(rig.radioId, undefined)
})

test('son • les messages d’équipage ne passent que par une voix française locale', (t) => {
  const spoken = []
  let voices = [
    { lang: 'fr-FR', localService: false },
    { lang: 'en-US', localService: true },
  ]
  const original = globalThis.window,
    utterance = globalThis.SpeechSynthesisUtterance
  t.after(() => {
    globalThis.window = original
    globalThis.SpeechSynthesisUtterance = utterance
  })
  globalThis.window = {
    speechSynthesis: { getVoices: () => voices, speak: (v) => spoken.push(v), cancel: () => {} },
  }
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
    }
  }
  const rig = new AudioRig({ volume: 0.5, voice: true })
  rig.ctx = { currentTime: 0 }
  rig.interphone = { pan: { setTargetAtTime() {} } }
  rig.pulse = () => {}
  const say = () => rig.intercom({ role: 'driver', text: 'En route.' }, -0.37)
  say()
  assert.equal(spoken.length, 0)
  voices.push({ lang: 'fr-CA', localService: true })
  say()
  say()
  assert.equal(spoken.length, 2)
  assert.equal(spoken[1].voice, voices[2])
  spoken[0].onend()
  assert.equal(rig.talking, spoken[1])
  rig.idle()
  assert.equal(rig.talking, null)
})

test('son • le démarrage muet ne crée ni contexte ni événement sonore', () => {
  const rig = new AudioRig({ volume: 0.5, mute: true })
  rig.unlock()
  rig.update(createSim(), 'driver', 1 / 60, null)
  assert.equal(rig.ctx, undefined)
  assert.equal(rig.impulses.size, 0)
})

test('son • le balayage garde sa vitesse pendant le délai entre deux messages réseau', () => {
  const first = { time: 1, turret: 0, elevation: 0 }
  const next = { time: 1.05, turret: 0.01, elevation: 0 }
  const servo = servoMotion(first, next, 1 / 60)
  close(servo, 0.01 / (0.05 * 0.29))
  close(servoMotion({ ...next, servo }, next, 1 / 60), servo)
})
