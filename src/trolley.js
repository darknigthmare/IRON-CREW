// Exercice d'atelier. Le banc s'incline de 3 % sur 2,1 m de course.
// La butée de fin de banc arrête la desserte sans valider le freinage.
export const bench = { x: 3.08, z: 815.53, run: 2.1, grade: 0.03 }
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const key = (s) => 'iron04.desserte-v1.' + s.vehicle
const fresh = () => ({ travel: 0, speed: 0, started: false, requested: false, reach: 0, brakes: 0 })
const valid = (t) =>
  t &&
  [t.started, t.requested].every((v) => typeof v === 'boolean') &&
  [t.travel, t.speed, t.reach].every(Number.isFinite) &&
  t.travel >= 0 &&
  t.travel <= bench.run &&
  t.speed >= 0 &&
  t.speed <= 1.2 &&
  t.reach >= 0 &&
  t.reach <= 1 &&
  [0, 1, 2, 3].includes(t.brakes) &&
  (!t.brakes || t.started) &&
  (!t.requested || t.started) &&
  (t.started || (!t.reach && !t.speed && !t.travel)) &&
  (!t.brakes || !t.speed)

export function loadTrolley(s) {
  s.trolley = fresh()
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(key(s)))
    if (valid(saved)) Object.assign(s.trolley, saved)
  } catch {
    s.noWorkshopSave = true
  }
}
function persist(s) {
  try {
    globalThis.localStorage.setItem(key(s), JSON.stringify(s.trolley))
    s.noWorkshopSave = false
  } catch {
    s.noWorkshopSave = true
  }
}
export function cartFrame(t) {
  const x = bench.x + t.travel,
    z = bench.z
  const gap = 2.33 - 0.98 * t.reach
  return {
    x,
    z,
    y: 0.024 + bench.grade * (bench.run - t.travel),
    handle: { x: x + 0.9, z: z - 0.41 },
    helper: { x: x + gap, z },
    wheels: [-1, 1].map((k) => ({ x: x + k * 0.56, z: z - 0.4 })),
  }
}
export function trolleyBlocked(s, x, z, radius) {
  if (!s.workshop || !s.trolley) return false
  const p = cartFrame(s.trolley)
  return (
    (Math.abs(x - p.x) < 0.92 + radius && Math.abs(z - p.z) < 0.44 + radius) ||
    distance({ x, z }, p.helper) < 0.31 + radius
  )
}

export function trolleyHint(s, w) {
  const t = s.trolley
  const p = cartFrame(t)
  const next = t.brakes === 1 ? 1 : 0
  const nearest = t.requested && t.reach === 1 && t.brakes !== 3 ? p.wheels[next] : p.handle
  const range = w ? ' · ' + Math.ceil(distance(nearest, w)) + ' m' : ''
  const progress =
    t.brakes === 3
      ? 'Deux roues bloquées. R à la poignée pour recommencer.'
      : !t.started
        ? 'R à la poignée de la desserte jaune, devant le flanc droit, pour libérer la butée.'
        : !t.requested
          ? 'R à la poignée pour demander à Lina de retenir la desserte.'
          : t.reach < 1
            ? 'Lina prend la poignée. Dégagez le côté droit.'
            : 'Lina retient la desserte. R près de chaque pédale rouge, face à la porte · ' +
              (t.brakes ? 1 : 0) +
              '/2.'
  return progress + range + (s.noWorkshopSave ? ' Sauvegarde locale indisponible.' : '')
}
export function trolleyAction(s, w, act) {
  if (!s.workshop || !w || !s.trolley || s.incident) return
  const t = s.trolley,
    p = cartFrame(t)
  if (distance(p, w) > 2.35 || w.z > bench.z + 1.14) return
  if (!act) return trolleyHint(s, w)
  if (!t.started || !t.requested || t.brakes === 3) {
    if (distance(w, p.handle) > 1.64) return trolleyHint(s, w)
    if (t.brakes === 3) {
      // Ne pas ramener le banc sous les pieds du joueur.
      if (Math.abs(w.z - p.z) < 0.82) return 'Placez-vous face aux pédales rouges avant de réarmer.'
      s.trolley = fresh()
    } else if (t.started) t.requested = true
    else t.started = true
  } else {
    if (t.reach !== 1 || t.speed > 0) return trolleyHint(s, w)
    const i = distance(w, p.wheels[0]) < distance(w, p.wheels[1]) ? 0 : 1
    if (distance(w, p.wheels[i]) > 1.18 || w.z >= p.z)
      return 'Approchez-vous d’une pédale rouge, côté porte du hangar.'
    if (t.brakes & (1 << i)) return 'Cette roue est déjà bloquée. Passez à la seconde.'
    t.brakes |= 1 << i
    if (t.brakes === 3) t.requested = false
  }
  persist(s)
  return trolleyHint(s, w)
}

export function stepTrolley(s, w, dt) {
  const t = s.trolley
  if (!t?.started || !(dt > 0) || s.incident) return
  const before = t.reach,
    x0 = t.travel,
    speed = t.speed
  const next = { ...t }
  next.reach = Math.max(0, Math.min(1, before + ((t.requested ? 1 : -1) * dt) / 1.14))
  if (!w || distance(w, cartFrame(next).helper) >= 0.66) t.reach = next.reach
  const grip = t.requested && t.reach > 0.8
  const acceleration = grip ? -2.2 : 9.81 * (bench.grade - 0.009)
  t.speed = t.brakes ? 0 : Math.min(1.2, Math.max(0, t.speed + acceleration * dt))
  t.travel = Math.min(bench.run, t.travel + ((speed + t.speed) * dt) / 2)
  if (w && trolleyBlocked(s, w.x, w.z, 0.34)) {
    t.travel = x0
    t.speed = 0
  }
  if (t.travel === bench.run) t.speed = 0
  if (
    (speed && !t.speed) ||
    (before !== t.reach && [0, 1].includes(t.reach)) ||
    ((before !== t.reach || x0 !== t.travel) && Math.floor(s.time * 3) !== Math.floor((s.time - dt) * 3))
  )
    persist(s)
}
