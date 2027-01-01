// Décisions déterministes, calculées sur l'horloge de la simulation. Les seules
// données requises pour reprendre une tâche voyagent dans l'état de la partie.
import { rolesFor } from './crew-roles.js'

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

// Conserver la voie engagée jusqu'à la jonction suivante, même si le chef
// change son choix en cours de route. Un pilote peut s'engager de lui-même.
function within(branch, z) {
  return branch && z <= branch.start && z >= branch.end
}

export function routeX(s, terrain, z) {
  const { branch } = terrain
  const secondary = within(branch, s.z) ? s.branchActive : s.branch
  return secondary && within(branch, z) ? branch.xAt(z) : terrain.roadX(z)
}

export function followRoad(s, terrain, previousZ, input) {
  const { branch, roadX } = terrain
  if (!within(branch, s.z)) {
    s.branchActive = false
    return
  }
  if (!within(branch, previousZ)) s.branchActive = s.branch
  if (input) {
    const difference = Math.abs(s.x - roadX(s.z)) - Math.abs(s.x - branch.xAt(s.z))
    // Deux mètres d'hystérésis évitent une alternance au point de jonction.
    if (Math.abs(difference) > 2) s.branchActive = difference > 0
  }
}

export function switchRoad(s, terrain, say) {
  const { branch } = terrain
  if (!branch) return
  s.branch = !s.branch
  const road = s.branch ? branch.name : 'route principale'
  say(s, 'commander', 'Prochaine bifurcation, suivez l’itinéraire « ' + road + ' ».')
}

// Le navigateur prévient le pilote qui s'éloigne durablement de la halte.
// Ignorer les corrections à faible vitesse et les demi-tours brefs.
export function guideDriver(s, inputs, say) {
  const dx = s.goal.x - s.x
  const dz = s.goal.z - s.z
  if (
    !inputs.commander &&
    inputs.driver &&
    s.mode === 'mission' &&
    !s.incident &&
    s.speed > 3 &&
    Math.hypot(dx, dz) > 60 &&
    dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw) < 0
  ) {
    if (!s.offCourseSince) s.offCourseSince = s.time
    if (s.time - s.offCourseSince >= 3 && s.time >= (s.nextGuidance ?? 0)) {
      const direction =
        Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'à l’est' : 'à l’ouest') : dz > 0 ? 'au sud' : 'au nord'
      say(s, 'commander', 'On s’éloigne. Prochaine halte ' + direction + ', ' + s.goal.label + '.')
      s.nextGuidance = s.time + 18
    }
  } else if (s.offCourseSince) s.offCourseSince = 0
}

// Allure de l'exercice en m/s. Le chef sorti de l'écoutille et une route
// mouillée limitent l'allure même si l'ordre de marche normale est donné.
export function pace(s) {
  if (s.slow) return 6
  if (s.hatchOpen || s.hatch > 0.1) return 9
  return s.weather === 'rain' ? 15 : 16
}

export function prepareRound(s) {
  if (!s.ammo || s.incident || s.carried) return ''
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

function assignment(s, role) {
  if (s.phase !== 'playing') return 'wait'
  if (role === 'loader' && s.loading) return 'load'
  if (role === 'driver' && (s.incident || s.brake || s.hold) && Math.abs(s.speed) >= 0.5) return 'brake'
  if (s.incident) {
    if (s.drill) return 'wait'
    if (s.repairer === role) return s.repair ? 'repair' : 'assist'
    return role === 'commander' ? 'radio' : 'wait'
  }
  switch (role) {
    case 'driver':
      if (s.hold || s.time < 1.2 || (s.arrived && !s.obstructed)) return 'wait'
      if (s.detour?.length || s.obstructed) return 'detour'
      if (s.brake || Math.hypot(s.goal.x - s.x, s.goal.z - s.z) < 30) return 'brake'
      return 'drive'
    case 'loader':
      return s.carried ? 'carry' : 'wait'
    case 'gunner':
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
    const task = inputs[role] ? undefined : assignment(s, role)
    if (current[role]?.task === task) continue
    if (current === s.crewAI) current = { ...current }
    if (task) current[role] = { task, since: s.time }
    else delete current[role]
  }
  s.crewAI = current
}
