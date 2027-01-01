import { rolesFor } from './crew-roles.js'

const station = { driver: 'Conduite', gunner: 'Tireur', loader: 'Chargeur', commander: 'Chef' }
const has = (input, key) => input?.actions?.includes(key)
const requested = (inputs, key) =>
  inputs.commander ? has(inputs.commander, key) : Object.values(inputs).some((input) => has(input, key))

// Le journal radio reste chronologique. Les appels urgents interrompent la
// lecture ordinaire. Une ancienne annonce ne reprend jamais après la coupure.
export function currentLine(s) {
  const last = s.radio.at(-1)
  const alert = s.urgent
  if (!alert || last?.id === alert.id) return last
  if (s.time < alert.until) return alert
  if (last && last.time < alert.until) return undefined
  return last
}

export function priorityCall(s, say, role, text, seconds = 2.3) {
  say(s, role, text)
  const line = s.radio.at(-1)
  if (line?.text === text) s.urgent = { ...line, until: s.time + seconds }
}

export function readiness(s, inputs = {}) {
  return rolesFor(s.vehicle).map((role) => {
    let issue
    if (s.walkers?.[role] || inputs[role]?.outside) issue = 'à pied'
    else if (role === 'commander' && (s.hatchOpen || s.hatch > 0.02)) issue = 'trappe ouverte'
    else if (role === 'gunner' && s.truckFault && s.inspectorTime > 0) issue = 'inspection du camion'
    else if (role === 'loader' && s.loading > 0) issue = 'chargement en cours'
    else if (role === 'driver' && s.incident) issue = 'intervention en cours'
    return { role, ready: !issue, text: station[role] + ' • ' + (issue || 'prêt') }
  })
}

export function handoff(s, role, say) {
  const detail = {
    driver: s.hold
      ? 'À l’arrêt sur ordre du chef.'
      : s.yielding
        ? 'Passage occupé devant nous.'
        : 'En route vers ' + s.goal.label + '.',
    loader: s.loading
      ? s.carried + ' en cours de chargement, ' + Math.floor(100 * s.loading) + ' %. Le cycle continue.'
      : s.carried
        ? s.carried + ' en main. Chargement en attente.'
        : s.round
          ? s.round + ' en place.'
          : 'Mains libres, chargement à faire.',
    gunner: s.obstructed
      ? 'Vue masquée. Demandez un recentrage.'
      : s.marked >= 0
        ? 'Disque désigné, suivi en cours.'
        : 'Aucun disque désigné.',
    commander: s.incident
      ? 'Intervention en cours.'
      : s.hold
        ? 'Halte ordonnée.'
        : 'Prochaine halte, ' + s.goal.label + '.',
  }[role]
  if (!detail) return
  const text = 'Relève • ' + detail
  s.handoff = { role, text, time: s.time }
  if (!s.urgent || s.time >= s.urgent.until) say(s, role, text)
}

export function crewBriefing(s, inputs, say) {
  const order = requested(inputs, 'order')
  const ask = requested(inputs, 'rollCall')
  if (
    order ||
    ask ||
    requested(inputs, 'branch') ||
    requested(inputs, 'seekPassage') ||
    requested(inputs, 'waitPassage')
  ) {
    const text = order
      ? s.hold
        ? 'Ordre de départ'
        : 'Ordre de halte'
      : ask
        ? 'Appel des postes'
        : requested(inputs, 'branch')
          ? 'Changer d’itinéraire'
          : requested(inputs, 'seekPassage')
            ? 'Chercher un passage'
            : 'Attendre le dégagement'
    s.lastInstruction = { text, time: s.time }
  }
  if (order && !s.hold) {
    s.departure = null
    return
  }
  if (!(ask || order || s.departure?.blocked)) return
  const rows = readiness(s, inputs)
  const reasons = rows
    .filter((row) => !row.ready)
    .map((row) => row.text)
    .join(', ')
  const pending = !!(s.departure?.blocked || order)
  if (s.departure?.blocked && reasons === s.departure.reasons && s.time - s.departure.time < 2) return
  if (ask || order || reasons !== s.departure?.reasons) {
    s.departure = { time: s.time, rows, reasons, blocked: pending && !!reasons, reply: 0, next: s.time + 1.6 }
    if (reasons)
      priorityCall(s, say, 'commander', (pending ? 'Départ suspendu. ' : 'Contrôle. ') + reasons + '.')
    else {
      if (pending && s.urgent?.text.startsWith('Départ suspendu')) s.urgent = null
      if (!order) say(s, 'commander', pending ? 'Équipage prêt. Confirmez le départ.' : 'Appel des postes.')
    }
  }
}

export function crewReport(s, inputs, say, terrain) {
  if (s.phase !== 'playing') return
  observe(s, inputs, say, terrain)
  const roll = s.departure
  if (roll && roll.reply < roll.rows.length && s.time >= roll.next && s.time >= (s.urgent?.until ?? 0)) {
    if (s.time - (s.radio.at(-1)?.time ?? -10) < 0.9) return
    const row = readiness(s, inputs)[roll.reply++]
    say(s, row.role, row.text + '.')
    roll.next = s.time + 1.4
  }
}

// Les fanions sont fixes. Un équipier ne mémorise que son dernier contact
// visuel avec le fanion de l'étape. L'heure est celle de la simulation.
export function seesMarker(s, terrain, look = 0) {
  const dX = s.goal.x - s.x,
    dZ = s.goal.z - s.z
  const d = Math.hypot(dX, dZ)
  if (d > (s.weather === 'rain' ? 320 : s.weather === 'dusk' ? 470 : 720)) return false
  if (d > 6 && Math.cos(Math.atan2(dX, -dZ) - s.yaw - (s.turret ?? 0) - look) < 0.48) return false
  const start = s.y + 2.97 + s.hatch * 0.715
  const end = terrain.height(s.goal.x, s.goal.z) + 2.2
  for (let m = 4; m < d - 2; m += 3) {
    const t = m / d,
      x = s.x + dX * t,
      z = s.z + dZ * t
    if (terrain.height(x, z) > start + (end - start) * t || terrain.blocked(x, z, 0)) return false
  }
  return true
}

export function markerText(s) {
  const m = s.marker
  if (!m || m.stage !== s.stage || m.label !== s.goal.label) return 'Fanion non repéré.'
  if (m.visible) return 'Fanion en vue • ' + m.label
  const age = Math.max(0, Math.floor(s.time - m.seen))
  return 'Dernière vue de ' + m.label + ' il y a ' + age + ' s. Nouvelle observation demandée.'
}

function observe(s, inputs, say, terrain) {
  const ask = requested(inputs, 'observeMarker')
  if (!ask && s.nextLook > s.time) return
  s.nextLook = s.time + 0.5
  const old = s.marker?.stage === s.stage && s.marker.label === s.goal.label ? s.marker : null
  const available = !s.walkers?.commander && !inputs.commander?.outside
  const visible =
    available && seesMarker(s, terrain, inputs.commander?.look ?? inputs.commander?.binoculars?.yaw ?? 0)
  if (visible) s.marker = { seen: s.time, stage: s.stage, label: s.goal.label, visible: true }
  else if (old?.visible) s.marker = { ...old, visible: false }
  else if (!old) s.marker = null
  if (ask) say(s, 'commander', markerText(s))
  else if (
    old?.visible &&
    !visible &&
    available &&
    !s.arrived &&
    !s.incident &&
    s.time - (s.lastLost ?? -60) > 20 &&
    s.time - (s.radio.at(-1)?.time ?? 0) > 3
  ) {
    s.lastLost = s.time
    say(s, 'commander', 'Fanion perdu de vue. Confirmez le repère.')
  }
}
