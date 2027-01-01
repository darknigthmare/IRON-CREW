import { terrainFor } from './terrain.js'
import { lockSite } from './relief.js'
import { say } from './mission-flow.js'

// Variante en peloton au départ de l'Écluse. Le camion de la mission solo
// est remplacé par le char de transport A. Les deux équipages voient le
// même niveau d'eau et la même séquence de pose, validés par le serveur.
export function beginRelief(match) {
  const t = terrainFor('delta')
  const [site, stop] = t.route
  for (const { state: s } of [match.A, match.B]) {
    const lead = s.platoon.team === 'A'
    const x = site.x + (lead ? 6 : -6),
      z = site.z + 15
    const here = { ...site, task: 'crossing' }
    Object.assign(s, {
      x,
      z,
      y: t.height(x, z),
      visit: '0',
      goal: here,
      route: [here, { ...stop }],
      targets: [],
      branch: false,
      weather: 'rain',
      hold: true,
      floodExercise: true,
      flood: true,
      water: 0,
      duty: lead ? 'transport' : 'beacons',
      sampled: false,
      transportReady: false,
      stakes: 0,
      stage: 0,
      radio: [],
      messageId: 0,
      objective: lead ? 'Sonder le sol et déposer le relais' : 'Poser les deux feux de balisage',
    })
    say(
      s,
      'radio',
      lead
        ? 'A, sondez le piquet jaune puis déposez le relais au socle bleu.'
        : 'B, préparez les deux feux sur les socles blancs après le sondage.',
    )
  }
}

const site = () => lockSite()
export function reliefTask(s) {
  if (!s.floodExercise || s.stage !== 0) return
  if (s.duty === 'transport') {
    if (!s.sampled) return { ...site().mud, text: 'Sonder le piquet jaune' }
    if (!s.transportReady) return { ...site().cargo, text: 'Déposer le relais sur le socle bleu' }
  } else if (s.sampled && s.stakes < 2)
    return { ...site().marks[s.stakes], text: 'Installer le feu ' + (s.stakes + 1) + ' sur le socle blanc' }
}

function complete(s) {
  if (s.duty === 'beacons') s.stakes++
  else if (!s.sampled) s.sampled = true
  else s.transportReady = true
}

export function reliefWork(s, walker) {
  if (!s.floodExercise || s.stage !== 0) return false
  const p = reliefTask(s)
  if (p && Math.hypot(p.x - walker.x, p.z - walker.z) <= 1.75) {
    complete(s)
    walker.inspectUntil = s.time + 1.5
    walker.serviceKey = 'radio'
    walker.yaw = walker.heading = Math.atan2(p.x - walker.x, walker.z - p.z)
  } else say(s, 'radio', p ? 'Approchez-vous du poste. ' + p.text + '.' : 'Attendez le reste de l’équipe.')
  return true
}

export function reliefBrief(s) {
  if (s.stage)
    return 'Les deux feux sont allumés. A rejoint les Docks par la route principale. B ferme la marche.'
  const p = reliefTask(s)
  if (p) return p.text + ' · à pied avec E puis R.'
  if (s.duty === 'beacons' && !s.sampled) return 'Attendez le sondage du char A au piquet jaune.'
  return 'Remontez à bord et attendez la fin des préparatifs de l’autre équipage.'
}

export function stepRelief(match, dt) {
  const rooms = [match.A, match.B]
  const [a, b] = rooms.map((r) => r.state)
  if (!a.floodExercise || a.phase !== 'playing') return
  function both(text) {
    for (const s of [a, b]) say(s, 'radio', text)
  }
  for (const { state: s, crew } of rooms) {
    if (crew.size) {
      s.vacantAt = null
      s.hadCrew = true
    } else {
      s.vacantAt ??= s.time
      // Ne pas voler l'action d'un équipage encore en train de rejoindre.
      const grace = s.hadCrew ? 8 : 45
      if (s.time - s.vacantAt >= grace && reliefTask(s) && s.time >= (s.nextWork ?? 0)) {
        complete(s)
        s.nextWork = s.time + 9
        both('Équipe de relève au travail sur le char ' + s.platoon.team + '.')
      }
    }
    s.water = Math.min(24, s.water + dt)
  }
  if (a.sampled !== b.sampled) both('Sondage reçu. La digue est fermée. B, posez les deux feux.')
  if (a.transportReady !== b.transportReady) both('A, relais installé.')
  if (a.stakes !== b.stakes) both(b.stakes === 1 ? 'B, premier feu allumé.' : 'B, balisage terminé.')
  b.sampled = a.sampled
  b.transportReady = a.transportReady
  a.stakes = b.stakes
  if (!a.stage) {
    if (
      a.stakes === 2 &&
      a.transportReady &&
      rooms.every(
        ({ state: s }) =>
          !Object.keys(s.walkers).length &&
          !Object.keys(s.access?.crossings ?? {}).length &&
          !s.departure?.blocked,
      )
    ) {
      for (const s of [a, b]) {
        s.stage = 1
        s.goal = s.route[1]
        s.visit = '1'
        s.arrived = false
        s.hold = false
        s.checkRoad = 0
        s.releaseAt = s.time + (s === a ? 1 : 8)
      }
      both('Écluse dégagée. Char A en tête, rejoignez les Docks par le pont principal.')
    }
  } else if (a.arrived && Math.abs(a.speed) < 0.2 && Math.hypot(a.x - a.goal.x, a.z - a.goal.z) < 26) {
    for (const s of [a, b]) {
      s.phase = 'won'
      s.outcome = 'Relais établi. Les deux feux sont restés allumés jusqu’à l’arrivée du transport aux Docks.'
    }
  }
  for (const s of [a, b]) s.objective = reliefBrief(s)
}
