import { radioCues, localReport } from './scout-voice.js'
import { roadLimit, powertrain } from './mobility.js'
import { currentLine } from './crew-briefing.js'
import { warningPulse } from './base-warning.js'
import { halfGauge } from './suspension.js'
import { skyBlend, thunder } from './sky-cycle.js'
import { channels, groundSound, listeningFrame, servoMotion, trackMotion } from './acoustics.js'
// Bruitages de synthèse originaux. Les sources continues sont créées au
// premier geste et ne dépendent ni d’un téléchargement ni du framerate.
const limit = (n) => Math.max(0, Math.min(1, n))
// Les paramètres stables (véhicule arrêté, écoutille fermée...) n’ont pas
// besoin d’un nouvel événement d’automation à chaque pas de 60 Hz.
const targets = new WeakMap()
function follow(param, value, now, tau = 0.045) {
  if (targets.get(param) === value) return
  targets.set(param, value)
  param.setTargetAtTime(value, now, tau)
}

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
    this.impulses = new Set()
    this.configure(prefs)
  }

  configure(prefs) {
    const volume = prefs.mute ? 0 : limit(Number.isFinite(prefs.volume) ? prefs.volume : 0.55)
    if (!prefs.voice || volume !== this.volume) this.stopVoice()
    this.voice = prefs.voice
    this.priority = prefs.radioPriority !== false
    this.mono = !!prefs.mono
    this.volume = volume
    if (volume && this.gesture && !this.ctx) this.unlock()
    if (this.ctx) {
      this.master.channelCount = this.mono ? 1 : 2
      if (!volume) {
        this.idle()
        this.master.gain.cancelScheduledValues(this.ctx.currentTime)
        this.master.gain.setValueAtTime(0, this.ctx.currentTime)
        targets.delete(this.master.gain)
      } else follow(this.master.gain, volume, this.ctx.currentTime, 0.02)
    }
  }

  unlock() {
    this.gesture = true
    // Ne jamais lancer les boucles ni créer de tampon pour une partie muette.
    if (!this.volume || !window.AudioContext) return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext())
      this.master = gain(c, c.destination, this.volume)
      this.master.channelCountMode = 'explicit'
      this.master.channelCount = this.mono ? 1 : 2
      const limiter = c.createDynamicsCompressor()
      limiter.threshold.value = -13
      limiter.ratio.value = 6
      limiter.attack.value = 0.002
      limiter.connect(this.master)
      this.bus = gain(c, limiter)
      this.noise = noiseBuffer(c)
      // Le déclic de l’interphone reste intelligible quand la mécanique
      // et l’environnement passent au second plan. Les menus sont indépendants.
      this.interphone = pan(c, this.bus, 0)
      this.scenery = gain(c, this.bus, 1)
      this.ports = {}
      for (const name of channels) {
        const stereo = pan(c, this.scenery, 0)
        this.ports[name] = { input: gain(c, stereo, 1), pan: stereo.pan }
      }
      const { engine, left, right, ring } = this.ports
      this.block = band(c, engine.input, 'lowpass', 480)
      this.engine = motor(c, this.block)
      this.exhaust = loop(c, this.noise, this.block, 122)
      this.tracks = [left, right].map((port) => loop(c, this.noise, port.input, 390, 1.15))
      this.pump = loop(c, this.noise, ring.input, 1300, 7)
      this.shell = band(c, this.scenery, 'lowpass', 710)
      this.wind = loop(c, this.noise, pan(c, this.shell, 0.34), 730, 0.5)
      this.rain = loop(c, this.noise, this.shell, 3400, 0.66)
      this.air = loop(c, this.noise, pan(c, this.shell, -0.34), 255, 0.6)
      this.boots = new Map()
      this.duckUntil = 0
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
    if (output !== this.master) this.impulses.add(source)
    source.onended = () => {
      this.impulses.delete(source)
      source.disconnect()
      env.disconnect()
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
    const { breech, ring, loader } = this.ports
    this.pulse(breech.input, outside ? 2200 : 970, 1.7, 0.33)
    this.pulse(breech.input, 107, 0.93, 0.66, 0, 35)
    this.pulse(ring.input, 219, 2, 1.65, 0.025)
    this.pulse(ring.input, 485, 0.68, 1.55, 0.16)
    this.clunk(loader.input, 0.85, 0.32)
    if (hit) this.pulse(breech.input, 1020, 0.26, 0.55, 0.42, 0, 3.2)
  }

  stopVoice() {
    if (!this.talking) return
    if (this.talking.stop) this.talking.stop()
    else window.speechSynthesis?.cancel()
    this.talking = null
  }

  intercom(message, position = 0) {
    if (!message || !this.volume) return
    const now = this.ctx.currentTime
    this.duckUntil = now + 1.15
    follow(this.interphone.pan, position * 0.62, now, 0.008)
    this.pulse(this.interphone, 2100, 0.12, 0.17)
    this.pulse(this.interphone, 1070, 0.033, 0.094, 0.013, 960)
    if (!this.voice) return
    const cues = radioCues(message)
    if (cues.length) {
      this.stopVoice()
      localReport(this, cues, message)
    } else this.readLocal(message)
  }

  readLocal(message) {
    if (!window.speechSynthesis) return
    const speech = window.speechSynthesis
    // Seules des voix locales lisent les messages du salon.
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
    this.talking = voice
    voice.onstart = () => {
      if (this.talking === voice) this.spokenId = message.id
    }
    voice.onend = voice.onerror = () => {
      // Certains navigateurs terminent l’ancienne lecture après le nouvel appel.
      if (this.talking === voice) this.talking = null
    }
    speech.speak(voice)
  }

  idle(leaving = false) {
    if (leaving) this.radioId = undefined
    this.spokenId = undefined
    this.stopVoice()
    this.duckUntil = 0
    if (!this.ctx) return
    // Les actions différées d’une partie ne doivent pas retentir après
    // une reprise rapide ou le démarrage de la partie suivante.
    for (const source of this.impulses) source.stop()
    this.impulses.clear()
    if (!this.previous) return
    follow(this.bus.gain, 0, this.ctx.currentTime, 0.025)
    this.previous = null
  }

  // L’impact est annoncé par le même appui que la trace. Les directions
  // fixes partagées évitent qu’un deuxième équipier déplace le son du premier.
  footfall(ground, position, level) {
    if (!this.ctx || !this.volume || !level) return
    const direction = Math.round(Math.max(-1, Math.min(1, position)) * 8) / 8
    if (!this.boots.has(direction)) this.boots.set(direction, pan(this.ctx, this.scenery, direction))
    const port = this.boots.get(direction)
    this.pulse(port, ground.roll, 0.48 * ground.impact * level, 0.14)
    if (ground.kind === 'metal') {
      this.pulse(port, ground.crunch, 0.21 * level, 0.14, 0, 0, 3.2)
      this.pulse(port, 332, 0.042 * level, 0.24, 0, 297)
    } else {
      this.pulse(port, ground.crunch, 0.105 * level, 0.18)
      if (ground.wet) this.pulse(port, 1280, 0.16 * ground.wet * level, 0.23, 0.025)
    }
  }

  update(s, role, dt, walker, yaw = 0) {
    if (!this.ctx || !this.volume) return
    this.listenerRole = role
    const now = this.ctx.currentTime
    const prev = this.previous
    const outside = role === 'outside'
    const { exposure: open, sources, escort } = listeningFrame(s, role, walker, yaw)
    for (const name of channels) {
      const port = this.ports[name]
      follow(port.pan, sources[name].pan, now)
      follow(port.input.gain, sources[name].level, now)
    }
    if (escort && !this.truck) {
      const stereo = pan(this.ctx, this.shell, escort.pan)
      this.truck = { ...motor(this.ctx, stereo), pan: stereo.pan }
    }
    if (this.truck) {
      if (escort) {
        follow(this.truck.hz, 36 + s.truckSpeed * 2.35, now, 0.14)
        follow(this.truck.pan, escort.pan, now)
      }
      follow(this.truck.level, escort ? (0.11 + 0.13 * open) * escort.level : 0, now, 0.1)
    }
    if (s.silentDrill?.active && this.talking) this.stopVoice()
    const last = currentLine(s)
    if (last && last.id !== this.radioId) {
      this.radioId = last.id
      if (s.time - last.time < 1) this.intercom(last, sources[last.role]?.pan ?? 0)
    }
    // Délai de garde si le navigateur n’émet jamais la fin de la lecture.
    const duck = this.priority && (now < this.duckUntil || (this.talking && now < this.duckUntil + 10))
    follow(this.scenery.gain, duck ? 0.39 : 1, now, duck ? 0.028 : 0.32)
    if (!prev) follow(this.bus.gain, 1, now)

    const speed = limit(Math.abs(s.speed) / roadLimit(s))
    const { rain } = skyBlend(s)
    const snow = s.mapId === 'cimes'
    for (const { metres } of prev ? thunder(s, prev.time) : []) {
      // De loin, il ne reste que le roulement grave.
      const near = 1 - (metres - 900) / 6500
      for (let i = 0; i < 4; i++)
        this.pulse(this.shell, 62 + 34 * i * near, near * (0.5 - i * 0.07), 1.9 + i * 0.5, i * 0.42, 0, 0.6)
      if (metres < 2200) this.pulse(this.shell, 640, 0.3 * near, 0.5)
    }
    const gust = 0.7 + 0.13 * Math.cos(s.time * 0.5) + 0.17 * Math.sin(s.time)
    follow(this.shell.frequency, 710 + open * 8700, now, 0.09)
    follow(this.wind.level, (0.009 + 0.085 * open) * (gust + speed) * (snow ? 1 + rain * 0.65 : 1), now)
    follow(this.rain.level, snow ? 0 : rain * (0.05 + open * 0.027), now)
    follow(this.air.level, (0.045 + 0.13 * open) * gust, now)

    const { engine, left, right, ring, loader, breech, commander, driver } = this.ports
    const alarm = warningPulse(s)
    if (alarm >= 0 && (prev?.alarm !== alarm || prev?.fault !== s.fault)) {
      if (s.fault === 'engine') {
        this.pulse(engine.input, 138, 0.34, 0.27, 0, 45)
        this.pulse(engine.input, 492, 0.54, 0.24)
      } else if (s.fault === 'tracks') {
        this.clunk(alarm % 3 === 0 ? left.input : right.input, 1.35)
      } else {
        this.pulse(driver.input, 2760, 0.29, 0.16)
        this.pulse(driver.input, 1490, 0.062, 0.1, 0.03, 1890)
      }
    }
    const servo = servoMotion(prev, s, dt)
    follow(this.pump.level, servo * 0.32, now, 0.07)
    follow(this.pump.hz, 480 + servo * 280, now)
    const sin = Math.sin(s.yaw),
      cos = Math.cos(s.yaw)
    const efforts = []
    let rough = 0
    for (let i = 0; i < 2; i++) {
      const side = i ? halfGauge : -halfGauge
      const track = this.tracks[i]
      const { effort, knock } = trackMotion(prev, s, i)
      efforts[i] = effort
      if (!effort) {
        follow(track.level, 0, now)
        continue
      }
      const dirt = groundSound(s, s.x + side * cos, s.z + side * sin, rain)
      if (!dirt.road) rough += 0.5
      follow(track.level, effort * (0.145 + 0.064 * open) * (0.83 + 0.17 * dirt.impact), now)
      follow(track.hz, dirt.roll * (1 + 2.55 * effort), now)
      if (knock) {
        const port = i ? right.input : left.input
        this.pulse(
          port,
          dirt.crunch * (0.72 + Math.random() * 0.32),
          (0.055 + 0.09 * effort) * dirt.impact,
          0.105,
        )
        if (dirt.wet) this.pulse(port, 1400, effort * dirt.wet * 0.084, 0.21, 0.03)
      }
    }
    const load = limit(speed * (0.28 + rough * 0.36 + Math.max(0, s.pitch * Math.sign(s.speed)) * 3.2))
    const rpm =
      Math.max(800, powertrain(s).rpm) / 30 +
      load * 3 +
      Math.sin(s.time * 17) * 0.42 +
      Math.sin(s.time * 8) * 0.59
    follow(this.block.frequency, 395 + open * 400 + speed * 180, now)
    follow(this.engine.hz, rpm, now, 0.12)
    follow(this.engine.level, s.engine ? 0.095 + speed * 0.055 + load * 0.04 : 0, now, 0.21)
    follow(this.exhaust.hz, rpm * 4.7, now)
    follow(this.exhaust.level, s.engine ? 0.32 + speed * 0.14 + load * 0.18 : 0, now, 0.2)
    if (prev) {
      if (s.engine !== prev.engine) {
        this.clunk(engine.input, 0.54)
        this.pulse(engine.input, s.engine ? 40 : 89, 0.22, 0.62, 0, s.engine ? 113 : 34)
        this.pulse(engine.input, 540, 0.41, 0.8)
      }
      if (s.shots !== prev.shots) this.blast(outside, s.shot?.hit)
      if (s.carried && s.carried !== prev.carried) this.clunk(loader.input, 0.46)
      if (s.loading && !prev.loading) {
        const automatic = s.vehicle === 'belierA'
        this.pulse(loader.input, automatic ? 1140 : 560, automatic ? 0.22 : 0.34, automatic ? 1.8 : 2.2)
        if (automatic) this.clunk(breech.input, 0.35, 0.32)
      }
      if (s.round && !prev.round) this.clunk(breech.input, 1.1)
      if (prev.hatchOpen !== s.hatchOpen) this.pulse(commander.input, 920, 0.24, 0.8, 0, 0, 4)
      if (s.access)
        for (const seat of ['driver', 'commander', 'loader', 'gunner']) {
          const port = this.ports[seat]?.input
          if (!port) continue
          const tread = s.access.steps[seat]
          if (tread !== (prev.steps?.[seat] ?? 0) && (tread === 0 || tread === 1)) this.clunk(port, 0.57)
          if (s.access.lids[seat] === 0 && prev.lids?.[seat] > 0) this.clunk(port, 0.84)
        }
      if (s.hatch !== prev.hatch && (s.hatch === 1 || s.hatch === 0)) this.clunk(commander.input)
      if (s.brake && !prev.brake && speed > 0.07) this.pulse(driver.input, 1200, 0.22, 0.33)
      const fault = s.fault ?? prev.fault
      const track = sources.left.level > sources.right.level ? left : right
      const origin = { engine, radio: driver, tracks: track }[fault] ?? ring
      if (s.incident !== prev.incident) this.clunk(origin.input, s.incident ? 1.5 : 0.66)
      if (s.repair && Math.ceil(s.repair * 5) > Math.ceil(prev.repair * 5)) this.clunk(origin.input, 0.5)
    }
    this.previous = {
      time: s.time,
      alarm,
      servo,
      trackLeft: s.trackLeft,
      trackRight: s.trackRight,
      efforts,
      engine: s.engine,
      turret: s.turret,
      elevation: s.elevation,
      shots: s.shots,
      carried: s.carried,
      round: s.round,
      loading: s.loading,
      hatch: s.hatch,
      steps: s.access && { ...s.access.steps },
      lids: s.access && { ...s.access.lids },
      hatchOpen: s.hatchOpen,
      incident: s.incident,
      repair: s.repair,
      fault: s.fault,
      brake: s.brake,
    }
  }
}
