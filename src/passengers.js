import { walkingFeet } from './footwork.js'

// Position du dernier appui à l'extérieur et des assises dans le repère
// d'Aurore (+Z vers la cabine, +X du côté gauche du véhicule).
export const rearStep = { start: 4.83, depth: 0.34, height: 0.35, count: 3 }
const ease = (t) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

export function railGrip(k, level) {
  const holds = []
  holds[k > 0 ? 1 : 0] = { x: k * 0.42, y: 1.28, z: -0.24 }
  return { holds, reach: ease(level * 2) }
}

// Chaque évacué garde le même squelette depuis le point de regroupement.
// Il saisit la main courante, franchit le seuil, s'accroupit sous la bâche,
// se retourne puis s'assoit. Les positions dépendent de l'horloge de jeu.
export function passengerPose(s, i, scale = 1) {
  const k = i < 2 ? -1 : 1,
    slot = i % 2
  if ((s.evacuated ?? s.evacOrder) !== (k < 0 ? 'Iris' : 'Atlas')) return null
  if (s.evacuated && s.flood && landingTime(s) >= 0) return s.refugeJoined ? null : descent(s, i)
  if (s.evacuated) return ridingPose(s, i, scale)
  if (s.flood) return assistedPose(s, i, scale)
  const age = 12 * s.boarding - 10 - slot * 2 + (s.seating || 0)
  if (age < 0) return null
  const x = -k * 0.52
  if (age < 1.2) {
    const t = age / 0.4
    const a = ease(t),
      b = ease(t - 1),
      c = ease(t - 2)
    const feet = [
      {
        z: -4.15 + 0.68 * a + 0.37 * c,
        y: 0.7 + 0.35 * a + 0.3 * c,
        lift: 0.14 * (Math.sin(Math.PI * a) + Math.sin(Math.PI * c)),
      },
      { z: -3.81 + 0.71 * b, y: 1.05 + 0.3 * b, lift: 0.14 * Math.sin(Math.PI * b) },
    ]
    const y = (feet[0].y + feet[1].y) * 0.5,
      z = (feet[0].z + feet[1].z) * 0.5
    const grip = railGrip(k, 1)
    grip.holds[k > 0 ? 1 : 0].z = Math.max(-0.24, z + 3.255)
    return {
      x,
      y,
      z,
      yaw: Math.PI,
      motion: 'idle',
      lean: 0.17,
      holds: grip.holds,
      reach: 1 - ease((age - 0.5) / 0.43),
      crouch: 0.13 + 0.12 * ease(t / 2),
      feet: feet.map((f) => ({ offset: z - f.z, height: f.y - y + f.lift })),
    }
  }
  const seat = (slot ? -k : k) * 0.68
  const walk = ease((age - 1.2) / 1.13)
  const turn = ease((age - 1.93) / 0.63),
    sit = ease((age - 2.45) / 0.55)
  const bearing = Math.atan2(seat - x, 0.82)
  const yaw = Math.PI + bearing * ease((age - 1.2) / 0.4)
  const stride = walk * Math.hypot(seat - x, 0.82)
  const weight = Math.sin(Math.PI * walk)
  return {
    x: x + (seat - x) * walk,
    y: 1.35,
    z: -3.1 + 0.82 * walk + 0.3 * sit,
    yaw: yaw + (bearing > 0 ? 2 * Math.PI - yaw : -yaw) * turn,
    motion: walk > 0 && walk < 1 ? 'walk' : 'idle',
    stride,
    walkWeight: weight,
    lean: 0.17 - 0.11 * sit,
    crouch: 0.25 + (0.917 - 0.555 / scale - 0.25) * sit,
    reach: sit,
    holds: [-1, 1].map((side) => ({ x: side * 0.19, y: 0.62, z: -0.29 })),
    feet: walkingFeet(stride).map((f) => ({
      offset: weight * f.offset - 0.37 * sit,
      height: weight * f.height,
      roll: weight * f.roll,
    })),
  }
}

// Rampe à deux de front. Les chaussures et les gants sont dans le repère
// du plateau d'Aurore. Les deux personnes partagent une trajectoire et une
// horloge, même pendant une reprise de partie au milieu de la pente.
export const ramp = { start: 7.72, end: 3.27, deck: 1.35, side: 0.46 }
const rampHeight = (back) =>
  ramp.deck * Math.min(1, Math.max(0, (ramp.start - back) / (ramp.start - ramp.end)))
const smoothStep = (v, t, n) => ease((v - t) / n)
export function assistedPose(s, i, scale = 1) {
  const age = 20 * s.boarding - 12 + s.seating
  if (age < 0) return null
  const side = (i < 2 ? -1 : 1) * (i % 2 ? -1 : 1)
  const position = Math.min(1, age / 8)
  const metres = ramp.start - ramp.end
  // Deux demi-pas, allure stable au milieu de la rampe.
  const path =
    position < 0.1 ? 5 * position ** 2 : position > 0.9 ? 0.9 - 5 * (1 - position) ** 2 : position - 0.05
  const turn = smoothStep(age, 9.02, 0.95)
  const sit = smoothStep(age, 9.97, 1.03)
  const landing = smoothStep(age, 8, 1.35)
  const z = -ramp.start + (metres * path) / 0.9 + (ramp.end - 2.26) * landing + 0.28 * sit
  const x = side * (ramp.side + (0.68 - ramp.side) * smoothStep(age, 9.01, 0.73))
  const y = rampHeight(-z)
  const weight = Math.min(ease(age / 0.45), 1 - smoothStep(age, 8.68, 0.67))
  const stride = z + ramp.start
  const feet = walkingFeet(stride, stride / 0.405).map((foot) => {
    const offset = ((foot.offset * 0.405) / 0.62) * weight
    return {
      offset: offset - 0.37 * sit,
      roll: (foot.roll - Math.atan2(ramp.deck, metres) * (1 - landing)) * weight,
      height: rampHeight(-z + offset) - y + foot.height * weight,
    }
  })
  const contact = 1 - smoothStep(age, 8.99, 0.31)
  const pair = { x: side * (ramp.side - 0.026), y: 1.045 - 0.15 * landing, z: -0.084 }
  const holds = [-1, 1].map((k) => {
    const out = { x: k * 0.19, y: 0.62, z: -0.29 }
    const a = k === side ? pair : { x: k * 0.48, y: 1.05 - 0.15 * landing, z: -0.19 }
    return Object.fromEntries(
      ['x', 'y', 'z'].map((axis) => [axis, a[axis] * contact + out[axis] * (1 - contact)]),
    )
  })
  return {
    x,
    y,
    z,
    yaw: Math.PI + side * Math.PI * turn,
    reach: 1,
    holds,
    clasp: { side, point: pair, weight: contact },
    feet,
    stride,
    motion: weight ? 'walk' : 'idle',
    walkWeight: weight,
    lean: 0.12 + (i % 2 ? 0 : 0.03) - 0.07 * sit,
    crouch: 0.045 + 0.17 * smoothStep(age, 6.9, 1.15) + (0.917 - 0.555 / scale - 0.215) * sit,
  }
}

export function cargoDialogue(s, slot) {
  if (!s.evacuated || s.truckParked) return false
  const t = s.parking
  const start = slot ? 0.41 : 0.12
  const duration = s.flood ? 14 : 4
  if (t < start || t > start + 0.235) return false
  return [s.time - (t - start) * duration, '', slot ? 'Oui. Je tiens la poignée.' : 'Ça va, de ton côté ?']
}

// Les passagers regardent leur voisin puis saisissent la poignée du banc
// à la décélération. Ils attendent l'arrêt complet et le signal du chauffeur.
function ridingPose(s, i, scale) {
  const side = (i < 2 ? -1 : 1) * (i % 2 ? -1 : 1)
  const t = s.parking
  const braking = s.truckParked ? 0 : smoothStep(t, 0.49, 0.24) * (1 - smoothStep(t, 0.96, 0.04))
  const talking = cargoDialogue(s, i % 2)
  const attention = smoothStep(t, 0.07, 0.12) * (1 - smoothStep(t, 0.53, 0.14))
  const stop = s.truckParked && s.truckSpeed === 0 && Number.isFinite(s.stopTime) ? s.time - s.stopTime : 0
  const stand = smoothStep(stop, 0.78 + (i % 2 ? 0 : 0.6), 1.42)
  const grip = Math.max(braking, smoothStep(t, 0.7, 0.18)) * (1 - stand)
  const sway = Math.sin(s.truckDistance * 0.92) * Math.min(1, s.truckSpeed * 0.35)
  const seat = 0.917 - 0.555 / scale
  const holds = [-1, 1].map((k) => ({
    x: k * (0.19 + 0.145 * grip),
    y: 0.62 + 0.25 * grip,
    z: -0.29 + 0.02 * grip,
  }))
  return {
    x: side * 0.68,
    y: 1.35,
    z: -1.98 - 0.51 * stand,
    yaw: side * 0.28 * attention,
    motion: 'idle',
    talking,
    crouch: seat + (0.196 - seat) * stand - 0.007 * sway,
    lean: 0.06 + 0.08 * stand - 0.11 * braking + 0.025 * sway,
    reach: 1 - stand,
    holds,
    brace: grip,
    stand,
    feet: [-1, 1].map((k) => ({ offset: -0.37 * (1 - stand) + 0.08 * k * stand, height: 0 })),
  }
}

// Au refuge le plateau s’ouvre, les deux personnes rejoignent la rampe dans
// le sens de la descente. À la jonction du sol le repère devient celui du
// monde. Une seule horloge, même pendant une reprise de partie.
export const unloadTime = 10.4
export const refugeSite = (point) => ({ x: point.x - 15.15, z: point.z - 50 })
export function landingTime(s) {
  return Number.isFinite(s.gateTime) && s.truckParked && s.truckSpeed === 0 ? s.time - s.gateTime : -1
}

export function pairedWalk(side, y = 1.035, weight = 1) {
  const point = { x: -side * (ramp.side - 0.026), y, z: -0.137 }
  const out = { x: side * 0.47, y, z: -0.15 }
  return {
    clasp: { side: -side, point, weight },
    reach: weight,
    holds: [-1, 1].map((k) => (k === side ? out : point)),
  }
}

function descent(s, i) {
  const side = (i < 2 ? -1 : 1) * (i % 2 ? -1 : 1)
  const age = landingTime(s)
  const t = Math.min(1, Math.max(0, (age - 1.6) / (unloadTime - 1.6)))
  const u = (t < 0.1 ? 5 * t * t : t > 0.9 ? 0.9 - 5 * (1 - t) ** 2 : t - 0.05) / 0.9
  const stride = (ramp.start - 2.49) * u
  const back = 2.49 + stride
  const height = rampHeight(back)
  const weight = smoothStep(t, 0, 0.07) * (1 - smoothStep(t, 0.91, 0.09))
  const pair = smoothStep(t, 0.01, 0.13)
  const canopy = 1 - smoothStep(t, 0.11, 0.15)
  const feet = walkingFeet(stride, stride / 0.405).map((foot) => {
    const offset = (foot.offset * weight * 0.405) / 0.62
    const h = rampHeight(back - offset)
    const slope = h > 0 && h < ramp.deck ? Math.atan2(ramp.deck, ramp.start - ramp.end) : 0
    return { offset, height: h - height + foot.height * weight, roll: (foot.roll + slope) * weight }
  })
  return {
    x: side * (0.68 - (0.68 - ramp.side) * pair),
    y: height,
    z: -back,
    yaw: 0,
    stride,
    feet,
    motion: weight ? 'walk' : 'idle',
    walkWeight: weight,
    stand: 1,
    crouch: 0.045 + 0.151 * canopy,
    lean: 0.12 + 0.02 * canopy,
    ...pairedWalk(side, 1.035 - 0.15 * canopy, pair),
  }
}
