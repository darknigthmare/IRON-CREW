import { components, vehicleRecord } from './fleet.js'
import { stations } from './workshop.js'
import { surveyKeys } from './survey.js'
import { $, btn, dialog, duration, roles, safe, portraits } from './ui.js'
import { terrainFor, isMapId, MAPS } from './terrain.js'
import { sectorPicker, mapPanel } from './sector.js'
import { drawMap } from './map.js'
import { icon } from './art.js'
import { OPERATIONS, getRoute, CUSTOM, customMinutes, routeMetres } from './missions.js'
import { badges, liveries, operationFor, rankOf, completed, nextMission, sectorLog } from './career.js'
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
  const special = operation === 'veille' || setup.interventions || setup.mapId === 'chaine'
  if (special)
    all.special =
      operation === 'veille' ? 'Les Feux du col' : setup.interventions ? 'Secours Aurore' : 'Grande traversée'
  const routes = OPERATIONS.slice(3)
    .map((op) => {
      const path = getRoute(op.id, undefined, setup.mapId === 'chaine' ? setup.standardMap : setup.mapId)
      const km = (
        routeMetres(path, setup.mapId === 'chaine' ? setup.standardMap : setup.mapId, setup.branch) / 1000
      )
        .toFixed(1)
        .replace('.', ',')
      return `<button data-act="longRoute:${op.id}" aria-pressed="${!special && operation === op.id}">${op.title} <b>${km} km</b></button>`
    })
    .join('')
  return `<div class="longRoutes" aria-label="Opérations longue distance et escorte">${routes}</div><div class="picker">${choice('operation', all, special ? 'special' : operation, 'Opération')}${btn('custom', operation === 'custom' ? 'Modifier' : 'Éditeur', 'edit', 'flat')}</div>`
}
export function paintPicker(value) {
  return `<div class="swatches" aria-label="Peinture du blindé">${Object.entries(liveries)
    .map(
      ([v, n]) =>
        `<button data-act="paint:${v}" class="${v}" aria-pressed="${v === value}"><i></i>${n}</button>`,
    )
    .join('')}</div>`
}
export function customEditor(draft, mapId = 'orne', branch = false) {
  const { name, route } = terrainFor(mapId)
  const path = getRoute('custom', draft, mapId)
  const minutes = customMinutes(draft, mapId, path)
  const check = (key, name) =>
    `<label class="row">${name}<input type="checkbox" data-rule="${key}" ${draft[key] ? 'checked' : ''}><i></i></label>`
  const list = (key, name, labels) =>
    `<label class="row">${name}${choice(key, labels, draft[key], name)}</label>`
  const stops = route.map((site, index) => {
    const n = draft.sites.indexOf(index)
    return `<button type="button" aria-pressed="${n >= 0}" data-act="stop:${index}"><b>${n >= 0 ? '0' + (n + 1) : '+'}</b> ${site.label}</button>`
  })
  dialog(
    name + ' · Atelier',
    'Éditeur de mission',
    `<div class="split">
 <div class="brief"><h3>Itinéraire</h3><small>Choisissez jusqu’à quatre haltes dans l’ordre du trajet. Touchez une halte pour la retirer.</small><div class="seats stops">${stops.join('')}</div>
 ${list('task', 'Exercice', disciplines)}${list('count', 'Disques par halte', { 2: '2', 3: '3', 4: '4' })}
 ${list('minutes', 'Durée limite', { 8: '8 min', 12: '12 min', 18: '18 min', 25: '25 min' })}
 ${check('incident', 'Simuler une panne moteur')}${check('returnHome', 'Retour à la base')}
 <p>${tasks[draft.task]}</p><small>${draft.sites.length} halte(s) · ${draft.sites.length * draft.count} disques · sauvegarde locale</small>
 ${minutes > draft.minutes ? `<p>Le délai passe à ${minutes} min pour couvrir la longueur du trajet.</p>` : ''}</div>
 ${mapPanel({ mapId, branch, mode: 'mission', stops: path })}</div>
 <div class="actions wrap">${btn('back', 'Annuler', 'back', 'flat')}${btn('defaultRules', 'Réinitialiser', '', 'flat')}${btn('applyRules', 'Valider le parcours', 'check', 'primary')}</div>`,
    true,
  )
  drawMap($('.map'), 'mission', null, path, mapId, branch)
}
export function career(log, name, tab = 'campaign', mapId = 'orne') {
  const local = sectorLog(log, mapId)
  const total = MAPS.reduce((n, m) => n + completed(sectorLog(log, m.id)), 0)
  const next = nextMission(local)
  const options = { campaign: 'Campagne', park: 'Parc', awards: 'Distinctions', journal: 'Journal' }
  const tabs = Object.entries(options)
    .map(([k, v]) => btn('tab:' + k, v, '', tab === k ? 'on' : ''))
    .join('')
  const campaign = `${sectorPicker(mapId, log)}<div class="split career"><div><h3>${terrainFor(mapId).name} · Campagne</h3>${OPERATIONS.map(
    (op, i) => {
      const rec = local.tours[op.id]
      return `<button class="operation" data-act="chapter:${op.id}"><span>0${i + 1}</span><div>${op.title}<small>${rec ? rec.wins + ' succès · record ' + duration(rec.best) : op.minutes + ' min · ' + ['Sauvetage', 'Reconnaissance', 'Défense', 'Ouverture de route', 'Patrouille et retour', 'Escorte et livraisons'][i]}</small></div>${icon(rec ? 'check' : 'next')}</button>`
    },
  ).join(
    '',
  )}</div><div><h3>Qualifications</h3>${ROLES.map((r) => `<div class="row qual">${icon(r)}${roles[r][0]}<b>${log.seats[r] || '—'}</b></div>`).join('')}
 <h3>Relevés de terrain · ${surveyKeys(log, mapId).length}/${terrainFor(mapId).survey.length}</h3><small>${terrainFor(
   mapId,
 )
   .survey.map((p) => (surveyKeys(log, mapId).includes(p.kind) ? '✓ ' : '○ ') + p.label)
   .join(' · ')}</small>
 <p>Le poste occupé le plus longtemps lors d’une victoire reçoit la qualification. Les exercices sur mesure figurent uniquement dans le journal.</p></div></div>`
  const journal =
    log.history
      .map(
        (h) =>
          `<div class="row event"><span>${h.interventions ? 'Secours Aurore' : h.mapId === 'chaine' ? 'Grande traversée' : operationFor(h.op).title} <small>${terrainFor(isMapId(h.mapId) ? h.mapId : 'orne').name} · ${h.vehicle ? (h.vehicle === 'belierA' ? '04 A' : '04') + ' · ' : ''}${roles[h.role]?.[0]} · ${h.interventions ? (h.recovered ? 'Bélier récupéré · ' : '') + (['Iris', 'Atlas'].includes(h.evacuated) ? h.evacuated + ' à bord · ' : '') : h.deliveries !== undefined ? h.deliveries + '/2 livraisons · ' : ''}${h.hits}/${h.shots} tirs réussis · ${Math.round(h.distance)} m</small></span><b>${h.won ? 'Succès' : 'Échec'} · ${duration(h.duration)}</b></div>`,
      )
      .join('') || '<p>Terminez une mission pour ouvrir votre journal de bord.</p>'
  const honors = Object.entries(badges)
    .map(
      ([id, [label, condition]]) =>
        `<div class="row award ${log.badges.includes(id) ? 'earned' : ''}">${icon(log.badges.includes(id) ? 'medal' : 'aim')}<div>${label}<small>${condition}</small></div></div>`,
    )
    .join('')
  dialog(
    'Carrière · ' + rankOf(log) + ' · ' + total + '/' + MAPS.length * OPERATIONS.length + ' missions',
    safe(name || 'Pilote'),
    `<div class="summary">${log.wins} succès &nbsp; / &nbsp; ${(log.distance / 1000).toFixed(1)} km &nbsp; / &nbsp; ${log.badges.length} distinctions</div>
 <div class="switch">${tabs}</div>${tab === 'campaign' ? campaign : tab === 'park' ? fleetBook(log) : tab === 'awards' ? honors : journal}
 <div class="actions wrap">${btn('back', 'Retour', 'back', 'flat')}${btn('archives', 'Archives', 'replay', 'flat')}${btn('chapter:custom', 'Éditeur', 'edit', 'flat')}${btn('chapter:' + (next?.id || 'iris'), next ? 'Continuer' : 'Rejouer', 'solo', 'primary')}</div>`,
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
      const value = Math.floor(s.systems[key] * 100)
      return `<label>${title}<meter min="0" max="100" low="65" high="90" optimum="100" value="${value}"></meter>${value}%</label>`
    })
    .join('')}</div>`
}

function fleetBook(log) {
  const sheets = ['belier', 'belierA']
    .map((vehicle) => {
      const v = vehicleRecord(log, vehicle)
      const used = components.filter((k) => v.systems[k] < 1)
      const needs = used.length ? used.map((k) => stations[k].label).join(' · ') : 'Révision à jour'
      return `<section class="book">
      <div class="bookName">
        <div><h3>${vehicle === 'belier' ? 'Bélier 04' : 'Bélier 04 A'}</h3>
        <small>${vehicle === 'belier' ? '4 postes · Manuel' : '3 postes · Automatique'}</small></div>
        <b>${(v.distance / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km</b>
      </div>
      <div class="row"><span>Sorties · succès</span><b>${v.sorties} · ${v.wins}</b></div>
      <div class="row"><span>Blindés récupérés</span><b>${v.recovered}</b></div>
      <div class="row"><span>Interventions au garage</span><b>${v.services}</b></div>
      ${service(v)}
      <small>${needs}</small>
      ${btn('maintain:' + vehicle, 'Inspecter à pied', 'garage', 'flat')}
    </section>`
    })
    .join('')
  const crew = ROLES.map((role) => {
    const seconds = ['belier', 'belierA'].reduce(
      (sum, vehicle) => sum + (vehicleRecord(log, vehicle).secondsByRole[role] || 0),
      0,
    )
    return `<div><img alt="" src="${portraits[role]}"><span>${roles[role][0]}<small>${duration(seconds)}</small></span></div>`
  }).join('')
  return `<div class="books">${sheets}</div>
    <h3>Temps à chaque poste · Campagne solo</h3><div class="duty">${crew}</div>
    <p>Les carnets suivent vos sorties solo depuis la version 0.8. Activez « Conserver l’usure » dans les paramètres pour retrouver l’état du véhicule à la mission suivante.</p>`
}
