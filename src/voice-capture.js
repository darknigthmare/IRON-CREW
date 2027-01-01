// Ce processeur tourne exclusivement entre l'appui et le relâchement de
// la touche. Aucun échantillon n'est renvoyé vers les haut-parleurs.
class Capture extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super()
    this.hz = processorOptions.hz
    this.size = processorOptions.size
    this.frame = new Int8Array(this.size)
    this.total = this.count = this.phase = this.i = 0
  }

  process(inputs) {
    const channel = inputs[0]?.[0]
    if (!channel) return true
    for (let i = 0; i < channel.length; i++) {
      this.total += channel[i]
      this.count++
      this.phase += this.hz
      if (this.phase < sampleRate) continue
      this.phase -= sampleRate
      this.frame[this.i++] = Math.round(Math.max(-1, Math.min(1, this.total / this.count)) * 127)
      this.total = this.count = 0
      if (this.i === this.size) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer])
        this.frame = new Int8Array(this.size)
        this.i = 0
      }
    }
    return true
  }
}
registerProcessor('iron-crew-capture', Capture)
