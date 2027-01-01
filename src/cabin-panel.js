import { terrainFor } from './terrain.js'
import { cabinAction, maxPoints, maxStrokes, stations } from './cabin.js'
import { rolesFor } from './crew-roles.js'
import { readiness } from './crew-briefing.js'
import { PROFILES } from './crew-profiles.js'
import { bindSketch } from './map.js'

const safe = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const clock = (t) => [Math.floor(t / 60), Math.floor(t % 60)].map((n) => String(n).padStart(2, '0')).join(':')
const control = (key, label) => '<button type="button" data-cabin="' + key + '">' + label + '</button>'
const canOrder = ({ role, crew }) => role === 'commander' || !crew?.commander
const signalTexts = {
  running: 'En mouvement, levez la main avec G.',
  braking: 'Main levée. Attendez l’arrêt.',
  stopped: 'À l’arrêt, envoyez le voyant vert avec G.',
  green: 'Voyant vert. Reprenez la marche.',
  complete: 'Communication rétablie.',
  cancelled: 'Exercice interrompu.',
}

function send(session, action, options = {}) {
  if (session.outside) return session.notify('Retournez à votre poste pour utiliser le pupitre.')
  const { s, role } = session
  const msg = { type: 'cabin', action, ...options }
  if (session.code) {
    if (!session.send(msg)) return session.notify('Liaison interrompue. Réessayez après la reconnexion.')
  } else {
    const error = cabinAction(s, role, msg, { [role]: PROFILES[role].name })
    if (error) return session.notify(error)
  }
  session.audio?.click()
}

export function cabinKey(session, key) {
  if (key !== 'Y' && key !== 'G') return false
  const { s, role } = session
  const handover = role === 'driver' && s.cabinCall?.seats[role]?.confirmed !== false
  if (key === 'G') send(session, s.micFault ? 'relayHand' : 'signal')
  else if (role === 'commander' && !s.cabinCall) session.actions.push('rollCall')
  else if (handover && s.wheel?.phase === 'offered') send(session, 'accept')
  else if (handover && s.wheel?.phase === 'accepted') send(session, 'take')
  else send(session, 'confirm')
  return true
}

function roll(session) {
  const { s, crew, role } = session
  const call = s.cabinCall
  if (!call)
    return '<small>I · Appel des postes. Chaque équipier confirme sa présence avec Y sur son pupitre.</small>'
  const items = rolesFor(s.vehicle)
    .map((r) => {
      const seat = call.seats[r]
      const lit = seat.lit
      const name = role === r ? 'Vous' : crew?.[r] || 'IA'
      const title = lit ? 'Présent' : seat.confirmed ? 'Occupé' : 'Sans réponse'
      return (
        '<div class="cabin-seat"><i class="' +
        (lit ? 'lit' : '') +
        '"></i><span>' +
        stations[r] +
        ' · ' +
        safe(name) +
        '</span><b>' +
        title +
        '</b>' +
        (canOrder(session) && crew?.[r] && role !== r ? control('recall:' + r, 'Rappeler') : '') +
        '</div>'
      )
    })
    .join('')
  return (
    '<h4>Appel · ' +
    clock(call.at) +
    '</h4>' +
    items +
    (call.seats[role]?.confirmed === false ? control('confirm', 'Y · Confirmer ma présence') : '')
  )
}

function wheel(session) {
  const { s, role, crew } = session
  if (s.guide) return '<small>Libérez le guide avant de préparer une relève de conduite.</small>'
  const w = s.wheel
  const driver = role === 'driver'
  const pilot = driver || crew?.driver
  const auto = !pilot || (w && w.phase !== 'manual')
  let status = auto ? 'Pilote IA' : driver ? 'Vous avez les leviers.' : 'Le conducteur a les leviers.'
  let controls = ''
  if (w?.phase === 'offered') {
    status = 'Relève proposée. Le pilote IA garde les commandes.'
    if (driver) controls = control('accept', 'Y · Accepter') + control('decline', 'Refuser')
    else if (!pilot) status += ' Rejoignez la conduite avec 1.'
  } else if (w?.phase === 'accepted') {
    status = 'Accord reçu. Revenez au neutre puis déplacez un levier, ou confirmez avec Y.'
    if (driver) controls = control('take', 'Y · Prendre les leviers') + control('decline', 'Renoncer')
  } else if (auto) {
    if (w?.reason === 'declined') status += ' · Relève refusée'
    if (w?.reason === 'expired') status += ' · Délai de relève écoulé'
    if (canOrder(session)) controls = control('offer', 'Proposer la conduite')
  } else if (driver) controls = control('release', 'Confier les leviers au pilote IA')
  else if (canOrder(session)) status += ' Demandez-lui d’activer le pilote IA pour préparer un relais.'
  return '<h4>Relève de conduite</h4><small>' + status + '</small>' + controls
}

function silence(session) {
  const { s } = session
  if (s.mode !== 'training') return ''
  const d = s.silentDrill
  let text =
    'Roulez, levez la main pour l’arrêt, puis signalez la reprise au voyant. L’interphone sera coupé.'
  let buttons = ''
  if (d?.active) {
    text = signalTexts[d.stage]
    if (canOrder(session)) {
      if (d.stage === 'running') buttons += control('signal', 'G · Lever la main')
      if (d.stage === 'stopped') buttons += control('signal', 'G · Voyant vert')
      buttons += control('cancel', 'Rétablir l’interphone')
    } else text = 'Suivez les signaux du chef sur le pupitre.'
  } else {
    if (d?.stage === 'complete')
      text =
        'Interphone rétabli. Arrêt en ' +
        (d.stoppedAt - d.signalAt).toFixed(1).replace('.', ',') +
        ' s sur ' +
        d.metres.toFixed(1).replace('.', ',') +
        ' m à ' +
        Math.round(d.initial * 3.6) +
        ' km/h.'
    if (s.drill || s.incident || s.guide)
      text = 'Terminez le guidage ou l’intervention avant de lancer cet exercice.'
    else if (canOrder(session)) buttons = control('launch', 'Simuler la panne d’interphone')
  }
  return '<h4>Exercice · Interphone</h4><small>' + text + '</small>' + buttons
}

function crewTools(session, locate) {
  const { s, role, photos = [] } = session
  const chief = role === 'commander'
  const seats = rolesFor(s.vehicle)
  const names = (kind) => seats.map((r) => control(kind + ':' + r, stations[r])).join('')
  let html =
    '<h4>Pisteur · jumelles</h4><small>V pour observer. Molette ou + pour passer de 4× à 7×. U signale un repère à l’équipage. Depuis la conduite, U appelle le pisteur. T conserve un cliché local, jusqu’à quatre par sortie.</small>'
  if (photos.length)
    html +=
      '<div class="scout-photos">' +
      photos
        .map(
          (photo, i) =>
            '<figure><a href="' +
            photo.src +
            '" download="IRON-CREW-' +
            i +
            '.jpg"><img src="' +
            photo.src +
            '" alt="Photographie aux jumelles"></a><figcaption>' +
            safe(photo.contact?.label ?? 'Sans repère') +
            ' · ' +
            clock(photo.time) +
            '<br>' +
            safe(photo.name) +
            ' · ' +
            photo.zoom +
            '×</figcaption>' +
            (photo.contact && locate ? control('photo:' + i, 'Situer') : '') +
            '</figure>',
        )
        .join('') +
      '</div>'
  html += '<h4>Tenue du carnet · ' + stations[s.keeper || 'commander'] + '</h4>'
  if (chief) html += names('keeper')
  if (s.mode === 'training' && !s.silentDrill?.active) {
    html += '<h4>Émission de l’interphone</h4>'
    const f = s.micFault
    if (!f && chief)
      html +=
        '<small>Choisissez le micro à couper. Le poste isolé peut toujours écouter.</small>' +
        names('breakMic')
    else if (f) {
      html +=
        '<small>' +
        (f.tested
          ? stations[f.role] + ' · émission en panne. Réception disponible.'
          : 'Un micro est muet. Contrôlez la liaison.') +
        '</small>'
      if (chief || f.role === role)
        html += !f.tested
          ? control('testMic', 'Tester la ligne')
          : !f.signal
            ? control('relayHand', 'G · Faire signe')
            : control('fixMic', 'Rebrancher et tester à l’arrêt')
    } else html += '<small>Émission et réception disponibles.</small>'
  }
  return html
}

function planPanel(session) {
  const { s, role } = session
  if (!s.platoon || s.floodExercise) return ''
  const t = terrainFor(s.mapId)
  const plan = s.plan
  const chief = role === 'commander' && s.platoon.team === 'A'
  let html =
    '<h4>Halte du peloton</h4><small>Le dernier trait de votre poste accompagne la proposition. Le chef du char A choisit après le vote. Le départ reste sur ordre.</small>'
  html +=
    '<select id="plan-stop" aria-label="Halte proposée">' +
    t.route.map((p, i) => '<option value="' + i + '">' + safe(p.label) + '</option>').join('') +
    '</select>'
  html +=
    control('propose:main', 'Proposer par la route') + control('propose:bis', 'Proposer par la voie bis')
  for (const [team, item] of Object.entries(plan?.choices || {})) {
    const count = Object.values(plan.votes).filter((v) => v === team).length
    html +=
      '<small>' +
      team +
      ' · ' +
      safe(t.route[item.site].label) +
      ' · ' +
      (item.branch ? 'voie bis' : 'route') +
      ' · ' +
      count +
      ' voix</small>'
    if (!plan.result)
      html +=
        control('vote:' + team, 'Voter ' + team) + (chief ? control('decide:' + team, 'Retenir ' + team) : '')
    else if (plan.result === team) html += '<b>Trajet retenu</b>'
  }
  if (chief && s.weather !== 'rain') html += control('shower', 'Lancer les précipitations')
  return html
}

function notes(session, locate) {
  const { s } = session
  const rows = (s.notes || []).map(
    (n, i) =>
      '<li><span><b>' +
      (i + 1) +
      ' · ' +
      safe(n.label) +
      '</b><br>' +
      safe(n.name) +
      (n.keeper ? ' · carnet ' + stations[n.keeper] : '') +
      '</span><span>' +
      clock(n.time) +
      '<br>' +
      String(n.bearing).padStart(3, '0') +
      '°</span>' +
      (locate ? control('locate:' + i, 'Centrer') : '') +
      '</li>',
  )
  return (
    '<h4>Carnet du chef · ' +
    rows.length +
    '/24</h4>' +
    (rows.length
      ? '<ol>' + rows.reverse().join('') + '</ol>'
      : '<small>Les fanions et barrières en vue du chef s’inscrivent ici. Chaque poste peut ajouter ses propres observations.</small>') +
    control('look', 'Noter les repères en vue')
  )
}

export function cabinPanel(session) {
  const { s, role } = session
  if (session.outside || s.workshop || session.base?.blind) return ''
  const open =
    s.cabinCall?.seats[role]?.confirmed === false ||
    s.silentDrill?.active ||
    (role === 'driver' && ['accepted', 'offered'].includes(s.wheel?.phase))
  return (
    '<details id="cabin" ' +
    (open ? 'open' : '') +
    '><summary>Pupitre · appel, conduite et carnet</summary><div data-cabin-body></div></details>'
  )
}

export function bindCabin(session) {
  const root = document.querySelector('#cabin')
  if (!root) return
  const body = root.querySelector('[data-cabin-body]')
  const canvas = document.querySelector('.split.chart .map')
  let previous = '',
    mapKey = '',
    editor,
    caption,
    button,
    pencil = false
  if (canvas) {
    const tools = document.createElement('div')
    tools.className = 'pencil'
    tools.innerHTML =
      '<div><button type="button" aria-pressed="false">Crayon</button><input type="text" maxlength="24" placeholder="Note du tracé" aria-label="Note du tracé"><button type="button">Annuler le trait</button></div><small aria-live="polite"></small>'
    canvas.parentElement.append(tools)
    const label = tools.querySelector('input')
    const [toggle, undo] = tools.querySelectorAll('button')
    button = undo
    caption = tools.querySelector('small')
    editor = bindSketch(
      canvas,
      () => session.s,
      (points) => {
        send(session, 'draw', { points, label: label.value })
        label.value = ''
        refresh()
      },
      maxPoints,
    )
    toggle.onclick = () => {
      pencil = !pencil
      toggle.setAttribute('aria-pressed', String(pencil))
      toggle.textContent = pencil ? 'Ranger le crayon' : 'Crayon'
      canvas.title = pencil
        ? 'Tracez une ligne avec le doigt ou la souris.'
        : 'Touchez la carte pour agrandir une zone'
      editor.toggle(pencil ? session.role : null)
      refresh()
    }
    undo.onclick = () => {
      send(session, 'erase')
      refresh()
    }
  }
  function refresh() {
    const html =
      roll(session) +
      wheel(session) +
      silence(session) +
      crewTools(session, !!editor) +
      notes(session, !!editor) +
      planPanel(session)
    if (html !== previous) {
      previous = html
      const chosen = body.querySelector('#plan-stop')?.value
      body.innerHTML = html
      if (chosen && body.querySelector('#plan-stop')) body.querySelector('#plan-stop').value = chosen
    }
    if (session.code) {
      const rows = readiness(session.s)
      for (const [i, row] of document.querySelectorAll('.crew-check .row').entries()) {
        row.querySelector('span').textContent = rows[i].text
        const role = rows[i].role
        row.querySelector('b').textContent =
          role === session.role ? 'Vous' : session.crew?.[role] ? 'Équipier' : 'IA'
      }
    }
    const radio = document.querySelector('#radio')
    if (radio) radio.hidden = !!session.s.silentDrill?.active || session.s.micFault?.role === session.role
    if (!editor) return
    const lines = session.s.sketch || []
    const key = JSON.stringify([lines, session.s.notes])
    if (mapKey !== key) {
      mapKey = key
      editor.redraw()
    }
    button.disabled = !lines.some((line) => line.role === session.role)
    const last = lines.at(-1)
    caption.textContent = pencil
      ? 'Glissez sur la carte pour partager votre tracé. ' +
        lines.length +
        ' / ' +
        maxStrokes +
        ' traits conservés.'
      : last
        ? 'Dernier trait · ' + last.name + ' · ' + clock(last.time) + (last.label ? ' · ' + last.label : '')
        : 'Choisissez le crayon pour annoter la route avec l’équipage.'
  }
  body.onclick = (e) => {
    const value = e.target.closest('button[data-cabin]')?.dataset.cabin
    if (!value) return
    const [action, target] = value.split(':')
    if (['propose', 'vote', 'decide', 'shower'].includes(action)) {
      session.send({
        type: 'routePlan',
        action,
        choice: target,
        site: Number(body.querySelector('#plan-stop').value),
        branch: target === 'bis',
      })
      return
    }
    if (action === 'photo') {
      editor?.locate(session.photos[Number(target)].contact)
      canvas?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (action === 'locate') {
      editor?.locate(session.s.notes?.[Number(target)])
      canvas?.scrollIntoView({ block: 'nearest' })
      return
    }
    send(session, action, {
      target,
      look: session.role === 'driver' && session.view.optic ? Math.PI : session.view.yaw,
    })
    refresh()
  }
  refresh()
  // En coopération, la simulation continue pendant la consultation de la carte.
  if (session.code) {
    const loop = () => {
      if (!root.isConnected || session.ended || !session.paused) return
      refresh()
      setTimeout(loop, 250)
    }
    setTimeout(loop, 250)
  }
}
