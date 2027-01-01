import { OPERATIONS, CUSTOM, validateCustom } from './missions.js'
import { ROLES, createSim } from './sim.js'

export const liveries = { olive: 'Olive', sable: 'Sable', ardoise: 'Ardoise' }
export const operationFor = (id) =>
  OPERATIONS.find((op) => op.id === id) || (id === 'custom' ? CUSTOM : OPERATIONS[0])
export const freshLog = () => ({
  wins: 0,
  best: 0,
  distance: 0,
  tours: {},
  seats: {},
  history: [],
  badges: [],
})
export const completed = (log) => OPERATIONS.filter((op) => log.tours[op.id]).length
export const nextMission = (log) => OPERATIONS.find((op) => !log.tours[op.id])
export const ranks = ['Élève', 'Équipier', 'Spécialiste', 'Vétéran']
export const rankOf = (log) => ranks[Math.min(completed(log), ranks.length - 1)]
export const badges = {
  sansFaute: ['Tir de précision', 'Réussir une opération sans manquer un seul disque.'],
  sauveteur: ['Secouriste', 'Évacuer l’équipage d’Iris.'],
  depannage: ['Mécanicien', 'Terminer une opération après une réparation.'],
  pluie: ['Sous l’orage', 'Terminer une opération sous la pluie.'],
  polyvalent: ['Polyvalent', 'Se qualifier aux quatre postes.'],
  collectif: ['Esprit de corps', 'Réussir avec au moins un coéquipier en réseau.'],
}
export function record(log, run) {
  const { s, duty, runId, cooperated } = run
  if (s.mode !== 'mission' || s.phase === 'playing' || log.history.some((h) => h.id === runId)) return []
  const won = s.phase === 'won'
  const role = ROLES.reduce((a, b) => ((duty[b] || 0) > (duty[a] || 0) ? b : a), run.role)
  const id = s.operation || 'iris'
  log.history.unshift({
    id: runId,
    op: id,
    role,
    won,
    weather: s.weather,
    duration: s.time,
    distance: s.distance,
    hits: s.hits,
    shots: s.shots,
  })
  log.history.length = Math.min(24, log.history.length)
  log.distance += s.distance
  if (!won || id === 'custom' || s.duel) return []
  log.wins++
  if (id === 'iris') log.best = Math.min(log.best || Infinity, s.time)
  const tour = (log.tours[id] ||= { best: s.time, wins: 0 })
  tour.best = Math.min(tour.best, s.time)
  tour.wins++
  log.seats[role] = (log.seats[role] || 0) + 1
  const awards = {
    sansFaute: s.hits > 0 && s.hits === s.shots,
    sauveteur: id === 'iris' && s.rescued,
    depannage: s.repairs > 0,
    pluie: s.weather === 'rain',
    polyvalent: ROLES.every((r) => log.seats[r]),
    collectif: cooperated,
  }
  const earned = Object.keys(awards).filter((b) => awards[b] && !log.badges.includes(b))
  log.badges.push(...earned)
  return earned
}

// Merge new fields into earlier saves, preserving the actual elapsed time,
// target poses and incident status. Never resume a malformed route.
export function readCheckpoint(value) {
  const s = value?.s
  if (!ROLES.includes(value?.role) || s?.mode !== 'mission' || s.phase !== 'playing') return
  const op = s.operation || 'iris'
  if (operationFor(op).id !== op || (op === 'custom' && !validateCustom(s.custom))) return
  if (s.livery && !Object.hasOwn(liveries, s.livery)) return
  if (
    (s.vehicle && !['belier', 'belierA'].includes(s.vehicle)) ||
    (s.vehicle === 'belierA' && value.role === 'loader')
  )
    return
  const initial = createSim('mission', s.weather, s)
  if (
    !Number.isInteger(s.stage) ||
    !initial.route[s.stage] ||
    !Array.isArray(s.targets) ||
    !Array.isArray(s.radio) ||
    ![s.time, s.x, s.z, s.speed, s.yaw].every(Number.isFinite)
  )
    return
  if (s.targets.length !== initial.targets.length) return
  const restored = {
    ...initial,
    ...s,
    route: initial.route,
    goal: initial.route[s.stage],
    deadline: initial.deadline,
  }
  if (!s.systems) {
    restored.targets = s.targets.map((t) => ({ ...t, active: true }))
    restored.serviced = s.stage === 2 && !!(s.incident || s.repair || s.rescued)
    if (s.incident) {
      restored.fault = 'tracks'
      restored.systems.tracks = 0.42
      restored.faultTime = s.time
    }
  }
  return { ...value, s: restored }
}
