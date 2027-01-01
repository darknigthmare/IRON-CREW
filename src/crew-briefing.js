import { opticalContact, observationText, roadReport, markerPost, sightAngles } from './pathfinder.js'
import { rolesFor } from './crew-roles.js'
import { stations as station, stationIssue, tickCabin, seesPoint, sights, note } from './cabin.js'

const has = (input, key) => input?.actions?.includes(key)
const requested = (inputs, key) =>
  inputs.commander ? has(inputs.commander, key) : Object.values(inputs).some((input) => has(input, key))

// Le journal radio reste chronologique. Les appels urgents interrompent la
// lecture ordinaire. Une ancienne annonce ne reprend jamais après la coupure.
export function currentLine(s) {
  if (s.silentDrill?.active) return
  const last = s.radio.at(-1)
  const cutoff = s.silentDrill?.lastMuted
  if (last?.id <= cutoff) return
  const alert = s.urgent?.id <= cutoff ? null : s.urgent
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
    let issue = stationIssue(s, role, inputs[role])
    if (!issue && s.cabinCall?.seats[role]?.confirmed === false) issue = 'réponse attendue'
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
  tickCabin(s, inputs, ask)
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
  if (order && !reasons && s.cabinCall) s.cabinCall = null
  const pending = !!(s.departure?.blocked || order)
  if (s.cabinCall && pending) s.cabinCall.requireOrder = true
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
    if (s.cabinCall?.seats[row.role]?.confirmed !== false) say(s, row.role, row.text + '.')
    roll.next = s.time + 1.4
  }
}

// Le dernier contact sert au guidage. Le carnet conserve les repères précédents.
export function seesMarker(s, terrain, look = 0) {
  return seesPoint(s, terrain, s.goal, look)
}

export function markerText(s) {
  const m = s.marker
  if (!m || m.stage !== s.stage || m.label !== s.goal.label) return 'Fanion non repéré.'
  if (m.visible) return 'Fanion en vue • ' + m.label
  const age = Math.max(0, Math.floor(s.time - m.seen))
  return 'Dernière vue de ' + m.label + ' il y a ' + age + ' s. Nouvelle observation demandée.'
}

function observe(s, inputs, say, terrain) {
  const request =
    has(inputs.driver, 'askScout') &&
    !inputs.driver.outside &&
    !s.walkers?.driver &&
    s.micFault?.role !== 'driver' &&
    !s.silentDrill?.active &&
    s.time >= (s.scoutReady ?? 0)
  const ask = requested(inputs, 'observeMarker') && !s.silentDrill?.active
  const shot = has(inputs.commander, 'recordSight')
  if (request) {
    s.scoutReady = s.time + 3
    if (inputs.commander) say(s, 'driver', 'Pisteur, donne-moi un repère.')
  }
  if (!request && !shot && !ask && s.nextLook > s.time) return
  s.nextLook = s.time + 0.5
  const old = s.marker?.stage === s.stage && s.marker.label === s.goal.label ? s.marker : null
  const available = !s.walkers?.commander && !inputs.commander?.outside && !s.access?.crossings?.commander
  const look = inputs.commander?.look ?? inputs.commander?.binoculars?.yaw ?? 0
  const glass = inputs.commander?.binoculars
  const contact = available && glass ? opticalContact(s, terrain, glass) : null
  const visible =
    available && (glass ? contact?.kind === 'sign' && contact.z === s.goal.z : seesMarker(s, terrain, look))
  if (contact && (ask || shot)) {
    note(s, 'commander', inputs.commander.observer, contact, contact.kind, contact.label)
  }
  if (available && !glass && (visible || s.interventions))
    sights(s, terrain, 'commander', inputs.commander?.observer, look, visible)
  if (visible) s.marker = { seen: s.time, stage: s.stage, label: s.goal.label, visible: true }
  else if (old?.visible) s.marker = { ...old, visible: false }
  else if (!old) s.marker = null
  if (request && !inputs.commander && available) {
    const point = markerPost(terrain, s.goal)
    const target = sightAngles(s, point)
    // L'IA cherche le panneau dans le secteur avant de la tourelle.
    const seen =
      Math.abs(target.yaw) < 1.14 &&
      Math.abs(target.pitch) < 0.72 &&
      opticalContact(s, terrain, { ...target, zoom: 4 })
    if (seen) note(s, 'commander', null, seen, seen.kind, seen.label)
    s.scoutLook = { until: s.time + 2.8, yaw: seen ? target.yaw : 0, pitch: seen ? target.pitch : 0 }
    const report = (seen ? observationText(seen) + ' ' : '') + roadReport(s, terrain)
    if (s.time >= (s.urgent?.until ?? 0)) priorityCall(s, say, 'commander', report, 2.8)
    else say(s, 'commander', report)
  } else if (ask && available)
    say(
      s,
      'commander',
      glass
        ? contact
          ? observationText(contact)
          : 'Rien de sûr dans mes jumelles. Je continue à chercher.'
        : markerText(s),
    )
  else if (
    !inputs.commander &&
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
