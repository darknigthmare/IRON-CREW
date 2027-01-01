// Les positions et les règles proviennent exclusivement du simulateur.
// L'éditeur transmet un itinéraire par indices, jamais du code ou des coordonnées.
import { height, route, targets, trainingGoal } from './terrain.js'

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

export function validateCustom(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return null
  const { sites, task, count, minutes, incident, returnHome } = config
  if (
    !Array.isArray(sites) ||
    sites.length < 1 ||
    sites.length > route.length ||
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

const stop = (index, task, count = 0, fault = null) => ({ ...route[index], task, count, fault })
const base = () => ({ ...trainingGoal, label: 'Retour à la base', task: 'return', count: 0 })

export function getRoute(operation = 'iris', custom = DEFAULT_CUSTOM) {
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
    const c = validateCustom(custom)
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
export function makeTargets(operation, stops) {
  if (operation === 'iris') return targets.map((t) => ({ ...t, active: true }))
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
  for (const [i, t] of s.targets.entries()) {
    if (!t.active || !t.speed || t.down) continue
    t.x = t.origin + 8 * Math.sin(s.time * t.speed + i * 1.65)
    t.y = height(t.x, t.z)
  }
}
