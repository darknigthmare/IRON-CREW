// Seules les dimensions du tampon changent. Deux fenêtres consécutives
// avec des à-coups fréquents déclenchent une baisse même si la moyenne
// est bonne. Un pic isolé de compilation ne doit pas dégrader l'image.
export class Resolution {
  scale = 1
  elapsed = 0
  frames = 0
  stable = 0
  late = 0
  rough = 0
  observe(dt) {
    if (!Number.isFinite(dt) || dt > 0.25 || dt <= 0) return false
    this.elapsed += dt
    this.frames++
    if (dt > 1 / 30) this.late++
    if (this.elapsed < 2) return false
    const ms = (this.elapsed * 1000) / this.frames
    const uneven = this.late * 10 >= this.frames
    this.rough = uneven ? this.rough + 1 : 0
    this.elapsed = this.frames = this.late = 0
    const previous = this.scale
    if (ms > 28 || this.rough >= 2) {
      this.scale = Math.max(0.68, this.scale - 0.08)
      this.stable = this.rough = 0
    } else if (ms < 19 && !uneven) {
      if (++this.stable >= 3) {
        this.scale = Math.min(1, this.scale + 0.04)
        this.stable = 0
      }
    } else this.stable = 0
    return previous !== this.scale
  }
}

// Intervalles entre soumissions WebGL. Ne mesure ni le temps GPU, ni
// le rafraîchissement de l'écran. Tri uniquement à l'ouverture du menu.
export class FrameTimes {
  samples = new Float32Array(240)
  cursor = 0
  length = 0
  resume() {
    this.last = undefined
  }
  submit(now) {
    if (this.last !== undefined && now > this.last) {
      this.samples[this.cursor] = now - this.last
      this.cursor = (this.cursor + 1) % this.samples.length
      if (this.length < this.samples.length) this.length++
    }
    this.last = now
  }
  summary() {
    const n = this.length
    if (!n) return null
    const sorted = this.samples.slice(0, n).sort()
    return { n, median: sorted[Math.ceil(n * 0.5) - 1], p95: sorted[Math.ceil(n * 0.95) - 1] }
  }
}
