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
  const age = s.evacuated ? 3 : 12 * s.boarding - 10 - slot * 2 + (s.seating || 0)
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
