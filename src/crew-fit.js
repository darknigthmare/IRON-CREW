// Unité métrique. Les tailles de tête sont déjà intégrées aux GLB propres
// à chacun. Seuls le patron commun de tenue et ses membres sont étalonnés.
import { PROFILES } from './crew-profiles.js'
import { seats } from './seats.js'

export const bodyScale = (role) => PROFILES[role].eyes / 1.64
export const soleDepth = 0.0635

// Appuis des bottes dans le repère des yeux. Les cale-pieds du panier sont
// à deux hauteurs différentes. La pose de fin de descente sert aussi à bord.
export function restingFoot(role, k, standing = 0) {
  const scale = bodyScale(role)
  if (role === 'driver') return { x: 0.14 * k, y: -0.931, z: -0.712, yaw: 0, roll: 0.04 }
  const pad = role === 'gunner' ? 1.21 : role === 'loader' ? 1.16 : 1.79
  const y = pad + soleDepth * scale - seats[role].y
  if (role === 'commander')
    return {
      x: (0.139 + 0.054 * standing) * k,
      y: y + (2.073 - 1.79 - 0.715) * standing,
      z: -0.371 + 0.473 * standing,
      yaw: 0,
      roll: 0,
    }
  const inward = role === 'gunner' ? -1 : 1
  return { x: 0.139 * k + inward * 0.12, y, z: -0.106, yaw: -inward * 0.96, roll: 0 }
}

// Bras gauche de la console du pilote. Le socle pivote sur sa platine
// latérale pour dégager le genou, avant que la main ne reprenne le levier.
export function consoleArc(fold) {
  const theta = 1.465 * fold
  return { theta, x: 0.352 * (Math.cos(theta) - 1), z: -0.352 * Math.sin(theta) }
}
