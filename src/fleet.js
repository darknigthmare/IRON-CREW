import { rolesFor } from './crew-roles.js'
// Le carnet local suit chaque variante jouable. La coopération, les essais
// et les duels n'importent jamais les réglages mécaniques du joueur.
export const components = ['engine', 'tracks', 'radio']
export function conditionOf(systems) {
  return Object.fromEntries(
    components.map((key) => {
      const v = systems?.[key]
      return [key, Number.isFinite(v) ? Math.min(1, Math.max(key === 'tracks' ? 0.25 : 0.4, v)) : 1]
    }),
  )
}

const nonnegative = (v) => (Number.isFinite(v) && v >= 0 ? v : 0)
export function seatTimes(vehicle, duty) {
  return Object.fromEntries(rolesFor(vehicle).map((role) => [role, nonnegative(duty?.[role])]))
}

export function vehicleRecord(log, vehicle) {
  const prior = log.fleet?.[vehicle]
  return {
    sorties: nonnegative(prior?.sorties),
    wins: nonnegative(prior?.wins),
    distance: nonnegative(prior?.distance),
    services: nonnegative(prior?.services),
    recovered: nonnegative(prior?.recovered),
    repairs: nonnegative(prior?.repairs),
    secondsByRole: seatTimes(vehicle, prior?.secondsByRole),
    lastService: components.includes(prior?.lastService) ? prior.lastService : null,
    systems: conditionOf(prior?.systems),
  }
}

export function registerSortie(log, run, previous) {
  const { s, duty } = run
  const local = !run.code && !s.duel && s.operation !== 'custom'
  if (!local || s.mode !== 'mission') return
  const vehicle = s.vehicle
  const record = vehicleRecord(log, vehicle)
  const replacing = previous?.vehicle === vehicle && previous.local
  const oldDistance = replacing ? nonnegative(previous.distance) : 0
  const oldRepairs = replacing ? nonnegative(previous.repairs) : 0
  if (!replacing) record.sorties++
  if (s.phase === 'won') record.wins++
  if (s.phase === 'won' && s.recovered) record.recovered++
  record.distance = Math.max(0, record.distance - oldDistance) + s.distance
  record.repairs = Math.max(0, record.repairs - oldRepairs) + (s.repairs || 0)
  record.systems = conditionOf(s.systems)
  for (const seat of rolesFor(vehicle)) {
    const delta = nonnegative(duty?.[seat]) - (replacing ? nonnegative(previous.duty?.[seat]) : 0)
    record.secondsByRole[seat] = Math.max(0, record.secondsByRole[seat] + delta)
  }
  ;(log.fleet ??= {})[vehicle] = record
}

export function serviceComponent(log, vehicle, key) {
  if (!rolesFor(vehicle).length || !components.includes(key)) return false
  const record = vehicleRecord(log, vehicle)
  if (record.systems[key] >= 1) return false
  record.systems[key] = 1
  record.services++
  record.lastService = key
  ;(log.fleet ??= {})[vehicle] = record
  return true
}

export function prepareVehicle(log, setup, persistent) {
  if (
    setup.net ||
    (!setup.workshop && (!persistent || setup.mode !== 'mission' || setup.operation === 'custom'))
  )
    return
  return vehicleRecord(log, setup.vehicle).systems
}
