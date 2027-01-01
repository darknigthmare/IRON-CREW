import { placeGuide } from './base-guide.js'
import { terrainFor } from './terrain.js'
import { say } from './mission-flow.js'

const conditions = { clear: 'Jour', night: 'Nuit', rain: 'Pluie' }
const failures = { none: 'Freins normaux', weak: 'Frein dégradé', lag: 'Commande retardée' }
const label = (n) => n.toFixed(2).replace('.', ',')
const options = (values, selected) =>
  Object.entries(values)
    .map(([id, name]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${name}</option>`)
    .join('')

const pens = ['#ffc76e', '#87dcd5', '#eea6ae']
export function trialPlot(stops) {
  const series = stops?.filter((t) => t.curve?.length > 1).slice(0, 3) ?? []
  if (!series.length) return ''
  const total = Math.max(0.1, ...series.map((t) => t.curve.at(-1)[0]))
  const lines = series
    .map(
      (t, i) =>
        '<span style="color:' +
        pens[i] +
        '">' +
        (i + 1) +
        ' · ' +
        conditions[t.weather] +
        ' · ' +
        failures[t.fault] +
        '</span>',
    )
    .join(' ')
  function graph(index, title, unit) {
    const peak = Math.max(0.01, ...series.flatMap((t) => t.curve.map((p) => p[index])))
    const overlay = series
      .map(
        (t, i) =>
          '<polyline stroke="' +
          pens[i] +
          '" stroke-width="2.4" fill="none" points="' +
          t.curve
            .map(
              (p) => (45 + (285 * p[0]) / total).toFixed(2) + ',' + (94 - (68 * p[index]) / peak).toFixed(2),
            )
            .join(' ') +
          '"/>',
      )
      .join('')
    return (
      '<svg viewBox="0 0 345 118" role="img" aria-label="' +
      title +
      '"><g font-size="12" fill="currentColor"><text x="45" y="13">' +
      title +
      ' · ' +
      unit +
      '</text><text x="1" y="30">' +
      label(peak) +
      '</text><text x="26" y="96">0</text><text x="45" y="110">Perte de vue</text><text x="329" text-anchor="end" y="110">' +
      label(total) +
      ' s</text></g><path stroke="#84877c" fill="none" d="M45 26V94H330M45 60H330" opacity=".55"/>' +
      overlay +
      '</svg>'
    )
  }
  return (
    '<div class="brake-curves"><small>' +
    lines +
    '</small>' +
    graph(1, 'Vitesse', 'km/h') +
    graph(2, 'Distance', 'm') +
    '</div>'
  )
}

export function trialPanel(session) {
  const { s, role, outside, code, base } = session
  if (
    code ||
    outside ||
    role !== 'driver' ||
    s.workshop ||
    s.mode !== 'training' ||
    s.silentDrill?.active ||
    (s.wheel && s.wheel.phase !== 'manual') ||
    base?.lesson
  )
    return ''
  const trial = s.trial
  if (!trial && (Math.abs(s.x) > 3 || s.z < 805 || s.z > 822)) return ''
  const records = (session.stops ?? [])
    .map(
      ({ weather, fault, speed, distance }) =>
        `<tr><td>${conditions[weather]}</td><td>${failures[fault]}</td><td>${label(speed * 3.6)}</td><td>${label(distance)}</td></tr>`,
    )
    .join('')
  return `<section class="logbook"><h3>Banc de freinage · Aurore</h3>
  <small>Retour au même départ, à la sortie du hangar. Démarrez avec F puis maintenez l’accélérateur, regard centré. La mesure commence quand le camion masque le guide.</small>
  <div class="trial-config"><select id="trial-sky" aria-label="Météo de l’essai">${options({ ...conditions, rain: s.mapId === 'cimes' ? 'Neige' : 'Pluie' }, trial?.weather ?? s.weather)}</select>
  <select id="trial-fault" aria-label="Panne de l’essai">${options(failures, trial?.fault)}</select></div>
  <button class="flat" data-act="trial">${trial ? 'Rejouer' : 'Lancer'} le croisement</button>
  ${records ? `<table><thead><tr><th>Ciel</th><th>Dispositif</th><th>km/h</th><th>Arrêt (m)</th></tr></thead><tbody>${s.mapId === 'cimes' ? records.replaceAll('Pluie', 'Neige') : records}</tbody></table>` : ''}${trialPlot(session.stops)}</section>`
}

export function startTrial(session, weather, fault) {
  const { s, role, outside, code, base } = session
  if (
    code ||
    outside ||
    role !== 'driver' ||
    s.mode !== 'training' ||
    s.workshop ||
    s.incident ||
    base?.lesson ||
    s.silentDrill?.active ||
    (s.wheel && s.wheel.phase !== 'manual') ||
    !Object.hasOwn(conditions, weather) ||
    !Object.hasOwn(failures, fault) ||
    s.access?.crossings?.[role] ||
    (!s.trial && (Math.abs(s.x) > 3 || s.z < 805 || s.z > 822))
  )
    return false
  // Même repère, sans remettre à zéro l'heure du film ni l'usure de l'équipage.
  Object.assign(s, {
    x: 0,
    z: 819,
    y: terrainFor(s.mapId).height(0, 819),
    speed: 0,
    steering: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    engine: false,
    brake: false,
    hold: true,
    night: weather === 'night',
    weather: weather === 'night' ? 'dusk' : weather,
    trial: { weather, fault, begin: s.time, odometer: s.distance },
  })
  s.guide = { ...placeGuide(s), traffic: true }
  session.view.optic = false
  session.center()
  session.resetKeys()
  say(s, 'radio', conditions[weather] + ' · ' + failures[fault] + '. F puis accélérez en regardant le guide.')
  return true
}

export function trialBrake(s, input) {
  const trial = s.trial
  if (!trial || trial.done || !s.guide?.traffic) return
  // Une perte de vue volontaire avant le passage ne constitue pas un essai.
  if (!s.guide.reconfirm || s.guide.start == null || !input.actions.includes('brake')) return
  if (trial.signal == null && s.speed > 0.1) {
    Object.assign(trial, {
      signal: s.time,
      origin: s.distance,
      speed: s.speed,
      curve: [[0, s.speed * 3.6, 0]],
    })
    say(s, 'driver', failures[trial.fault] + ' · mesure en cours.')
  }
}
export function brakeEffort(s) {
  const t = s.trial
  if (!t || t.done || !s.guide?.traffic || t.signal == null) return 10
  if (t.fault === 'weak') return 4.1
  if (t.fault === 'lag' && s.time - t.signal < 0.24) return 0.8
  return 10
}
export function trialResult(session) {
  const { s } = session
  const t = s.trial
  if (!t || t.done || t.signal == null) return
  const elapsed = s.time - t.signal
  if (t.curve && elapsed > t.curve.at(-1)[0] && t.curve.length < 240)
    t.curve.push([elapsed, Math.abs(s.speed) * 3.6, s.distance - t.origin])
  if (Math.abs(s.speed) > 0.001) return
  t.done = true
  t.distance = s.distance - t.origin
  session.stops ??= []
  session.stops.unshift({ ...t })
  session.stops.length = Math.min(6, session.stops.length)
  session.notify('Arrêt en ' + label(t.distance) + ' m · Échap pour comparer les essais.')
}
