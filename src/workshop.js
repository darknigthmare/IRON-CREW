import { breakdown } from './mission-flow.js'
export const stations = {
  engine: { label: 'Moteur', location: 'à l’arrière du char' },
  tracks: { label: 'Chenilles', location: 'le long d’une chenille' },
  radio: { label: 'Radio', location: 'devant le char' },
}

// Academy exercise. Standing at the corresponding inspection point gives
// the player access to that subsystem. This stays out of network inputs.
export function nearby(s, walker) {
  if (!walker) return null
  const dx = walker.x - s.x,
    dz = walker.z - s.z
  const x = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw)
  const z = dz * Math.cos(s.yaw) - dx * Math.sin(s.yaw)
  if (Math.abs(x) < 2.5 && Math.abs(z) >= 3.6 && Math.abs(z) < 5.9) return z < 0 ? 'radio' : 'engine'
  if (Math.abs(x) < 4.4 && Math.abs(z) < 3.6) return 'tracks'
  return null
}
export function exercise(s, walker, key) {
  if (
    !Object.hasOwn(stations, key) ||
    s.mode !== 'training' ||
    s.workshop ||
    s.incident ||
    !walker ||
    Math.abs(s.speed) > 0.3
  )
    return false
  s.drill = key
  s.hold = true
  breakdown(s, key)
  return true
}
export function inspection(s, walker) {
  if (s.repair > 0 && s.incident) return s.objective
  const key = nearby(s, walker)
  if (s.workshop) {
    if (key) return stations[key].label + (s.systems[key] < 1 ? ' · R pour réviser.' : ' · révision à jour.')
    const pending = Object.keys(stations).find((k) => s.systems[k] < 1)
    return pending
      ? stations[pending].label + ' · approchez-vous ' + stations[pending].location + '.'
      : 'Révision terminée. Échap pour retrouver le carnet.'
  }
  if (s.drill && s.incident) {
    const target = stations[s.drill]
    return key === s.drill
      ? target.label + ' · lancer la réparation.'
      : 'Contrôle ' + target.label.toLowerCase() + ' · placez-vous ' + target.location + '.'
  }
  if (key) return stations[key].label + ' · état ' + Math.round(s.systems[key] * 100) + ' %.'
  return 'Approchez du blindé pour inspecter les systèmes.'
}
