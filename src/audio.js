import { skyBlend } from './sky-cycle.js'
import { terrainFor } from './terrain.js'
// Bruitages de synthèse originaux. Les sources continues sont créées au
// premier geste et ne dépendent ni d’un téléchargement ni du framerate.
const limit = (n) => Math.max(0, Math.min(1, n))
const follow = (param, value, now, tau = 0.045) => param.setTargetAtTime(value, now, tau)

function gain(ctx, output, value = 0) {
  const node = ctx.createGain()
  node.gain.value = value
  node.connect(output)
  return node
}

function band(ctx, output, type, hz, q = 0.7) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  node.connect(output)
  return node
}

function pan(ctx, output, position) {
  const node = ctx.createStereoPanner()
  node.pan.value = position
  node.connect(output)
  return node
}

function noiseBuffer(ctx) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buf
}

function loop(ctx, buffer, output, hz, q = 0.7) {
  const level = gain(ctx, output)
  const filter = band(ctx, level, 'bandpass', hz, q)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.connect(filter)
  source.start(0, Math.random() * 3)
  return { level: level.gain, hz: filter.frequency }
}

function motor(ctx, output) {
  const level = gain(ctx, output)
  const osc = ctx.createOscillator()
  // Combustion irrégulière et résonance de la coque.
  osc.setPeriodicWave(
    ctx.createPeriodicWave(
      new Float32Array(11),
      new Float32Array([0, 0.28, 0.9, -0.41, 0.24, 0.12, -0.3, 0.11, -0.08, 0.03, -0.09]),
    ),
  )
  osc.frequency.value = 25
  osc.connect(level)
  osc.start()
  return { level: level.gain, hz: osc.frequency }
}

export class AudioRig {
  constructor(prefs) {
    this.configure(prefs)
  }

  configure(prefs) {
    this.voice = prefs.voice
    this.volume = prefs.mute ? 0 : limit(prefs.volume)
    if (this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime)
      if (!this.volume) this.master.gain.value = 0
      else follow(this.master.gain, this.volume, this.ctx.currentTime, 0.02)
    }
    this.stopVoice()
  }

  unlock() {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext())
      this.master = gain(c, c.destination, this.volume)
      const limiter = c.createDynamicsCompressor()
      limiter.threshold.value = -13
      limiter.ratio.value = 6
      limiter.attack.value = 0.002
      limiter.connect(this.master)
      this.bus = gain(c, limiter)
      this.noise = noiseBuffer(c)
      this.left = pan(c, this.bus, -0.44)
      this.right = pan(c, this.bus, 0.44)
      this.location = pan(c, this.bus, -0.16)
      this.vehicle = gain(c, this.location, 1)
      this.block = band(c, this.vehicle, 'lowpass', 480)
      this.engine = motor(c, this.block)
      this.exhaust = loop(c, this.noise, this.block, 122)
      this.tracks = loop(c, this.noise, this.vehicle, 390, 1.15)
      this.wind = loop(c, this.noise, this.right, 730, 0.5)
      this.rain = loop(c, this.noise, this.bus, 3400, 0.66)
      this.air = loop(c, this.noise, this.left, 255, 0.6)
      this.pump = loop(c, this.noise, this.vehicle, 1300, 7)
      this.trackTime = 0
      this.side = false
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
    if (this.voice) window.speechSynthesis?.getVoices()
  }

  // A positive end frequency requests a pitched mechanical transient.
  // Otherwise pass broadband noise through a resonant filter.
  pulse(output, hz, volume, duration, delay = 0, endHz = 0, q = 0.9) {
    if (!this.ctx || !this.volume) return
    const c = this.ctx,
      start = c.currentTime + delay
    const env = gain(c, output)
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(volume, start + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    let source
    if (endHz) {
      source = c.createOscillator()
      source.frequency.setValueAtTime(hz, start)
      source.frequency.exponentialRampToValueAtTime(endHz, start + duration)
      source.connect(env)
    } else {
      source = c.createBufferSource()
      source.buffer = this.noise
      source.connect(band(c, env, 'bandpass', hz, q))
    }
    source.start(start, endHz ? 0 : Math.random() * 2)
    source.stop(start + duration + 0.005)
  }

  click() {
    this.pulse(this.master, 1900, 0.13, 0.045)
    this.pulse(this.master, 380, 0.044, 0.07, 0.018, 184)
  }

  clunk(side, force = 1, delay = 0) {
    this.pulse(side, 740, 0.42 * force, 0.16, delay)
    this.pulse(side, 188, 0.12 * force, 0.15, delay, 82)
    this.pulse(side, 2570, 0.16 * force, 0.11, delay + 0.042, 0, 2.4)
  }

  blast(outside, hit) {
    this.pulse(this.bus, outside ? 2200 : 970, 1.7, 0.33)
    this.pulse(this.bus, 107, 0.93, 0.66, 0, 35)
    this.pulse(this.bus, 219, 2, 1.65, 0.025)
    this.pulse(this.right, 485, 0.68, 1.55, 0.16)
    this.clunk(this.left, 0.85, 0.32)
    if (hit) this.pulse(this.bus, 1020, 0.26, 0.55, 0.42, 0, 3.2)
  }

  stopVoice() {
    if (!this.talking) return
    this.talking = false
    window.speechSynthesis?.cancel()
  }

  intercom(message) {
    if (!message || !this.volume) return
    this.pulse(this.bus, 2100, 0.12, 0.17)
    this.pulse(this.bus, 1070, 0.033, 0.094, 0.013, 960)
    if (!this.voice || !window.speechSynthesis) return
    const speech = window.speechSynthesis
    const local = speech.getVoices().filter((v) => v.localService && /^fr\b/i.test(v.lang))
    if (!local.length) return
    const index = ['radio', 'commander', 'driver', 'loader', 'gunner'].indexOf(message.role)
    const voice = new SpeechSynthesisUtterance(message.text)
    voice.voice = local[Math.max(index, 0) % local.length]
    voice.lang = voice.voice.lang
    voice.volume = this.volume
    voice.pitch = 1.02 - index * 0.055
    voice.rate = 1.05
    this.stopVoice()
    this.talking = true
    voice.onend = voice.onerror = () => {
      if (!speech.speaking) this.talking = false
    }
    speech.speak(voice)
  }

  idle() {
    if (!this.ctx || !this.previous) return
    this.stopVoice()
    follow(this.bus.gain, 0, this.ctx.currentTime, 0.025)
    this.previous = null
  }

  update(s, role, dt, walker, yaw = 0) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const prev = this.previous
    const outside = role === 'outside'
    const open = outside ? 1 : role === 'commander' ? s.hatch * 0.88 : s.hatch * 0.21
    // Champ stéréo relatif à l'orientation de la caméra lors de l'inspection.
    const dx = outside && walker ? s.x - walker.x : 0
    const dz = outside && walker ? s.z - walker.z : 0
    const distance = Math.hypot(dx, dz)
    const side = distance ? (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / distance : -0.16
    follow(this.location.pan, side * 0.85, now)
    follow(this.vehicle.gain, 1 / Math.max(1, distance / 6), now)
    const speed = limit(Math.abs(s.speed) / 17)
    const offRoad = speed && !terrainFor(s.mapId).onRoad(s.x, s.z)
    const load = limit(
      speed * (0.28 + (offRoad ? 0.36 : 0) + Math.max(0, s.pitch * Math.sign(s.speed)) * 3.2),
    )
    const rpm = 25 + speed * 36 + load * 12 + Math.sin(s.time * 17) * 0.42 + Math.sin(s.time * 8) * 0.59
    const gust = 0.7 + 0.13 * Math.cos(s.time * 0.5) + 0.17 * Math.sin(s.time)
    const traverse = prev ? Math.abs(s.turret - prev.turret) + Math.abs(s.elevation - prev.elevation) : 0
    const servo = limit(traverse / Math.max(dt * 0.29, 0.001))
    if (!prev) follow(this.bus.gain, 1, now)
    follow(this.block.frequency, 395 + open * 400 + speed * 180, now)
    follow(this.engine.hz, rpm, now, 0.12)
    follow(this.engine.level, s.engine ? 0.095 + speed * 0.055 + load * 0.04 : 0, now, 0.21)
    follow(this.exhaust.hz, rpm * 4.7, now)
    follow(this.exhaust.level, s.engine ? 0.32 + speed * 0.14 + load * 0.18 : 0, now, 0.2)
    follow(this.tracks.level, speed * (0.22 + 0.1 * open), now)
    follow(this.tracks.hz, (offRoad ? 130 : 220) + (offRoad ? 400 : 590) * speed, now)
    const { rain } = skyBlend(s)
    const snow = s.mapId === 'cimes'
    follow(this.wind.level, (0.009 + 0.085 * open) * (gust + speed) * (snow ? 1 + rain * 0.65 : 1), now)
    follow(this.rain.level, snow ? 0 : rain * (0.025 + open * 0.052), now)
    follow(this.air.level, (0.045 + 0.13 * open) * gust, now)
    follow(this.pump.level, servo * 0.32, now, 0.07)
    follow(this.pump.hz, 480 + servo * 280, now)
    if (speed && now >= this.trackTime) {
      this.trackTime = now + 0.053 / Math.max(0.08, speed)
      this.side = !this.side
      const channel = outside ? this.vehicle : this.side ? this.left : this.right
      this.pulse(channel, 900 + Math.random() * 800, 0.055 + 0.09 * speed, 0.105)
    }
    const last = s.radio.at(-1)
    if (prev) {
      if (s.engine !== prev.engine) {
        this.clunk(this.bus, 0.54)
        this.pulse(this.bus, s.engine ? 40 : 89, 0.22, 0.62, 0, s.engine ? 113 : 34)
        this.pulse(this.left, 540, 0.41, 0.8)
      }
      if (s.shots !== prev.shots) this.blast(outside, s.shot?.hit)
      if (s.carried && s.carried !== prev.carried) this.clunk(this.left, 0.46)
      if (s.loading && !prev.loading) this.pulse(this.left, 560, 0.34, 1.8)
      if (s.round && !prev.round) this.clunk(this.left, 1.1)
      if (prev.hatchOpen !== s.hatchOpen) this.pulse(this.right, 920, 0.24, 1.3, 0, 0, 4)
      if (s.hatch !== prev.hatch && (s.hatch === 1 || s.hatch === 0)) this.clunk(this.right)
      if (s.incident !== prev.incident) this.clunk(this.bus, 1.5)
      if (s.repair && Math.ceil(s.repair * 5) > Math.ceil(prev.repair * 5)) this.clunk(this.left, 0.5)
    }
    if (last && last.id !== this.radioId) {
      this.radioId = last.id
      if (s.time - last.time < 1) this.intercom(last)
    }
    const { engine, turret, elevation, shots, carried, round, loading, hatch, hatchOpen, incident, repair } =
      s
    this.previous = {
      engine,
      turret,
      elevation,
      shots,
      carried,
      round,
      loading,
      hatch,
      hatchOpen,
      incident,
      repair,
    }
  }
}
