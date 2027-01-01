import { rolesFor } from './crew-roles.js'

const markers = ['Casque', 'Botte gauche', 'Botte droite']
const message = 'Relevé incompatible. Vérifiez le véhicule et la fréquence du fichier JSONL.'

// Les positions sont en mètres dans le repère du char. Ne conserver ni les
// textes ni les champs étrangers du relevé ouvert hors ligne.
export function readReference(source, vehicle, fps) {
  const reference = new Map()
  for (const line of source.trim().split(/\n/)) {
    const { frame, seconds, role, vehicle: id, landmarks } = JSON.parse(line)
    const key = role + ':' + frame
    if (
      id !== vehicle ||
      !rolesFor(vehicle).includes(role) ||
      reference.has(key) ||
      !Number.isInteger(frame) ||
      frame < 0 ||
      !Number.isFinite(seconds) ||
      Math.abs(frame / fps - seconds) > 1e-8
    )
      throw new Error(message)
    const points = {}
    for (const name of markers) {
      const p = landmarks?.[name]
      if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) throw new Error(message)
      points[name] = p
    }
    reference.set(key, points)
  }
  return reference
}

export function markerDelta(reference, role, frame, landmarks) {
  const prior = reference.get(role + ':' + frame)
  if (!prior || !landmarks) return null
  const difference = {}
  for (const name of markers) {
    const delta = Math.hypot(...landmarks[name].map((v, j) => v - prior[name][j])) * 1000
    if (delta > 5 + 1e-8) difference[name] = Number(delta.toFixed(2))
  }
  return difference
}
