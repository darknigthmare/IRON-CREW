// Exercice d'atelier. Le banc s'incline de 3 % sur 2,1 m de course.
// La butée de fin de banc arrête la desserte sans valider le freinage.
export const bench = { x: 3.08, z: 815.53, run: 2.1, grade: 0.03 }
// Le palan se centre sur la charge avant d’emprunter la poutre du hangar.
// Aurore est garé en marche avant, plateau découvert côté atelier.
export const hoist = {
  control: { x: 7.1, z: 814.23 },
  truck: { x: 4.12, z: 808.71, yaw: 0 },
  deck: { x: 4.12, z: 811.14, y: 1.36 },
  time: 9,
}
const ease = (n) => {
  const x = Math.min(1, Math.max(0, n))
  return x * x * (3 - 2 * x)
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const key = (s) => 'iron04.desserte-v1.' + s.vehicle
const fresh = () => ({
  travel: 0,
  speed: 0,
  started: false,
  requested: false,
  reach: 0,
  brakes: 0,
  lift: 0,
  loaded: false,
  straps: 0,
})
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
  (!t.brakes || !t.speed) &&
  Number.isFinite(t.lift ?? 0) &&
  (t.lift ?? 0) >= 0 &&
  (t.lift ?? 0) <= hoist.time &&
  typeof (t.loaded ?? false) === 'boolean' &&
  [0, 1, 2, 3].includes(t.straps ?? 0) &&
  typeof (t.paused ?? false) === 'boolean' &&
  (!t.paused || (t.loaded && t.lift < hoist.time)) &&
  (!(t.lift || t.loaded) || (t.brakes === 3 && !t.reach && !t.requested)) &&
  (!t.lift || t.loaded) &&
  (!t.straps || t.lift === hoist.time)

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
  const base = bench.x + t.travel
  const ground = 0.024 + bench.grade * (bench.run - t.travel)
  const lift = t.lift || 0
  const up = ease((lift - 1.25) / 1.9)
  const cross = ease((lift - 3.15) / 1.2)
  const travel = ease((lift - 4.35) / 2.4)
  const down = ease((lift - 6.75) / 1.45)
  const x = base + (hoist.deck.x - base) * cross
  const z = bench.z + (hoist.deck.z - bench.z) * travel
  const y = ground + (2.03 - ground) * up + (hoist.deck.y - 0.046 - 2.03) * down
  const gap = 2.33 - 0.98 * t.reach
  return {
    x,
    z,
    y,
    tilt: -Math.atan(bench.grade) * (1 - up),
    hook: y + 1.79 + 1.42 * (1 - ease(lift / 1.25)) + 1.1 * ease((lift - 8.2) / 0.8),
    rigged: lift >= 1.25 && lift <= 8.2,
    ties: [-1, 1].map((side) => ({ x: hoist.truck.x + side * 1.52, z: hoist.deck.z })),
    handle: { x: x + 0.9, z: z - 0.41 },
    helper: { x: base + gap, z: bench.z },
    wheels: [-1, 1].map((k) => ({ x: x + k * 0.56, z: z - 0.4 })),
  }
}
export function trolleyBlocked(s, x, z, radius) {
  if (!s.workshop || !s.trolley) return false
  const p = cartFrame(s.trolley)
  return (
    (Math.abs(x - hoist.truck.x) < 1.45 + radius && Math.abs(z - hoist.truck.z) < 3.38 + radius) ||
    distance({ x, z }, hoist.control) < 0.22 + radius ||
    (Math.abs(x - p.x) < 0.92 + radius && Math.abs(z - p.z) < 0.44 + radius) ||
    distance({ x, z }, p.helper) < 0.31 + radius
  )
}

export function trolleyHint(s) {
  const t = s.trolley
  if (t.brakes === 3 && !s.incident) {
    const save = s.noWorkshopSave ? ' Sauvegarde locale indisponible.' : ''
    if (!t.loaded)
      return (
        'Deux roues bloquées. R au pupitre jaune PALAN pour charger Aurore. R à la poignée pour recommencer.' +
        save
      )
    if (t.lift < hoist.time)
      return (
        (t.paused
          ? 'Palan suspendu. Dégagez l’allée entre la desserte et le plateau.'
          : t.lift < 1.25
            ? 'Accrochage des élingues.'
            : t.lift < 3.15
              ? 'Levage en cours. Restez hors de l’allée.'
              : t.lift < 6.75
                ? 'Translation vers Aurore. Gardez l’allée libre.'
                : 'Descente sur le plateau. Attendez la libération du crochet.') + save
      )
    return (
      (t.straps === 3
        ? 'Desserte arrimée. Deux sangles verrouillées. R au pupitre pour recommencer l’exercice.'
        : 'R à chaque tendeur jaune, de chaque côté du plateau. Sangles vérifiées · ' +
          (t.straps ? 1 : 0) +
          '/2.') + save
    )
  }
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
  return progress + (s.noWorkshopSave ? ' Sauvegarde locale indisponible.' : '')
}
export function trolleyAction(s, w, act) {
  if (!s.workshop || !w || !s.trolley || s.incident) return
  const t = s.trolley,
    p = cartFrame(t)
  const atControl = distance(w, hoist.control) <= 1.22
  if (atControl && t.brakes !== 3) return 'Palan verrouillé. Bloquez les deux roues de la desserte.'
  if (t.brakes === 3 && (atControl || t.loaded)) {
    if (!atControl && distance(p, w) > 2.67 && distance({ x: bench.x + t.travel, z: bench.z }, w) > 2.35)
      return
    if (!act) return trolleyHint(s)
    if (atControl && t.straps === 3) s.trolley = fresh()
    else if (atControl && !t.loaded) {
      if (t.reach || t.speed) return 'Attendez que Lina ait quitté la poignée.'
      t.loaded = true
    } else if (t.lift === hoist.time && !atControl) {
      const i = p.ties.findIndex((point) => distance(w, point) <= 1.03)
      if (i < 0) return trolleyHint(s)
      if (t.straps & (1 << i))
        return t.straps === 3 ? trolleyHint(s) : 'Tendeur déjà serré. Vérifiez le côté opposé.'
      t.straps |= 1 << i
    } else return trolleyHint(s)
    persist(s)
    return trolleyHint(s)
  }
  if (distance(p, w) > 2.35 || w.z > bench.z + 1.14) return
  if (!act) return trolleyHint(s)
  if (!t.started || !t.requested || t.brakes === 3) {
    if (distance(w, p.handle) > 1.64) return trolleyHint(s)
    if (t.brakes === 3) {
      // Ne pas ramener le banc sous les pieds du joueur.
      if (Math.abs(w.z - p.z) < 0.82) return 'Placez-vous face aux pédales rouges avant de réarmer.'
      s.trolley = fresh()
    } else if (t.started) t.requested = true
    else t.started = true
  } else {
    if (t.reach !== 1 || t.speed > 0) return trolleyHint(s)
    const i = distance(w, p.wheels[0]) < distance(w, p.wheels[1]) ? 0 : 1
    if (distance(w, p.wheels[i]) > 1.18 || w.z >= p.z)
      return 'Approchez-vous d’une pédale rouge, côté porte du hangar.'
    if (t.brakes & (1 << i)) return 'Cette roue est déjà bloquée. Passez à la seconde.'
    t.brakes |= 1 << i
    if (t.brakes === 3) t.requested = false
  }
  persist(s)
  return trolleyHint(s)
}

export function stepTrolley(s, w, dt) {
  const t = s.trolley
  if (!t?.started || !(dt > 0) || s.incident) return
  if (t.loaded) {
    if (t.lift === hoist.time) return
    const blocked = !!w && w.x > 1.78 && w.x < 6.34 && w.z > hoist.deck.z - 0.71 && w.z < bench.z + 0.96
    if (blocked !== !!t.paused) {
      t.paused = blocked
      persist(s)
    }
    if (!blocked) {
      const before = t.lift
      t.lift = Math.min(hoist.time, before + dt)
      if (Math.floor(before * 3) !== Math.floor(t.lift * 3)) persist(s)
    }
    return
  }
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
