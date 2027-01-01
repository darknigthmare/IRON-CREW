// Le camion de liaison emprunte la voie du véhicule de tête, y compris si
// le chef a déjà commandé un autre itinéraire pour la fourche suivante.
// Un déport latéral permet le stationnement d'Aurore après l'évacuation.
import { terrainFor } from './terrain.js'
import { mileage } from './missions.js'

const smooth = (p) => p * p * (3 - 2 * p)
const sideStep = (p) => Math.min(1, (72 * smooth(p)) / 16)
export const escorted = (s) => s.operation === 'escorte'
const lane = (s, terrain, z) => {
  const b = terrain.branchAt(z)
  return b && s.truckLanes & (1 << terrain.branches.indexOf(b)) ? terrain.alternateX : terrain.roadX
}

// Au hangar, Aurore traverse le parvis une fois le conducteur en marche.
// En relecture, son trajet dépend de l'horloge de la séquence, comme les roues.
export function truckTravel(s) {
  if (!s.guide?.traffic) return s.truckDistance
  return Math.min(36, Math.max(0, s.time - (s.guide.start ?? s.time)) * 4.5)
}

export function truckPose(s, terrain = terrainFor(s.mapId)) {
  if (s.guide?.traffic) return { x: truckTravel(s) - 18, z: 802.5, yaw: Math.PI / 2 }
  if (!escorted(s) || !s.dispatched) return null
  const z = s.truckZ
  const xAt = lane(s, terrain, z)
  const x = xAt(z) + (s.truckOffset || 0)
  const dx = xAt(z - 1) - xAt(z + 1)
  const u = sideStep(s.parking)
  const turn =
    s.evacuated && !s.truckParked
      ? s.flood
        ? Math.atan(-3 * u * (1 - u))
        : -0.65 * Math.sin(Math.PI * s.parking)
      : 0
  return { x, z, yaw: Math.atan2(dx, 2) + turn }
}

export function truckContact(s, terrain, x, z, radius) {
  if (!s.guide?.traffic && (!s.dispatched || Math.abs(z - s.truckZ) > 4 + radius)) return false
  const truck = truckPose(s, terrain)
  if (!truck) return false
  const dx = x - truck.x,
    dz = z - truck.z,
    sin = Math.sin(truck.yaw),
    cos = Math.cos(truck.yaw)
  const a = Math.max(0, Math.abs(dx * cos + dz * sin) - 1.4)
  const b = Math.max(0, Math.abs(dz * cos - dx * sin) - 3.4)
  return a * a + b * b <= radius * radius
}

export function convoyReady(s) {
  return s.truckParked || (s.dispatched && s.truckZ - s.goal.z <= 64 && s.truckGap < 56 && s.truckSpeed < 0.6)
}

export function convoyLabel(s) {
  if (s.truckFault) return 'Camion en panne'
  if (s.truckParked && s.flood && !s.refugeDone)
    return (
      s.evacuated +
      (s.refugeJoined
        ? ' en route vers le refuge'
        : s.gateTime != null
          ? ' à la rampe'
          : ' à bord, camion arrêté')
    )
  if (s.truckParked) return s.evacuated + ' à l’abri'
  if (!s.dispatched) return 'Départ du camion après 30 m'
  if (s.arrived && convoyReady(s)) return 'Camion regroupé'
  return 'Camion à ' + Math.round(s.truckGap) + ' m · ' + Math.round(s.truckSpeed * 3.6) + ' km/h'
}

export function advanceConvoy(s, terrain, dt, say) {
  // Dégager l'axe avant le demi-tour du Bélier. Aurore reste physiquement
  // au refuge avec ses passagers, même lors d'un retour sur les lieux.
  if (s.evacuated) {
    if (!s.truckParked) {
      const current = s.truckOffset
      // Trois secondes sont désormais réservées à l'installation dans
      // la caisse. Conserver la cadence des anciennes manœuvres en cours.
      const duration = s.flood ? 14 : s.seating === 3 ? 4 : 7
      const next = Math.min(1, s.parking + dt / duration)
      s.truckOffset = -8 * smooth(s.flood ? sideStep(next) : next)
      const dz = s.flood ? 72 * (smooth(next) - smooth(s.parking)) : (next - s.parking) * 14
      const travel = Math.hypot(dz, s.truckOffset - current)
      s.truckDistance += travel
      s.truckZ -= dz
      s.truckSpeed = travel / dt
      if (s.flood) {
        if (s.parking < 0.12 && next >= 0.12) say(s, 'radio', 'Sous la bâche · Ça va, de ton côté ?')
        if (s.parking < 0.41 && next >= 0.41) say(s, 'radio', 'Sous la bâche · Oui. Je tiens la poignée.')
      }
      s.parking = next
      if (next === 1) {
        s.stopTime = s.time
        if (s.flood) say(s, 'radio', 'Ici Aurore. Frein serré, vous pouvez vous lever.')
        s.truckParked = true
        s.truckSpeed = 0
      }
    }
    const p = truckPose(s, terrain)
    s.truckGap = Math.hypot(s.x - p.x, s.z - p.z)
    return
  }
  if (s.truckFault) {
    s.truckSpeed = 0
    const p = truckPose(s, terrain)
    s.truckGap = Math.hypot(s.x - p.x, s.z - p.z)
    return
  }
  if (!s.dispatched) {
    if (s.z > terrain.garage.z - 30) return
    s.dispatched = true
    say(s, 'radio', 'Ici Aurore. Je quitte le hangar. On se regroupe à chaque fanion.')
  }
  const b = terrain.branchAt(Math.max(s.z, s.goal.z))
  if (b && s.truckZ > b.start) {
    const bit = 1 << terrain.branches.indexOf(b)
    const secondary =
      s.interventions && s.crossing && b === terrain.branches[0] ? s.crossing === 'digue' : s.branchActive
    if (secondary) s.truckLanes |= bit
    else s.truckLanes &= ~bit
  }
  const z = s.truckZ
  const alt = lane(s, terrain, z) === terrain.alternateX
  const m = (at) => mileage(terrain, at, alt)
  const start = m(z)
  // Vitesse en mètres le long du ruban routier. Le régulateur maintient
  // 22 m de séparation même dans les lacets serrés et pendant les arrêts.
  // Un conducteur qui rate le fanion doit pouvoir revenir chercher le
  // camion. Celui-ci attend en amont tant que la halte reste à valider.
  const room = Math.max(0, m(Math.max(s.z, s.goal.z)) - start - 22)
  const maxSpeed = s.weather === 'rain' ? 10 : 12
  const desired = Math.min(maxSpeed, Math.sqrt(6 * room), room * 1.8)
  const speed = Math.max(s.truckSpeed - 4 * dt, Math.min(desired, s.truckSpeed + 2.35 * dt))
  const travel = Math.min(room, speed * dt)
  if (travel > 0) {
    // Inversion locale de la table métrique, interpolée au franchissement
    // d'une graduation. La dérivée en Z est toujours au moins égale à 1.
    const edge = Math.floor(z - 1e-8)
    const first = m(edge) - start
    const next =
      travel <= first ? z - ((z - edge) * travel) / first : edge - (travel - first) / (m(edge - 1) - m(edge))
    s.truckZ = next
    s.truckDistance += travel
  }
  s.truckSpeed = travel / dt
  const p = truckPose(s, terrain)
  s.truckGap = Math.hypot(s.x - p.x, s.z - p.z)
  if (s.truckGap > 125 && !s.separated) {
    s.separated = true
    s.breaks++
    say(s, 'radio', 'Aurore décroche. Ralentissez et attendez le camion à la prochaine halte.')
  } else if (s.separated && s.truckGap < 55) {
    s.separated = false
    say(s, 'radio', 'Aurore de retour dans la colonne.')
  }
}

export function convoyState(terrain) {
  return {
    dispatched: false,
    truckZ: terrain.garage.z,
    truckSpeed: 0,
    truckDistance: 0,
    truckGap: 0,
    truckLanes: 0,
    separated: false,
    breaks: 0,
    deliveries: 0,
  }
}
