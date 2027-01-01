import { frameSize, sampleRate } from './voice-format.js'

const stop = (stream) => stream?.getTracks().forEach((track) => track.stop())

// Le consentement d'écoute n'ouvre pas le microphone. La capture exige
// un second geste maintenu et ne survit ni au menu, ni à une reconnexion.
export class Interphone {
  constructor(link, { signal, notify, canTalk }) {
    this.link = link
    this.notify = notify
    this.canTalk = canTalk
    this.enabled = false
    this.streams = new Map()
    document.addEventListener(
      'click',
      (e) => {
        if (!e.target.closest?.('[data-interphone]')) return
        if (this.enabled) this.disable()
        else this.enable()
      },
      { signal },
    )
    document.addEventListener(
      'keydown',
      (e) => {
        if (
          e.code === 'KeyP' &&
          !e.repeat &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          !e.target.closest?.('input,textarea,select,[contenteditable=true]')
        )
          this.press('P')
      },
      { signal },
    )
    document.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'KeyP' && this.key === 'P') this.release()
      },
      { signal },
    )
    document.addEventListener(
      'pointerdown',
      (e) => {
        const button = e.target.closest?.('[data-ptt]')
        if (button && e.button === 0) {
          e.preventDefault()
          button.setPointerCapture?.(e.pointerId)
          this.press(e.pointerId)
        }
      },
      { signal, capture: true },
    )
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      document.addEventListener(
        event,
        (e) => {
          if (e.pointerId === this.key) this.release()
        },
        { signal, capture: true },
      )
    }
    window.addEventListener('blur', () => this.release(), { signal })
    document.addEventListener('visibilitychange', () => this.release(), { signal })
    signal.addEventListener('abort', () => this.disable(), { once: true })
  }

  controls() {
    return (
      '<div data-interphone-panel><button type="button" class="flat" data-interphone aria-pressed="' +
      this.enabled +
      '">' +
      (this.enabled ? 'Couper le vocal' : 'Activer l’écoute') +
      '</button><small>' +
      (this.enabled
        ? 'En jeu, maintenez P ou Parler pour autoriser puis transmettre. Relâchez pour couper le micro.'
        : 'Micro coupé. Voix du groupe à bord, proximité à pied. Le texte reste disponible.') +
      '</small></div>'
    )
  }
  refresh() {
    const panel = document.querySelector('[data-interphone-panel]')
    if (panel) panel.outerHTML = this.controls()
  }
  async enable() {
    if (!this.link.online) return this.notify('Liaison indisponible.')
    try {
      const ctx = (this.context = new AudioContext())
      this.enabled = true
      this.refresh()
      await ctx.resume()
      if (this.context === ctx && !this.link.send({ type: 'voice', enabled: true })) this.disable()
    } catch {
      this.disable()
      this.notify('Écoute indisponible sur cet appareil.')
    }
  }
  async press(key) {
    if (!this.enabled || this.key != null || !this.canTalk() || !this.link.online) return
    const ctx = this.context
    if (!navigator.mediaDevices?.getUserMedia || !ctx?.audioWorklet)
      return this.notify('Micro indisponible. Utilisez HTTPS ou localhost et autorisez le microphone.')
    const request = (this.request = {})
    this.key = key
    this.timeout = setTimeout(() => this.release(), 45000)
    try {
      this.ready ??= ctx.audioWorklet.addModule(new URL('./voice-capture.js', import.meta.url))
      await this.ready
      if (this.request !== request || !this.canTalk()) return
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      // Un refus tardif ou une permission donnée après avoir relâché P
      // ne doit en aucun cas rouvrir le micro ou réactiver une autre capture.
      if (this.request !== request || !this.canTalk()) return stop(stream)
      this.stream = stream
      this.mic = ctx.createMediaStreamSource(stream)
      this.capture = new AudioWorkletNode(ctx, 'iron-crew-capture', {
        processorOptions: { size: frameSize, hz: sampleRate },
        numberOfOutputs: 0,
      })
      this.capture.port.onmessage = ({ data }) => {
        if (this.request !== request) return
        if (!this.canTalk()) return this.release()
        this.link.transmit(data)
      }
      stream.getAudioTracks()[0].addEventListener('ended', () => {
        if (this.request === request) this.release()
      })
      this.mic.connect(this.capture)
      this.notify('Micro ouvert · relâchez pour couper.')
    } catch {
      if (this.request === request) {
        this.release()
        this.notify('Micro indisponible ou refusé. Interphone texte disponible.')
      }
    }
  }
  release() {
    this.key = this.request = null
    clearTimeout(this.timeout)
    stop(this.stream)
    if (this.capture) {
      this.capture.port.onmessage = null
      this.capture.port.close()
      this.mic.disconnect()
      this.capture.disconnect()
    }
    this.capture = this.mic = this.stream = null
  }
  disable() {
    this.release()
    if (!this.enabled) return
    this.enabled = false
    this.link.send({ type: 'voice', enabled: false })
    this.context.close().catch(() => {})
    this.context = this.ready = null
    this.streams.clear()
    this.refresh()
  }
  receive(packet) {
    const ctx = this.context
    if (!this.enabled || ctx?.state !== 'running' || packet.byteLength !== frameSize + 2) return
    const [speaker, gain] = new Uint8Array(packet, 0, 2)
    if (speaker >= 8 || !gain) return
    const time = this.streams.get(speaker) ?? 0
    const now = ctx.currentTime
    // Une file courte indépendante pour chaque poste. Écarter les rafales
    // trop anciennes, sans masquer les autres voix en cas de superposition.
    if (time - now > 0.2) return
    const buffer = ctx.createBuffer(1, frameSize, sampleRate)
    const out = buffer.getChannelData(0),
      samples = new Int8Array(packet, 2)
    for (let i = 0; i < frameSize; i++) out[i] = (samples[i] * gain) / (255 * 127)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    const start = time < now ? now + 0.045 : time
    source.start(start)
    this.streams.set(speaker, start + buffer.duration)
  }
}
