// Décisions déterministes, calculées sur l'horloge de la simulation. Les seules
// données requises pour reprendre une tâche voyagent dans l'état de la partie.
import { visibleBend } from './pathfinder.js'
import { gaze } from './crew-profiles.js'
import { rolesFor } from './crew-roles.js'
import { remainingMetres } from './missions.js'
import { roadTarget } from './road-events.js'
import { placeAhead } from './places.js'

export const CREW_TASKS = {
  wait: 'En attente',
  drive: 'En route',
  brake: 'Freinage',
  detour: 'Contournement',
  observe: 'En observation',
  scan: 'Relevé en cours',
  radio: 'À la radio',
  track: 'Suivi du disque',
  blocked: 'Vue masquée',
  carry: 'Obus en main',
  load: 'Chargement',
  repair: 'Réparation',
  assist: 'Assistance',
}

const specialities = {
  engine: ['driver', 'loader', 'gunner', 'commander'],
  tracks: ['loader', 'driver', 'gunner', 'commander'],
  radio: ['commander', 'gunner', 'driver', 'loader'],
}

export function mechanic(s, inputs) {
  if (!s.incident || s.drill) return
  const available = rolesFor(s.vehicle)
  return specialities[s.fault]?.find(
    (r) => !inputs[r] && available.includes(r) && !(r === 'loader' && s.loading),
  )
}

// Laisser au chef le temps de choisir entre la remise en état et le départ
// au ralenti. Un exercice à pied n'est jamais terminé par un coéquipier.
export const interventionDelay = (s) => (s.canBypass ? 25 : 8)

function releaseOrders(s, inputs) {
  if (!inputs.commander || inputs.driver) s.slow = false
  if (!inputs.commander || inputs.gunner) s.holdFire = false
}

export function crewOrders(s, inputs, say) {
  releaseOrders(s, inputs)
  const actions = inputs.commander?.actions
  if (!actions?.length) return
  if (!inputs.driver && (actions.includes('slow') || actions.includes('resume'))) {
    const slow = actions.includes('slow')
    if (s.slow !== slow) say(s, 'driver', slow ? 'Reçu, allure réduite.' : 'Reçu, allure normale.')
    s.slow = slow
  }
  if (!inputs.gunner && (actions.includes('holdFire') || actions.includes('freeFire'))) {
    const hold = actions.includes('holdFire')
    if (s.holdFire !== hold) say(s, 'gunner', hold ? 'Tir suspendu. Je garde le visuel.' : 'Tir autorisé.')
    s.holdFire = hold
  }
}

// Une intervention du chef humain transfère aussi la commande de la trappe.
// En cas d'interruption le chef IA ne rabat que celle qu'il a lui-même ouverte.
export function watchHatch(s, inputs) {
  if (inputs.commander) s.aiHatch = false
  if (s.aiHatch && (s.incident || !s.arrived || s.scanned)) {
    s.hatchOpen = false
    s.aiHatch = false
  }
}

// Le choix du chef vaut pour les prochaines fourches. La voie engagée reste
// prioritaire jusqu'à la jonction, même si le pilote change en pleine courbe.
function within(branch, z) {
  return z <= branch.start && z >= branch.end
}

export function routeX(s, terrain, z) {
  const branch = terrain.branchAt(z)
  if (branch && (within(branch, s.z) ? s.branchActive : s.branch)) return branch.xAt(z)
  return terrain.roadX(z)
}

export function followRoad(s, terrain, previousZ, input) {
  const branch = terrain.branchAt(s.z)
  if (!branch) {
    s.branchActive = false
    return
  }
  if (!within(branch, previousZ)) s.branchActive = s.branch
  if (input) {
    const difference = Math.abs(s.x - terrain.roadX(s.z)) - Math.abs(s.x - branch.xAt(s.z))
    // Deux mètres d'hystérésis évitent une alternance au point de jonction.
    if (Math.abs(difference) > 2) s.branchActive = difference > 0
  }
}

// Les étapes de l'éditeur peuvent sauter des haltes, faire demi-tour ou
// s'arrêter juste avant une fourche. Chercher dans l'ordre des visites.
export function nextBranch(s, terrain) {
  let from = s.z
  for (let i = s.stage; i < s.route.length; i++) {
    const to = s.route[i].z
    let nearest
    for (const b of terrain.branches) {
      if (from > b.start && to <= b.end && (!nearest || b.start > nearest.start)) nearest = b
      if (from < b.end && to >= b.start && (!nearest || b.end < nearest.end)) nearest = b
    }
    if (nearest) return nearest
    from = to
  }
}

export function switchRoad(s, terrain, say) {
  if (s.operation === 'veille') {
    say(s, 'radio', 'La relève demande la corniche ouest. Gardez la voie balisée.')
    return
  }
  const branch = nextBranch(s, terrain)
  if (
    s.interventions &&
    s.crossing &&
    (branch === terrain.branches[0] || terrain.branchAt(s.z) === terrain.branches[0])
  ) {
    say(s, 'radio', 'Le passage reste réservé à la colonne. Suivez la voie autorisée.')
    return
  }
  s.branch = !s.branch
  const road = s.branch ? (branch?.name ?? 'voies secondaires') : 'route principale'
  say(
    s,
    'commander',
    branch
      ? 'Prochaine bifurcation, suivez l’itinéraire « ' + road + ' ».'
      : 'Préférence • ' + road + '. Aucune autre bifurcation prévue.',
  )
}

// Repères annoncés à l’interphone. Le même pilote peut parcourir plusieurs
// fois la même fourche dans un sens ou dans l'autre au cours d'une sortie.
function navigation(s, terrain, inputs, say) {
  if (inputs.driver && inputs.commander) return
  if (s.distance < (s.navCheck ?? 0)) return
  s.navCheck = s.distance + 8
  const role = inputs.commander ? 'driver' : 'commander'
  const north = s.goal.z < s.z
  const fork = nextBranch(s, terrain)
  if (fork && (north ? s.goal.z <= fork.end : s.goal.z >= fork.start)) {
    const entrance = north ? fork.start : fork.end
    const key = s.stage + '/' + entrance
    if (s.navFork !== key && Math.hypot(s.z - entrance, s.x - terrain.roadX(entrance)) < 110) {
      const mid = (fork.start + fork.end) / 2
      const east = fork.xAt(mid) > terrain.roadX(mid)
      const side = north === east ? 'à droite' : 'à gauche'
      const direction = s.branch ? side + ' • ' + fork.name : 'restez sur la route principale'
      s.navFork = key
      say(s, role, 'À la fourche, ' + direction + '.')
      return
    }
  }
  if (
    inputs.driver &&
    !inputs.commander &&
    !s.silentDrill?.active &&
    !s.walkers?.commander &&
    !s.access?.crossings?.commander &&
    s.time >= (s.nextBend ?? 0) &&
    s.time - (s.radio.at(-1)?.time ?? -10) > 4 &&
    nearRoad(s, terrain, routeX(s, terrain, s.z))
  ) {
    const warning = visibleBend(s, terrain, (z) => routeX(s, terrain, z))
    if (warning) {
      say(s, 'commander', warning)
      s.nextBend = s.time + 9
      return
    }
  }
  // Un lieu-dit situe l'équipage mieux qu'une distance seule.
  const place = placeAhead(s, terrain.places)
  if (place && s.place !== place.id && s.time - (s.radio.at(-1)?.time ?? -10) > 3) {
    s.place = place.id
    const error = Math.atan2(place.x - s.x, s.z - place.z) - s.yaw
    const side = Math.sin(error) > 0 ? 'à droite' : 'à gauche'
    const name = place.spoken[0].toUpperCase() + place.spoken.slice(1)
    const km = (remainingMetres(s) / 1000).toFixed(1).replace('.', ',')
    say(s, role, name + ', ' + side + '. Encore ' + km + ' km jusqu’à « ' + s.goal.label + ' ».')
    s.navStage = s.stage
    s.navReport = s.distance + 1000
    return
  }
  // Différer le premier appel après un changement d’objectif et éviter
  // de recalculer la longueur du trajet à chaque pas de simulation.
  if (s.navStage !== s.stage) {
    s.navStage = s.stage
    s.navReport = s.distance + 510
  }
  if (s.distance < s.navReport || Math.abs(s.z - s.goal.z) < 280) return
  s.navReport = s.distance + 1000
  const km = (remainingMetres(s) / 1000).toFixed(1).replace('.', ',')
  say(s, role, s.goal.label + ' • encore ' + km + ' km par la route.')
}

// Près de la chaussée, contrôler la progression selon la tangente locale.
// Viser directement une halte derrière un lacet donnerait le mauvais cap.
function nearRoad(s, terrain, x) {
  return Math.abs(s.goal.z - s.z) > 16 && Math.abs(s.x - x) < 15 * terrain.roadScale(s.z, s.branchActive)
}

export function wrongWay(s, terrain) {
  const x = routeX(s, terrain, s.z)
  const near = nearRoad(s, terrain, x)
  const dz = s.goal.z - s.z
  const aheadZ = near ? Math.sign(dz) * 16 : dz
  const aheadX = near ? routeX(s, terrain, s.z + aheadZ) - x : s.goal.x - s.x
  return aheadX * Math.sin(s.yaw) - aheadZ * Math.cos(s.yaw) < 0
}

export function guideDriver(s, inputs, say, terrain) {
  const dx = s.goal.x - s.x
  const dz = s.goal.z - s.z
  if ((s.mode !== 'mission' && !s.visit) || s.incident || s.speed <= 3 || Math.hypot(dx, dz) <= 60) {
    if (s.offCourseSince) s.offCourseSince = 0
    return
  }
  if (inputs.driver && (s.walkers?.commander || s.access?.crossings?.commander || s.silentDrill?.active))
    return
  if (!inputs.commander && inputs.driver && wrongWay(s, terrain)) {
    if (!s.offCourseSince) s.offCourseSince = s.time
    if (s.time - s.offCourseSince >= 3 && s.time >= (s.nextGuidance ?? 0)) {
      const alongRoad = nearRoad(s, terrain, routeX(s, terrain, s.z)) || Math.abs(dz) >= Math.abs(dx)
      const direction = alongRoad ? (dz > 0 ? 'au sud' : 'au nord') : dx > 0 ? 'à l’est' : 'à l’ouest'
      say(s, 'commander', 'On s’éloigne. Prochaine halte ' + direction + ', ' + s.goal.label + '.')
      s.nextGuidance = s.time + 18
    }
    return
  }
  if (s.offCourseSince) s.offCourseSince = 0
  navigation(s, terrain, inputs, say)
}

// Trois cordes de huit mètres en Z donnent deux estimations de la courbure
// devant le char. La charge latérale admise est réduite sous les intempéries.
export function bendSpeed(s, terrain) {
  const dz = Math.sign(s.goal.z - s.z) * 8
  if (!dz) return 16
  const x = routeX(s, terrain, s.z)
  let dx = routeX(s, terrain, s.z + dz) - x
  let length = Math.hypot(dx, dz)
  let curvature = 0
  let previous = x + dx
  for (let i = 2; i <= 3; i++) {
    const next = routeX(s, terrain, s.z + i * dz)
    const across = next - previous
    const span = Math.hypot(across, dz)
    const chord = Math.hypot(across + dx, 2 * dz)
    curvature = Math.max(curvature, (2 * Math.abs((dx - across) * dz)) / (length * span * chord))
    dx = across
    length = span
    previous = next
  }
  const lateral = s.weather !== 'rain' ? 4 : s.mapId === 'cimes' ? 2.7 : 3.3
  return Math.min(16, Math.sqrt(lateral / curvature))
}

// Allure de l'exercice en m/s. Le chef sorti de l'écoutille et une route
// mouillée limitent l'allure même si l'ordre de marche normale est donné.
export function pace(s) {
  if (s.slow) return 6
  if (s.truckParked) return s.towing ? 14 : 12
  if (s.operation === 'endurance') return 8
  if (s.operation === 'escorte')
    return Math.min(
      s.hatchOpen ? 9 : 12,
      Math.max(4, (s.weather === 'rain' ? 11 : 13) - Math.max(0, s.truckGap - 38) * 0.18),
    )
  if (s.hatchOpen || s.hatch > 0.1) return 9
  return s.weather === 'rain' ? 15 : 16
}

export function prepareRound(s) {
  if (!s.ammo || s.incident || s.carried) return ''
  if (roadTarget(s)?.marked) return s.round === 'HE' ? '' : 'HE'
  const target = s.targets[s.marked]
  // Préparer le coup suivant dès la désignation si la série continue.
  // Une seule munition est réservée, même lors d'une relève du chargeur.
  if (
    s.round &&
    (!target || !s.targets.some((t) => t !== target && t.active !== false && t.stage === s.stage && !t.down))
  )
    return ''
  return target?.speed ? 'HE' : 'AP'
}

export function tracking(s) {
  const trunk = roadTarget(s)
  if (trunk?.marked && !s.incident && Math.abs(s.speed) < 0.5) return trunk
  const target = s.targets[s.marked]
  if (
    !s.incident &&
    s.arrived &&
    Math.abs(s.speed) < 0.5 &&
    target &&
    target.active !== false &&
    !target.down &&
    target.stage === s.stage
  )
    return target
}

// La marche autour du char est signalée par le poste local en solo et par
// la liste des équipiers à pied de la simulation partagée en coopération.
export function crewOutside(s, inputs) {
  return rolesFor(s.vehicle).some((role) => inputs[role]?.outside || s.walkers?.[role])
}

function assignment(s, role, inputs) {
  if (s.phase !== 'playing') return 'wait'
  if (role === 'loader' && s.loading) return 'load'
  if (role === 'driver' && (s.incident || s.brake || s.hold) && Math.abs(s.speed) >= 0.5) return 'brake'
  if (s.incident) {
    if (s.drill) return 'wait'
    if (s.repairer === role) return s.repair ? 'repair' : 'assist'
    return role === 'commander' ? 'radio' : 'wait'
  }
  if (s.truckFault && role === 'gunner') return s.truckDuty === 'ai' ? 'repair' : 'observe'
  switch (role) {
    case 'driver':
      if (s.yielding || s.clearance) return Math.abs(s.speed) < 0.5 ? 'wait' : 'brake'
      if (s.bridgeWait) return 'detour'
      if (s.hold || s.time < 1.2 || (s.arrived && !s.obstructed)) return 'wait'
      if (s.detour?.length || s.obstructed) return 'detour'
      if (s.brake || Math.hypot(s.goal.x - s.x, s.goal.z - s.z) < 30) return 'brake'
      return 'drive'
    case 'loader':
      return s.carried ? 'carry' : 'wait'
    case 'gunner':
      if (crewOutside(s, inputs)) return 'wait'
      if (s.obstructed) return 'blocked'
      return tracking(s) ? 'track' : 'observe'
    case 'commander':
      if (s.arrived && s.goal.task === 'recon' && !s.scanned) return 'scan'
      return s.radio.at(-1)?.role === role && s.time - s.radio.at(-1).time < 1.6 ? 'radio' : 'observe'
  }
}

// Nouveau dictionnaire uniquement lors d'une transition. L'enregistreur peut
// conserver les anciennes intentions sans copier tout l'équipage à 10 Hz.
export function syncCrew(s, inputs) {
  releaseOrders(s, inputs)
  let current = s.crewAI ?? {}
  for (const role of rolesFor(s.vehicle)) {
    const task = inputs[role] ? undefined : assignment(s, role, inputs)
    if (current[role]?.task === task) continue
    if (current === s.crewAI) current = { ...current }
    if (task) {
      // Enregistrer seulement les deux angles de départ. Le regard continue
      // sa course lors d'un nouvel ordre, sans dépendre de la cadence écran.
      const from = gaze(s, role, 0.32 * (s.steering ?? 0))
      current[role] = { task, since: s.time, from }
    } else delete current[role]
  }
  s.crewAI = current
}
