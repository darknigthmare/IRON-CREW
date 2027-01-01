// A visual rolling buffer. Discrete interactions change on their recorded
// frame, while vehicle pose is interpolated between adjacent samples.
const linear = [
  'x',
  'y',
  'z',
  'pitch',
  'roll',
  'speed',
  'hatch',
  'distance',
  'steering',
  'elevation',
  'recoil',
]
const wrapped = ['yaw', 'turret']
const count = 1201
export class Recorder {
  constructor() {
    this.samples = []
    this.first = 0
  }
  get length() {
    return this.samples.length
  }
  at(index) {
    return this.samples[(this.first + index) % count]
  }
  get start() {
    return this.at(0)?.time || 0
  }
  get end() {
    return this.at(this.length - 1)?.time || 0
  }
  add(s) {
    if (this.length && s.time - this.end < 0.09999 && s.phase === 'playing') return
    const sample = {
      ...s,
      targets: s.targets.map((t) => ({ ...t })),
      radio: s.radio.slice(),
      systems: { ...s.systems },
    }
    if (this.length < count) this.samples.push(sample)
    else {
      this.samples[this.first] = sample
      this.first = (this.first + 1) % count
    }
  }
  pose(t) {
    if (t <= this.start) return this.at(0)
    if (t >= this.end) return this.at(this.length - 1)
    let i = 0,
      j = this.length - 1
    while (j - i > 1) {
      const k = (i + j) >> 1
      if (this.at(k).time <= t) i = k
      else j = k
    }
    const a = this.at(i),
      b = this.at(j)
    const f = (t - a.time) / (b.time - a.time)
    const pose = { ...a, time: t }
    for (const k of linear) pose[k] = a[k] + (b[k] - a[k]) * f
    for (const k of wrapped) {
      const d = b[k] - a[k]
      pose[k] = a[k] + Math.atan2(Math.sin(d), Math.cos(d)) * f
    }
    pose.targets = a.targets.map((p, n) => {
      const q = b.targets[n]
      if (!q) return p
      return { ...p, x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, y: p.y + (q.y - p.y) * f }
    })
    return pose
  }
}
