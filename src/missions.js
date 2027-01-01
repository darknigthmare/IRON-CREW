// Les positions et les règles proviennent exclusivement du simulateur.
// L'éditeur transmet un itinéraire par indices, jamais du code ou des coordonnées.
import { terrainFor, isMapId } from './terrain.js'
import { cornichePoint } from './veille-site.js'

// Variante spéciale solo. L’ordre de progression de la campagne reste inchangé.
export const VEILLE = {
  id: 'veille',
  title: 'Les Feux du col',
  weather: 'night',
  minutes: 16,
  brief:
    'Au Col Blanc, descendez avec E. Donnez une lampe à chaque agent sous le feu orange avec R. Remontez. Le chef ouvre sa trappe avec F, centre le double feu vert aux jumelles avec V et confirme avec Espace. Marquez l’arrêt au portique, puis rejoignez La Mine.',
}

export const OPERATIONS = [
  {
    id: 'iris',
    title: 'Opération Iris',
    minutes: 12,
    weather: 'clear',
    brief:
      'Rétablissez le contact au Belvédère, validez les cibles de la Carrière et ramenez l’équipage du convoi Iris au poste de secours.',
  },
  {
    id: 'echo',
    title: 'Relais Écho',
    minutes: 18,
    weather: 'rain',
    brief:
      'Rétablissez le relais radio sous la pluie. À chaque reconnaissance, ouvrez la trappe pendant quatre secondes puis confirmez par radio. Interceptez les cibles mobiles et ramenez le registre à la base.',
  },
  {
    id: 'bastion',
    title: 'Bastion',
    minutes: 12,
    weather: 'dusk',
    brief:
      'Protégez le convoi au crépuscule. À la Carrière puis au convoi, validez deux vagues de cibles en 75 secondes. Décidez du sort des chenilles et évacuez l’équipe.',
  },
  {
    id: 'traversee',
    title: 'La Traversée',
    minutes: 25,
    weather: 'clear',
    brief:
      'Ouvrez la route du Nord. Reconnaissez le passage, restaurez la liaison et gagnez le dernier poste.',
  },
  {
    id: 'endurance',
    title: 'Longue Veille',
    minutes: 65,
    weather: 'rain',
    brief: 'Rejoignez le poste avancé, ravitaillez le char et rentrez à la base après les exercices de nuit.',
  },
  {
    id: 'escorte',
    title: 'Convoi Aurore',
    minutes: 24,
    weather: 'dusk',
    brief: 'Guidez Aurore au dépôt, sans perdre le camion de liaison.',
  },
]
export const CUSTOM = {
  id: 'custom',
  title: 'Exercice libre',
  minutes: 12,
  weather: 'clear',
  brief: 'Suivez le parcours programmé et validez les cibles à chaque halte.',
}
export const DEFAULT_CUSTOM = {
  sites: [0, 1, 2],
  task: 'moving',
  count: 3,
  minutes: 12,
  incident: true,
  returnHome: true,
}
export const LIVERIES = ['olive', 'sable', 'ardoise']
export const DEFENSE_SECONDS = 75
export const INTERVENTION_MINUTES = 40

export function missionBrief(operation, mapId = 'orne', weather) {
  if (operation === 'veille') return VEILLE.brief
  const mission = OPERATIONS.find((item) => item.id === operation) ?? CUSTOM
  if (operation === 'escorte') {
    const { route } = terrainFor(mapId)
    return `Ouvrez la route jusqu’à « ${route[5].label} ». Gardez le camion à moins de 125 m et attendez-le à chaque halte. Deux livraisons à confirmer par radio. Le conducteur peut contrôler l’arrière avec V.`
  }
  if (operation === 'traversee' || operation === 'endurance') {
    const { route, branches } = terrainFor(mapId)
    if (operation === 'traversee')
      return `Rejoignez « ${route[7].label} ». Relevez les positions, défendez « ${route[5].label} » et prenez la voie « ${branches[3].name} » pour épargner les chenilles.`
    return `Aller-retour jusqu’à « ${route[7].label} ». Faites le plein de munitions à « ${route[5].label} », rétablissez la radio et protégez le retour à la base. Croisière IA à 29 km/h.`
  }
  if (operation === 'echo' && weather && weather !== 'rain')
    return mission.brief.replace(' sous la pluie', '')
  if (operation === 'echo' && mapId === 'cimes') return mission.brief.replace('la pluie', 'la neige')
  const brief = weather && weather !== 'dusk' ? mission.brief.replace(' au crépuscule', '') : mission.brief
  if (mapId === 'orne' || !['iris', 'bastion'].includes(operation)) return brief
  const [first, second, third, fourth] = terrainFor(mapId).route.map((site) => '« ' + site.label + ' »')
  if (operation === 'iris')
    return `Confirmez la liaison à la halte ${first}, validez les disques à ${second} puis ramenez l’équipage de ${third} à ${fourth}.`
  return `Protégez le convoi${!weather || weather === 'dusk' ? ' au crépuscule' : ''}. À ${second} puis à ${third}, validez deux vagues de cibles en 75 secondes. Décidez du sort des chenilles et évacuez l’équipe vers ${fourth}.`
}

// Abscisses curvilignes à pas métrique. Une table par secteur utilisé.
// Les deux routes ont le même point de départ. Le tracé bis est confondu
// avec la route principale dans les zones où les voies se rejoignent.
const distances = new WeakMap()
export function mileage(t, z, bis) {
  let index = distances.get(t)
  const { minZ, maxZ } = t.bounds
  if (!index) {
    index = [t.roadX, t.alternateX].map((xAt) => {
      const row = new Float64Array(maxZ - minZ + 1)
      let previous = xAt(maxZ)
      for (let i = 1; i < row.length; i++) {
        const x = xAt(maxZ - i)
        row[i] = row[i - 1] + Math.hypot(1, x - previous)
        previous = x
      }
      return row
    })
    distances.set(t, index)
  }
  const row = index[bis ? 1 : 0]
  const at = Math.min(row.length - 1, Math.max(0, maxZ - z))
  const i = Math.floor(at)
  return row[i] + (row[Math.ceil(at)] - row[i]) * (at - i)
}
function length(t, from, to, bis) {
  return Math.abs(mileage(t, from, bis) - mileage(t, to, bis))
}

export function remainingMetres(s) {
  const t = terrainFor(s.mapId)
  const fork = t.branchAt(s.z)
  const exit = fork ? Math.max(fork.end, Math.min(fork.start, s.goal.z)) : s.z
  const road = length(t, s.z, exit, s.branchActive) + length(t, exit, s.goal.z, s.branch)
  return Math.max(road, Math.hypot(s.x - s.goal.x, s.z - s.goal.z))
}

export function routeMetres(stops, mapId = 'orne', alternate = undefined, startZ) {
  const t = terrainFor(mapId)
  let distance = 0
  let from = startZ ?? t.garage.z
  for (const { z } of stops) {
    distance +=
      alternate === undefined
        ? Math.max(length(t, from, z, false), length(t, from, z, true))
        : length(t, from, z, alternate)
    from = z
  }
  return distance
}

// Le détour se décide en jeu. Le délai est fixé avant le départ d'après
// la plus longue liaison à chaque étape, à 11 m/s de moyenne sur le parcours.
export function customMinutes(custom, mapId = 'orne', stops = getRoute('custom', custom, mapId)) {
  return Math.max(custom.minutes, Math.ceil(routeMetres(stops, mapId) / (60 * 11)))
}

export function validateCustom(config, mapId = 'orne') {
  if (!config || typeof config !== 'object' || Array.isArray(config) || !isMapId(mapId)) return null
  const { route } = terrainFor(mapId)
  const { sites, task, count, minutes, incident, returnHome } = config
  if (
    !Array.isArray(sites) ||
    sites.length < 1 ||
    sites.length > 4 ||
    ![...sites].every((i) => Number.isInteger(i) && i >= 0 && i < route.length) ||
    new Set(sites).size !== sites.length ||
    !['fixed', 'moving', 'defense', 'recon'].includes(task) ||
    ![2, 3, 4].includes(count) ||
    ![8, 12, 18, 25].includes(minutes) ||
    typeof incident !== 'boolean' ||
    typeof returnHome !== 'boolean'
  )
    return null
  return { sites: [...sites], task, count, minutes, incident, returnHome }
}

export function getRoute(operation = 'iris', custom = DEFAULT_CUSTOM, mapId = 'orne', interventions = false) {
  const { route, trainingGoal } = terrainFor(mapId)
  const stop = (index, task, count = 0, fault = null) => ({ ...route[index], task, count, fault })
  const base = () => ({ ...trainingGoal, label: 'Retour à la base', task: 'return', count: 0 })
  if (operation === 'veille') {
    const terrain = terrainFor(mapId)
    return [stop(0, 'lamps'), cornichePoint(terrain), stop(1, 'relais')]
  }
  if (operation === 'escorte' && interventions) {
    const { garage } = terrainFor(mapId)
    return [
      { ...trainingGoal, task: 'truck', count: 0 },
      stop(0, 'crossing'),
      stop(1, 'semaphore'),
      stop(4, 'evacuation'),
      stop(3, 'hitch'),
      { ...garage, z: garage.z + 7, label: 'Hangar', task: 'hangar', count: 0 },
    ]
  }
  if (operation === 'escorte')
    return [
      stop(0, 'recon'),
      stop(1, 'moving', 3),
      stop(2, 'delivery'),
      stop(3, 'fixed', 2, 'tracks'),
      stop(4, 'defense', 4),
      stop(5, 'delivery'),
    ]
  if (operation === 'traversee')
    return [
      stop(1, 'recon'),
      stop(3, 'moving', 2),
      stop(4, 'recon', 2),
      stop(5, 'defense', 4),
      stop(6, 'recon', 0, 'tracks'),
      stop(7, 'fixed', 3),
    ]
  if (operation === 'endurance')
    return [
      stop(0, 'recon'),
      stop(2, 'moving', 3),
      stop(4, 'defense', 5),
      stop(5, 'supply'),
      stop(6, 'fixed', 3),
      stop(7, 'recon', 3, 'radio'),
      stop(6, 'moving', 3),
      stop(5, 'recon'),
      stop(4, 'defense', 4),
      stop(3, 'moving', 3),
      stop(1, 'recon'),
      base(),
    ]
  if (operation === 'echo')
    return [
      stop(0, 'recon'),
      stop(1, 'moving', 3),
      stop(2, 'recon', 3, 'radio'),
      stop(3, 'recon'),
      stop(1, 'moving', 2),
      base(),
    ]
  if (operation === 'bastion')
    return [stop(0, 'moving', 2), stop(1, 'defense', 4, 'tracks'), stop(2, 'defense', 5), stop(3, 'evac')]
  if (operation === 'custom') {
    const c = validateCustom(custom, mapId)
    if (!c) return []
    const service = Math.floor(c.sites.length / 2)
    const stops = c.sites.map((site, i) =>
      stop(site, c.task, c.count, c.incident && i === service ? 'engine' : null),
    )
    if (c.returnHome) stops.push(base())
    return stops
  }
  return [stop(0, 'signal'), stop(1, 'fixed', 2), stop(2, 'rescue', 3, 'tracks'), stop(3, 'evac')]
}

// Le parcours de tir est implanté dans les couloirs dégagés au nord de
// chaque halte. Les vagues réutilisent la piste, sans disques superposés.
export function makeTargets(operation, stops, mapId = 'orne') {
  if (operation === 'iris') return terrainFor(mapId).targets.map((t) => ({ ...t, active: true }))
  return stops.flatMap(({ x, z, count, task }, stage) => {
    const split = task === 'defense' ? Math.ceil(count / 2) : count
    return Array.from({ length: count }, (_, i) => {
      const wave = i < split ? 1 : 2
      const group = wave === 1 ? split : count - split
      const offset = ((i % split) - (group - 1) / 2) * (group === 2 ? 46 : 26)
      return {
        x: x + offset,
        z: z - 90 - ((stage + i) % 4) * 12,
        stage,
        wave,
        active: false,
        facing: 0,
        origin: x + offset,
        speed: task === 'moving' || task === 'defense' ? (wave === 2 ? 0.82 : 0.54) : 0,
      }
    })
  })
}

export function animateTargets(s) {
  const { height } = terrainFor(s.mapId)
  for (const [i, t] of s.targets.entries()) {
    if (!t.active || !t.speed || t.down) continue
    t.x = t.origin + 8 * Math.sin(s.time * t.speed + i * 1.65)
    t.y = height(t.x, t.z)
  }
}
