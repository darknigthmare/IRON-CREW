import { $, btn, dialog, duration, roles, safe } from './ui.js'
import { route } from './terrain.js'
import { drawMap } from './map.js'
import { icon } from './art.js'
import { OPERATIONS, getRoute, CUSTOM } from './missions.js'
import { badges, liveries, operationFor, rankOf, completed, nextMission } from './career.js'
import { ROLES } from './sim.js'

export const disciplines = {
  fixed: 'Tir fixe',
  moving: 'Tir en mouvement',
  recon: 'Reconnaissance',
  defense: 'Défense de secteur',
}
export const tasks = {
  fixed: 'Validez les disques à chaque halte.',
  moving: 'Anticipez la trajectoire des disques mobiles à chaque halte.',
  recon: 'Ouvrez l’écoutille quatre secondes, confirmez par radio puis engagez les disques.',
  defense: 'Défendez chaque halte pendant deux vagues de disques. Vous avez 75 secondes par site.',
}
function choice(id, list, value, name) {
  return `<select id="${id}" aria-label="${name}">${Object.entries(list)
    .map(([v, n]) => `<option value="${v}" ${String(value) === v ? 'selected' : ''}>${n}</option>`)
    .join('')}</select>`
}
export function missionPicker(setup) {
  const { operation, mode } = setup
  if (setup.join || mode === 'training') return ''
  const all = Object.fromEntries(
    [...OPERATIONS, CUSTOM].map((o, i) => [
      o.id,
      o === CUSTOM ? 'Sur mesure' : '0' + (i + 1) + ' · ' + o.title,
    ]),
  )
  return `<div class="picker">${choice('operation', all, operation, 'Opération')}${btn('custom', operation === 'custom' ? 'Modifier' : 'Éditeur', 'edit', 'flat')}</div>`
}
export function paintPicker(value) {
  return `<div class="swatches" aria-label="Peinture du blindé">${Object.entries(liveries)
    .map(
      ([v, n]) =>
        `<button data-act="paint:${v}" class="${v}" aria-pressed="${v === value}"><i></i>${n}</button>`,
    )
    .join('')}</div>`
}
export function customEditor(draft) {
  const check = (key, name) =>
    `<label class="row">${name}<input type="checkbox" data-rule="${key}" ${draft[key] ? 'checked' : ''}><i></i></label>`
  const list = (key, name, labels) =>
    `<label class="row">${name}${choice(key, labels, draft[key], name)}</label>`
  const stops = route.map((site, index) => {
    const n = draft.sites.indexOf(index)
    return `<button type="button" aria-pressed="${n >= 0}" data-act="stop:${index}"><b>${n >= 0 ? '0' + (n + 1) : '+'}</b> ${site.label}</button>`
  })
  dialog(
    'Val d’Orne · Atelier',
    'Éditeur de mission',
    `<div class="split">
 <div class="brief"><h3>Itinéraire</h3><small>Sélectionnez les haltes dans l’ordre du trajet. Touchez une halte pour la retirer.</small><div class="seats stops">${stops.join('')}</div>
 ${list('task', 'Exercice', disciplines)}${list('count', 'Disques par halte', { 2: '2', 3: '3', 4: '4' })}
 ${list('minutes', 'Durée limite', { 8: '8 min', 12: '12 min', 18: '18 min', 25: '25 min' })}
 ${check('incident', 'Simuler une panne moteur')}${check('returnHome', 'Retour à la base')}
 <p>${tasks[draft.task]}</p><small>${draft.sites.length} halte(s) · ${draft.sites.length * draft.count} disques · sauvegarde locale</small></div>
 <canvas class="map" width="510" height="640"></canvas></div>
 <div class="actions wrap">${btn('back', 'Annuler', 'back', 'flat')}${btn('defaultRules', 'Réinitialiser', '', 'flat')}${btn('applyRules', 'Valider le parcours', 'check', 'primary')}</div>`,
    true,
  )
  drawMap($('.map'), 'mission', null, getRoute('custom', draft))
}
export function career(log, name, tab = 'campaign') {
  const next = nextMission(log)
  const options = { campaign: 'Campagne', awards: 'Distinctions', journal: 'Journal' }
  const tabs = Object.entries(options)
    .map(([k, v]) => btn('tab:' + k, v, '', tab === k ? 'on' : ''))
    .join('')
  const campaign = `<div class="split career"><div><h3>Campagne du Val d’Orne</h3>${OPERATIONS.map(
    (op, i) => {
      const rec = log.tours[op.id]
      return `<button class="operation" data-act="chapter:${op.id}"><span>0${i + 1}</span><div>${op.title}<small>${rec ? rec.wins + ' succès · record ' + duration(rec.best) : op.minutes + ' min · ' + ['Sauvetage', 'Reconnaissance', 'Défense'][i]}</small></div>${icon(rec ? 'check' : 'next')}</button>`
    },
  ).join(
    '',
  )}</div><div><h3>Qualifications</h3>${ROLES.map((r) => `<div class="row qual">${icon(r)}${roles[r][0]}<b>${log.seats[r] || '—'}</b></div>`).join('')}
 <p>Le poste occupé le plus longtemps lors d’une victoire reçoit la qualification. Les exercices sur mesure figurent uniquement dans le journal.</p></div></div>`
  const journal =
    log.history
      .map(
        (h) =>
          `<div class="row event"><span>${operationFor(h.op).title} <small>${roles[h.role]?.[0]} · ${h.hits}/${h.shots} tirs réussis · ${Math.round(h.distance)} m</small></span><b>${h.won ? 'Succès' : 'Échec'} · ${duration(h.duration)}</b></div>`,
      )
      .join('') || '<p>Terminez une mission pour ouvrir votre journal de bord.</p>'
  const honors = Object.entries(badges)
    .map(
      ([id, [label, condition]]) =>
        `<div class="row award ${log.badges.includes(id) ? 'earned' : ''}">${icon(log.badges.includes(id) ? 'medal' : 'aim')}<div>${label}<small>${condition}</small></div></div>`,
    )
    .join('')
  dialog(
    'Carrière · ' + rankOf(log) + ' · ' + completed(log) + '/3 missions',
    safe(name || 'Pilote'),
    `<div class="summary">${log.wins} succès &nbsp; / &nbsp; ${(log.distance / 1000).toFixed(1)} km &nbsp; / &nbsp; ${log.badges.length} distinctions</div>
 <div class="switch">${tabs}</div>${tab === 'campaign' ? campaign : tab === 'awards' ? honors : journal}
 <div class="actions wrap">${btn('back', 'Retour', 'back', 'flat')}${btn('chapter:custom', 'Éditeur', 'edit', 'flat')}${btn('chapter:' + (next?.id || 'iris'), next ? 'Continuer' : 'Rejouer', 'solo', 'primary')}</div>`,
    true,
  )
}
export function service(s) {
  if (!s.systems) return ''
  return `<h3>Diagnostic · ${s.repairs || 0} réparation(s)</h3><div class="meters">${Object.entries({
    engine: 'Moteur',
    tracks: 'Chenilles',
    radio: 'Radio',
  })
    .map(([key, title]) => {
      const value = Math.round(s.systems[key] * 100)
      return `<label>${title}<meter min="0" max="100" low="65" high="90" optimum="100" value="${value}"></meter>${value}%</label>`
    })
    .join('')}</div>`
}
