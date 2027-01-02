import { validInterventionSave } from './interventions.js'
import { components, registerSortie, seatTimes, vehicleRecord } from './fleet.js'
import { MAPS, isMapId, terrainFor } from './terrain.js'
import { OPERATIONS, CUSTOM, VEILLE, validateCustom } from './missions.js'
import { ROLES, createSim } from './sim.js'
import { roadState, validRoad } from './road-events.js'
import { validWatch } from './watch-posts.js'

export const liveries = { olive: 'Olive', sable: 'Sable', ardoise: 'Ardoise' }
export const operationFor = (id) =>
  OPERATIONS.find((op) => op.id === id) ||
  (id === 'custom' ? CUSTOM : id === 'veille' ? VEILLE : OPERATIONS[0])
export const freshLog = () => ({
  wins: 0,
  best: 0,
  distance: 0,
  tours: {},
  sectors: {},
  surveys: {},
  seats: {},
  fleet: {},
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
  pluie: ['Intempéries', 'Terminer une opération sous la pluie ou la neige.'],
  eclaireur: ['Éclaireur', 'Consigner neuf relevés sur les terrains d’essai.'],
  veilleur: ['Veilleur', 'Relever les vingt et un repères des trois secteurs.'],
  explorateur: ['Tout-terrain', 'Réussir une opération de campagne sur chacune des trois cartes.'],
  atlas: ['Cartographe', 'Terminer Iris, Écho et Bastion dans les trois secteurs.'],
  escorte: ['En colonne', 'Livrer les deux cargaisons d’Aurore sans rupture de contact.'],
  grandNord: ['Grand Nord', 'Réussir les cinq premières opérations dans chacun des trois secteurs.'],
  polyvalent: ['Polyvalent', 'Se qualifier aux quatre postes.'],
  collectif: ['Esprit de corps', 'Réussir avec au moins un coéquipier en réseau.'],
}
// Réparer les rubriques indépendamment. Un journal tronqué ne doit
// jamais empêcher l'ouverture de la carrière ni effacer les qualifications.
const nonnegative = (v) => Number.isFinite(v) && v >= 0
const toursOf = (obj) =>
  Object.fromEntries(
    OPERATIONS.flatMap(({ id }) => {
      const t = obj?.[id]
      return nonnegative(t?.best) && nonnegative(t?.wins) ? [[id, { best: t.best, wins: t.wins }]] : []
    }),
  )
export function readLog(raw) {
  const log = freshLog()
  if (!raw) return log
  for (const k of ['wins', 'best', 'distance']) if (nonnegative(raw[k])) log[k] = raw[k]
  if (['Iris', 'Atlas'].includes(raw.waitingTeam)) log.waitingTeam = raw.waitingTeam
  log.tours = toursOf(raw.tours)
  if (log.best && !log.tours.iris) log.tours.iris = { best: log.best, wins: log.wins }
  for (const { id } of [...MAPS, { id: 'chaine' }]) {
    const tours = toursOf(raw.sectors?.[id])
    if (Object.keys(tours).length) log.sectors[id] = tours
    const keys = raw.surveys?.[id]
    if (Array.isArray(keys))
      log.surveys[id] = terrainFor(id)
        .survey.map((p) => p.kind)
        .filter((k) => keys.includes(k))
  }
  for (const seat of ROLES) if (nonnegative(raw.seats?.[seat])) log.seats[seat] = raw.seats[seat]
  for (const vehicle of ['belier', 'belierA'])
    if (raw.fleet?.[vehicle]) log.fleet[vehicle] = vehicleRecord(raw, vehicle)
  if (Array.isArray(raw.badges))
    log.badges = [...new Set(raw.badges.filter((b) => typeof b === 'string' && Object.hasOwn(badges, b)))]
  if (Array.isArray(raw.history))
    log.history = raw.history
      .filter(
        (h) =>
          ROLES.includes(h?.role) &&
          typeof h.won === 'boolean' &&
          [h.distance, h.duration, h.hits, h.shots].every(nonnegative) &&
          (h.deliveries === undefined || nonnegative(h.deliveries)),
      )
      .slice(0, 24)
  return log
}

// Tous les temps enregistrés avant la 0.6 proviennent du Val d'Orne.
export function sectorLog(log, mapId) {
  return {
    tours:
      log.sectors?.[mapId] ?? (mapId === 'orne' && !Object.keys(log.sectors || {}).length ? log.tours : {}),
  }
}
export function record(log, run) {
  const { s, duty, runId, cooperated } = run
  if (s.mode !== 'mission' || s.phase === 'playing') return []
  const won = s.phase === 'won'
  // La reprise automatique survit à un échec. La victoire remplace son
  // bilan sans recompter tous les kilomètres déjà parcourus avant la reprise.
  const prior = log.history.findIndex((h) => h.id === runId)
  const previous = log.history[prior]
  if (prior !== -1) {
    if (!won || log.history[prior].won) return []
    log.distance -= log.history[prior].distance
    log.history.splice(prior, 1)
  }
  registerSortie(log, run, previous)
  const role = ROLES.reduce((a, b) => ((duty[b] || 0) > (duty[a] || 0) ? b : a), run.role)
  const id = s.operation || 'iris'
  const mapId = s.mapId ?? 'orne'
  log.history.unshift({
    id: runId,
    vehicle: s.vehicle,
    local: !run.code && !s.duel && s.operation !== 'custom',
    duty: { ...duty },
    repairs: s.repairs ?? 0,
    ...(s.interventions
      ? { interventions: true, evacuated: s.evacuated, recovered: s.recovered }
      : { deliveries: s.deliveries }),
    breaks: s.breaks,
    op: id,
    mapId,
    role,
    won,
    weather: s.departureWeather ?? s.weather,
    duration: s.time,
    distance: s.distance,
    hits: s.hits,
    shots: s.shots,
  })
  log.history.length = Math.min(24, log.history.length)
  log.distance += s.distance
  if (!won || id === 'custom' || s.duel) return []
  if (id === 'veille') {
    log.wins++
    return []
  }
  if (s.interventions) {
    log.waitingTeam = s.waitingTeam
    log.wins++
    return []
  }
  log.sectors ??= {}
  if (!Object.keys(log.sectors).length) log.sectors.orne = structuredClone(log.tours)
  const sector = (log.sectors[mapId] ??= {})
  const local = (sector[id] ??= { best: s.time, wins: 0 })
  local.best = Math.min(local.best, s.time)
  local.wins++
  log.wins++
  if (mapId === 'chaine') return []
  if (id === 'iris') log.best = Math.min(log.best || Infinity, s.time)
  const tour = (log.tours[id] ||= { best: s.time, wins: 0 })
  tour.best = Math.min(tour.best, s.time)
  tour.wins++
  log.seats[role] = (log.seats[role] || 0) + 1
  const awards = {
    sansFaute: s.hits > 0 && s.hits + (s.road?.fired ?? 0) === s.shots,
    sauveteur: id === 'iris' && s.rescued,
    depannage: s.repairs > 0,
    pluie: (s.departureWeather ?? s.weather) === 'rain',
    polyvalent: ROLES.every((r) => log.seats[r]),
    collectif: cooperated,
    explorateur: MAPS.every(({ id }) => completed(sectorLog(log, id)) > 0),
    atlas: MAPS.every(({ id }) => ['iris', 'echo', 'bastion'].every((op) => sectorLog(log, id).tours[op])),
    grandNord: MAPS.every(({ id }) =>
      ['iris', 'echo', 'bastion', 'traversee', 'endurance'].every((op) => sectorLog(log, id).tours[op]),
    ),
    escorte: id === 'escorte' && s.deliveries === 2 && !s.breaks,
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
  if (s.mapId !== undefined && !isMapId(s.mapId)) return
  if (['branch', 'branchActive'].some((k) => s[k] !== undefined && typeof s[k] !== 'boolean')) return
  const op = s.operation === undefined ? 'iris' : s.operation
  if (operationFor(op).id !== op || (op === 'custom' && !validateCustom(s.custom, s.mapId))) return
  if (s.livery !== undefined && (typeof s.livery !== 'string' || !Object.hasOwn(liveries, s.livery))) return
  if (
    (s.vehicle !== undefined && !['belier', 'belierA'].includes(s.vehicle)) ||
    (s.vehicle === 'belierA' && value.role === 'loader')
  )
    return
  if (s.interventions && !validInterventionSave(s)) return
  if (
    s.road !== undefined &&
    !(
      roadState(s.mode, op) &&
      validRoad(s.road, terrainFor(s.mapId)) &&
      validWatch(s.road, terrainFor(s.mapId))
    )
  )
    return
  if (
    op === 'veille' &&
    (s.mapId !== 'cimes' ||
      s.night !== true ||
      s.weather !== 'rain' ||
      ![0, 1, 2, 3].includes(s.lamps) ||
      s.glints !== s.stage ||
      (s.stage > 0 && s.lamps !== 3) ||
      [s.firstLight, s.secondLight].some((time, i) =>
        s.lamps & (1 << i) ? !nonnegative(time) || time > s.time : time !== undefined,
      ))
  )
    return
  if (s.mapId === 'chaine' && op !== 'endurance') return
  if (s.duel || s.platoon || s.workshop || s.drill) return
  const initial = createSim('mission', s.weather, s)
  if (
    !Number.isInteger(s.stage) ||
    !initial.route[s.stage] ||
    !Array.isArray(s.targets) ||
    !Array.isArray(s.radio) ||
    ![s.time, s.x, s.z, s.speed, s.yaw].every(Number.isFinite)
  )
    return
  // Les anciennes versions peuvent omettre des champs. Une valeur
  // présente mais illisible peut bloquer le rendu ou la conduite IA.
  for (const [key, base] of Object.entries(initial)) {
    if (s[key] === undefined) continue
    if (typeof base === 'number' && !Number.isFinite(s[key])) return
    if (typeof base === 'boolean' && typeof s[key] !== 'boolean') return
  }
  if (
    s.time < 0 ||
    s.time > initial.deadline ||
    s.distance < 0 ||
    s.ammo < 0 ||
    (s.weather !== undefined && s.weather !== initial.weather) ||
    (s.systems !== undefined && components.some((k) => !nonnegative(s.systems?.[k]) || s.systems[k] > 1)) ||
    (s.incident && s.systems && (!components.includes(s.fault) || !nonnegative(s.faultTime))) ||
    (s.detour != null &&
      (!Array.isArray(s.detour) || !s.detour.every((p) => Number.isFinite(p?.x) && Number.isFinite(p.z)))) ||
    !s.radio.every((m) => typeof m?.text === 'string' && typeof m.role === 'string') ||
    s.targets.length !== initial.targets.length ||
    !s.targets.every(
      (t, i) =>
        t?.stage === initial.targets[i].stage &&
        [t.x, t.y, t.z].every(Number.isFinite) &&
        typeof t.down === 'boolean' &&
        (t.active === undefined || typeof t.active === 'boolean'),
    )
  )
    return
  if (op === 'escorte') {
    const { bounds, garage } = terrainFor(initial.mapId)
    if (
      !['truckZ', 'truckDistance', 'truckSpeed', 'truckGap', 'deliveries', 'breaks', 'truckLanes'].every(
        (k) => Number.isFinite(s[k]),
      ) ||
      s.truckZ < bounds.minZ ||
      s.truckZ > garage.z ||
      s.truckDistance < 0 ||
      s.truckSpeed < 0 ||
      !Number.isInteger(s.truckLanes) ||
      s.truckLanes < 0 ||
      s.truckLanes > 7 ||
      s.deliveries !== (!s.interventions && s.stage >= 3 ? 1 : 0) ||
      (s.unloading !== undefined && (!nonnegative(s.unloading) || s.unloading > 8))
    )
      return
  }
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
  return { ...value, duty: seatTimes(initial.vehicle, value.duty), s: restored }
}
