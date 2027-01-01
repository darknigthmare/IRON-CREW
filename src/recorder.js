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
  'trackLeft',
  'trackRight',
  'steering',
  'elevation',
  'recoil',
]
const wrapped = ['yaw', 'turret']
const recovery = [
  'towX',
  'towZ',
  'towTrackLeft',
  'towTrackRight',
  'truckOffset',
  'parking',
  'inspectorTime',
  'inspectorTurn',
  'inspectorShift',
  'inspectorWork',
  'inspectorExtra',
  'cartTime',
  'boarding',
  'seating',
  'refugeDistance',
  'refugeDoor',
]
const truck = ['truckZ', 'truckDistance', 'truckGap', 'truckSpeed']

// Le simulateur modifie ses disques et ses systèmes en place. Comparer les
// valeurs de l’image précédente, jamais l’identité de l’objet du simulateur.
// Un tableau et ses éléments inchangés restent partagés entre images.
function archive(value, before) {
  if (!value || typeof value !== 'object') return value
  const list = Array.isArray(value)
  if (!before || typeof before !== 'object' || list !== Array.isArray(before)) before = undefined
  let next = before
  if (!before || (list && value.length !== before.length)) next = list ? new Array(value.length) : {}
  for (const key in value) {
    const item = archive(value[key], before?.[key])
    if (next === before) {
      if (item === before[key] && Object.hasOwn(before, key)) continue
      next = list ? before.slice() : { ...before }
    }
    next[key] = item
  }
  if (before && !list) {
    for (const key in before) {
      if (Object.hasOwn(value, key)) continue
      if (next === before) next = { ...before }
      delete next[key]
    }
  }
  return next === before ? before : Object.freeze(next)
}

export class Recorder {
  constructor(capacity = 1201) {
    this.capacity = capacity
    this.samples = []
    this.first = 0
  }
  get length() {
    return this.samples.length
  }
  at(index) {
    return this.samples[(this.first + index) % this.capacity]
  }
  get start() {
    return this.at(0)?.time || 0
  }
  get end() {
    return this.at(this.length - 1)?.time || 0
  }
  add(s, role, walker) {
    if (this.length && s.time - this.end < 0.09999 && s.phase === 'playing') return
    const previous = this.at(this.length - 1)
    const sample = { ...s }
    if (role) sample.recordedRole = role
    if (walker && role) sample.walkers = { ...s.walkers, [role]: { ...walker } }
    // syncCrew remplace immuablement les intentions modifiées. Les autres
    // objets, y compris les états de duel, sont archivés par valeur.
    for (const key in sample) {
      if (key !== 'crewAI' && sample[key] && typeof sample[key] === 'object')
        sample[key] = archive(sample[key], previous?.[key])
    }
    if (this.length < this.capacity) this.samples.push(sample)
    else {
      this.samples[this.first] = sample
      this.first = (this.first + 1) % this.capacity
    }
  }
  // Les échantillons sont immuables. Un extrait ne retient ni la bande
  // circulaire d'origine, ni une copie supplémentaire des modèles de terrain.
  excerpt(seconds = 15) {
    const tape = new Recorder()
    const begin = this.end - seconds
    for (let i = this.length - 1; i >= 0 && this.at(i).time >= begin - 1e-6; i--)
      tape.samples.push(this.at(i))
    tape.samples.reverse()
    return tape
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
    if (a.time === t) return a
    const f = (t - a.time) / (b.time - a.time)
    const pose = { ...a, time: t }
    // Un changement de halte ou le début du sauvetage remet le temps à zéro.
    if (a.stage === b.stage && a.rescued === b.rescued && b.atStop > a.atStop)
      pose.atStop += (b.atStop - a.atStop) * f
    for (const k of linear) pose[k] = a[k] + (b[k] - a[k]) * f
    if (a.incident && b.incident && a.repairer === b.repairer && b.repair > a.repair)
      pose.repair += f * (b.repair - a.repair)
    if (a.dispatched && b.dispatched) {
      for (const k of truck) pose[k] = a[k] + (b[k] - a[k]) * f
    }
    if (a.interventions && b.interventions) {
      for (const k of recovery)
        if (Number.isFinite(a[k]) && Number.isFinite(b[k])) pose[k] = a[k] + (b[k] - a[k]) * f
      const d = b.towYaw - a.towYaw
      pose.towYaw = a.towYaw + Math.atan2(Math.sin(d), Math.cos(d)) * f
    }
    for (const k of wrapped) {
      const d = b[k] - a[k]
      pose[k] = a[k] + Math.atan2(Math.sin(d), Math.cos(d)) * f
    }
    if (a.walkers && b.walkers) {
      pose.walkers = { ...a.walkers }
      for (const [role, w] of Object.entries(a.walkers)) {
        const next = b.walkers[role]
        if (
          !next ||
          next.stride < w.stride ||
          Math.hypot(w.x - next.x, w.z - next.z) > next.stride - w.stride + 1e-5
        )
          continue
        const part = (pose.walkers[role] = { ...w })
        for (const k of ['x', 'z', 'stride', 'steps', 'stepLength'])
          if (Number.isFinite(w[k]) && Number.isFinite(next[k])) part[k] += f * (next[k] - w[k])
        for (const k of ['yaw', 'heading'])
          if (Number.isFinite(w[k]) && Number.isFinite(next[k])) {
            const d = next[k] - w[k]
            part[k] += f * Math.atan2(Math.sin(d), Math.cos(d))
          }
      }
    }
    if (a.platoon?.other && b.platoon?.other) {
      const first = a.platoon.other,
        last = b.platoon.other
      const other = { ...first }
      for (const key of [...linear, ...wrapped]) {
        if (!Number.isFinite(first[key]) || !Number.isFinite(last[key])) continue
        const delta = last[key] - first[key]
        other[key] += f * (wrapped.includes(key) ? Math.atan2(Math.sin(delta), Math.cos(delta)) : delta)
      }
      pose.platoon = { ...a.platoon, other }
    }
    if (a.targets !== b.targets) {
      for (let n = 0; n < a.targets.length; n++) {
        const p = a.targets[n],
          q = b.targets[n]
        if (!q || p === q || (p.x === q.x && p.y === q.y && p.z === q.z)) continue
        if (pose.targets === a.targets) pose.targets = a.targets.slice()
        pose.targets[n] = {
          ...p,
          x: p.x + (q.x - p.x) * f,
          z: p.z + (q.z - p.z) * f,
          y: p.y + (q.y - p.y) * f,
        }
      }
    }
    return pose
  }
}
