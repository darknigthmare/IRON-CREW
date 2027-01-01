import { mobility } from './historical-mobility.js'
// Exercice d'école fictif, distances en mètres. L'angle croît vers la droite.
// Plafond du FT en m/s, arrondi au centième pour l’école. Marche arrière et réponse simulées.
const ftLimit = Math.round((mobility['renault-ft'].road / 3.6) * 100) / 100
export const gates = [
  { x: 0, z: -6 },
  { x: -4.6, z: -26 },
]
export const halt = { x: 0, z: -15 }
export const signal = { x: 13, z: -19 }
export const finish = { x: -6.6, z: -31 }
export const halfGate = 2.45
export const gauge = 1.4
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const distance = (s, p) => Math.hypot(s.x - p.x, s.z - p.z)
const approach = (a, b, k) => a + Math.max(-k, Math.min(k, b - a))

export function createCourse() {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    turret: 0,
    left: 0,
    right: 0,
    distance: 0,
    station: 'driver',
    stage: 0,
    time: 0,
    scan: 0,
    started: false,
    bumped: false,
    contacts: 0,
  }
}

export function targetAngle(s) {
  return angle(Math.atan2(signal.x - s.x, s.z - signal.z) - s.yaw - s.turret)
}
export const inZone = (s, p) => distance(s, p) <= 3

// Empreinte de la caisse avec sa queue décentrée vers l'arrière.
// Les piquets sont de vrais obstacles. Reculer dégage les chenilles.
function contact(x, z, yaw) {
  if (Math.abs(x) > 14 || z > 4.5 || z < -35) return true
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  for (const g of gates)
    for (const side of [-halfGate, halfGate]) {
      const dx = g.x + side - x,
        dz = g.z - z
      const u = dx * cos + dz * sin,
        v = dz * cos - dx * sin
      if (Math.abs(u) < 0.94 && v > -2 && v < 3.16) return true
    }
  return false
}

export function advanceCourse(s, input, dt) {
  if (s.stage === 4 || !(dt > 0)) return
  const driver = s.station === 'driver'
  const steer = input.steer || 0
  const throttle = input.drive || 0
  if (throttle || steer) s.started = true
  if (s.started) s.time += dt
  const target =
    driver && !input.brake ? throttle * (throttle < 0 ? 1.1 : ftLimit) * (1 - 0.18 * Math.abs(steer)) : 0
  const speed = approach(s.speed, target, dt * (input.brake || !driver ? 2.45 : target ? 0.68 : 1.32))
  if (!driver) s.turret = angle(s.turret + (steer * dt * Math.PI) / 7.5)
  const travel = speed * dt
  const rotation = driver ? steer * travel * 0.36 : 0
  const x = s.x + Math.sin(s.yaw + rotation / 2) * travel
  const z = s.z - Math.cos(s.yaw + rotation / 2) * travel
  const yaw = angle(s.yaw + rotation)
  if (contact(x, z, yaw)) {
    if (!s.bumped) s.contacts++
    s.bumped = true
    s.speed = 0
    return
  }
  if (travel) s.bumped = false
  const gate = s.stage === 0 ? gates[0] : s.stage === 2 ? gates[1] : null
  if (gate && s.z >= gate.z && z < gate.z && Math.abs(x - gate.x) < halfGate) s.stage++
  Object.assign(s, { x, z, yaw, speed })
  s.distance += Math.abs(travel)
  s.left += travel + (rotation * gauge) / 2
  s.right += travel - (rotation * gauge) / 2
  const still = Math.abs(speed) < 0.05
  if (s.stage === 1) {
    const valid = !driver && still && inZone(s, halt) && Math.abs(targetAngle(s)) < 0.14
    s.scan = valid && input.brake ? Math.min(1, s.scan + dt / 1.5) : 0
    if (s.scan >= 1) s.stage = 2
  }
  if (s.stage === 3 && still && inZone(s, finish)) {
    s.stage = 4
    s.speed = 0
  }
}

export function instruction(s) {
  if (s.stage === 4)
    return (
      'Essai réussi · ' +
      Math.round(s.distance) +
      ' m · ' +
      Math.round(s.time) +
      ' s · ' +
      s.contacts +
      ' contact(s)'
    )
  if (s.bumped) return 'Obstacle · dégagez le char en sens inverse.'
  if (s.stage === 1 && inZone(s, halt)) {
    if (Math.abs(s.speed) >= 0.05) return 'Freinez dans le cercle jaune.'
    if (s.station === 'driver') return 'Passez au poste 2 · Chef de char.'
    const turn = targetAngle(s)
    if (Math.abs(turn) < 0.14) return 'Fanion en vue · maintenez Observer ' + Math.round(s.scan * 100) + ' %'
    return (
      'Cherchez le fanion bleu à ' +
      (turn > 0 ? 'droite' : 'gauche') +
      ' · ' +
      Math.abs(Math.round((turn * 180) / Math.PI)) +
      '°'
    )
  }
  if (s.station !== 'driver')
    return (s.stage === 2 ? 'Signal relevé · ' : '') + 'Reprenez la conduite au poste 1.'
  if (s.stage === 1)
    return 'Immobilisez le char dans le cercle jaune · ' + Math.round(distance(s, halt)) + ' m'
  if (s.stage === 3) return 'Garez-vous dans le cercle blanc · ' + Math.round(distance(s, finish)) + ' m'
  const gate = gates[s.stage === 0 ? 0 : 1]
  if (s.z < gate.z) return 'Porte manquée · revenez en arrière.'
  return (
    'Franchissez la porte ' +
    (s.stage === 0 ? '1' : '2 sur la gauche') +
    ' · ' +
    Math.round(distance(s, gate)) +
    ' m'
  )
}
