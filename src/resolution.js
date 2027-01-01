// Hysteresis, bounded steps and a cooldown prevent repeated reallocations.
// This decision changes only the drawing buffer, never the simulation clock.
export class Resolution {
  scale = 1
  elapsed = 0
  frames = 0
  stable = 0
  observe(dt) {
    if (dt > 0.25 || dt <= 0) return false
    this.elapsed += dt
    this.frames++
    if (this.elapsed < 2) return false
    const ms = (this.elapsed * 1000) / this.frames
    this.elapsed = this.frames = 0
    const previous = this.scale
    if (ms > 28) {
      this.scale = Math.max(0.68, this.scale - 0.08)
      this.stable = 0
    } else if (ms < 19) {
      if (++this.stable >= 3) {
        this.scale = Math.min(1, this.scale + 0.04)
        this.stable = 0
      }
    } else this.stable = 0
    return previous !== this.scale
  }
}
