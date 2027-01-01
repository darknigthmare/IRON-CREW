import { icon, wordmark, tankIcon } from './art.js'
import { ROLES, hint } from './sim.js'
import { drawMap } from './map.js'

export const $ = (sel) => document.querySelector(sel)
export const safe = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export const roles = {
  driver: [
    'Conducteur',
    'Démarrez le moteur, suivez la route et arrêtez-vous près de chaque fanion. Le cadran indique le cap et la distance.',
  ],
  gunner: [
    'Tireur',
    'Passez en optique et visez les disques désignés. Surveillez le témoin de chargement avant de tirer.',
  ],
  loader: [
    'Chargeur',
    'Prenez un obus d’exercice dans le râtelier. Une fois la culasse vide, chargez-le et préparez le suivant.',
  ],
  commander: [
    'Chef de char',
    'Donnez le départ, observez depuis l’écoutille et confirmez les contacts à chaque étape par radio.',
  ],
}
const keys = {
  driver: [
    ['F', 'Moteur'],
    ['ZQSD', 'Conduire'],
    ['Espace', 'Frein'],
  ],
  gunner: [
    ['V', 'Optique'],
    ['Flèches', 'Viser'],
    ['Espace', 'Tirer'],
  ],
  loader: [
    ['A / D', 'Prendre AP / HE'],
    ['Espace', 'Charger'],
  ],
  commander: [
    ['F', 'Écoutille'],
    ['V', 'Jumelles'],
    ['O', 'Marche / halte'],
    ['Espace', 'Radio · désigner'],
  ],
  outside: [
    ['ZQSD', 'Marcher'],
    ['Maj', 'Courir'],
    ['E', 'Embarquer'],
  ],
}
const entry = (k, v) => `<span><kbd>${k}</kbd> ${v}</span>`
const keyRow = (list) => `<div class="keys">${list.map((k) => entry(...k)).join('')}</div>`
export const btn = (act, text, i = '', type = '') =>
  `<button type="button" class="${type}" data-act="${act}">${i ? icon(i) : ''}${text}</button>`
const tool = (action, label, i) =>
  `<button class="tool" aria-label="${label}" title="${label}" data-act="${action}">${icon(i)}</button>`
const items = [
  ['solo', 'Jouer en solo'],
  ['crew', 'Coopération'],
  ['aim', 'Terrain d’essai'],
  ['garage', 'Garage'],
  ['settings', 'Paramètres'],
]
export function home(prefs) {
  $('#menu').innerHTML = `
    <div class="tools">${tool('volume', 'Activer ou couper le son', prefs.mute ? 'mute' : 'volume')}${document.fullscreenEnabled ? tool('screen', 'Plein écran', document.fullscreenElement ? 'shrink' : 'expand') : ''}</div>
    <div class="start">
      <h1>${wordmark()}</h1>
      <div class="strap"><i class="slash"></i>Simulateur de blindés</div>
      <nav aria-label="Menu principal">${items.map(([a, label]) => btn(a, label + icon('next'), a, 'choice')).join('')}</nav>
    </div>
    <div class="edition"><i class="slash"></i> v0.1.0 <span></span> Prototype</div>
    <button class="spec" data-act="spec">${tankIcon}<span><small>VBC-04</small>Bélier</span>${icon('plus')}</button>`
  $('#menu').hidden = false
  $('#cover').hidden = false
  $('#game').hidden = true
  $('#overlay').hidden = true
}
export function dialog(tag, title, content, wide = false, back = true) {
  const box = $('#overlay')
  $('#game').inert = true
  box.innerHTML = `<section class="panel ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="heading">
    <header><div><div class="tag"><i class="slash"></i>${tag}</div><h2 id="heading">${title}</h2></div>
    ${back ? tool('back', 'Retour', 'close') : ''}</header>${content}</section>`
  box.hidden = false
  $('#menu').hidden = true
  box.querySelector('.panel').scrollTop = 0
}
export function settings(p) {
  const check = (v, title) =>
    `<label class="row">${title}<input type="checkbox" data-pref="${v}" ${p[v] ? 'checked' : ''}><i></i></label>`
  dialog(
    'Options de jeu',
    'Paramètres',
    `
    <label class="row">Volume général<input type="range" min="0" max="1" step=".05" value="${p.mute ? 0 : p.volume}" data-pref="volume"></label>
    ${check('captions', 'Sous-titres radio')}
    ${window.speechSynthesis ? check('voice', 'Lecture vocale de la radio') : ''}
    <label class="row">Aide aux commandes<select data-pref="help">${['Non', 'À l’entrée', 'Toujours'].map((m, i) => `<option value="${i}" ${p.help === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    ${check('shake', 'Vibrations de la caméra')}
    ${check('touch', 'Commandes tactiles')}
    <label class="row">Résolution 3D<select data-pref="quality">${['Économie', 'Normale', 'Élevée'].map((m, i) => `<option value="${i}" ${p.quality === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <label class="row">Sensibilité<input type="range" min=".25" max="2" step=".05" value="${p.sensitivity}" data-pref="sensitivity"></label>
    <div class="actions">${btn('back', 'Terminé', 'check', 'primary')}</div>`,
  )
}
export function spec(stats) {
  dialog(
    'Fiche du blindé',
    'Bélier 04',
    `
    <div class="blueprint">${tankIcon}</div>
    <p>Véhicule blindé fictif de l’académie. Quatre membres d’équipage, chargement manuel et tourelle indépendante.</p>
    <div class="row">Châssis <b>7,0 × 3,6 m</b></div>
    <div class="row">Munitions d’exercice <b>AP · HE</b></div>
    <div class="row">Missions réussies <b>${stats.wins}</b></div>
    <div class="row">Meilleur temps <b>${stats.best ? duration(stats.best) : '—'}</b></div>
    <div class="actions">${btn('garage', 'Explorer le garage', 'garage', 'primary')}</div>`,
  )
}
const selectSeats = (selected, crew = {}) =>
  `<div class="seats">${ROLES.map((r, i) => {
    const busy = crew[r] && selected !== r
    return `<button data-act="role:${r}" aria-pressed="${selected === r}" ${busy ? 'disabled' : ''}>${icon(r)}${roles[r][0]}<small>${busy ? crew[r] : selected === r ? '●' : '0' + (i + 1)}</small></button>`
  }).join('')}</div>`
export function briefing({ mode, role, net, join, name, code, weather }, touch, saved) {
  const free = mode === 'training'
  const title = join ? 'Rejoindre un équipage' : free ? 'Terrain d’essai' : 'Opération Iris'
  dialog(
    net ? 'Coopération · 1 à 4 joueurs' : free ? 'Académie · Libre' : 'Mission solo · 12 min',
    title,
    `
    <div class="split">
      <div class="brief">
        ${
          net
            ? `<div class="switch">${btn('create', 'Créer', '', join ? '' : 'on')}${btn('join', 'Rejoindre', '', join ? 'on' : '')}</div>
          <div class="fields"><label>Indicatif<input type="text" id="playerName" maxlength="20" placeholder="Pilote" autocomplete="off"></label>${join ? '<label>Code du groupe<input type="text" maxlength="5" autocomplete="off" id="code" placeholder="ABCDE"></label>' : ''}</div>`
            : ''
        }
        <p>${
          join
            ? 'Entrez le code affiché dans le menu de pause du chef de groupe. Choisissez un poste libre.'
            : free
              ? 'Explorez les 4 km² de l’académie. Au nord du garage, trois cibles réarmables vous attendent. Munitions illimitées.'
              : 'Rétablissez le contact au Belvédère, validez les cibles de la Carrière et ramenez l’équipage du convoi Iris au poste de secours.'
        }</p>
        ${
          !join
            ? `<div class="conditions">${net ? `<select aria-label="Mode" id="mode"><option value="mission">Mission</option><option value="training" ${free ? 'selected' : ''}>Académie</option></select>` : 'Conditions'}
        <select id="weather" aria-label="Conditions">${Object.entries({
          clear: 'Temps clair',
          rain: 'Pluie',
          dusk: 'Crépuscule',
        })
          .map(([v, n]) => `<option value="${v}" ${v === weather ? 'selected' : ''}>${n}</option>`)
          .join('')}</select></div>`
            : ''
        }
        <h3>Choisissez votre poste</h3>${selectSeats(role)}
        <p class="roleDesc">${roles[role][1]}</p>${touch ? '' : keyRow(free && ['loader', 'gunner'].includes(role) ? [['O', 'Départ'], ...keys[role]] : keys[role])}
        <small>Les postes libres sont tenus par l’IA.</small>
      </div>
      <canvas class="map" width="510" height="640"></canvas>
    </div>
    ${saved && !net && !free ? btn('restore', 'Reprendre · ' + duration(saved.s.time) + ' · ' + roles[saved.role][0], 'solo', 'saved') : ''}
    <div class="actions">${btn('back', 'Retour', 'back', 'flat')}${btn('deploy', net ? (join ? 'Rejoindre' : 'Créer et embarquer') : 'Embarquer', 'next', 'primary')}</div>`,
    true,
  )
  if (net) $('#playerName').value = name
  if (join) $('#code').value = code
  drawMap($('.map'), mode)
}

export function duration(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(' : ')
}
export function pause(session, map = false) {
  const { s, role, outside, crew, code } = session
  const screenRole = outside ? 'outside' : role
  const training = s.mode === 'training'
  const title = map ? 'Carte de bord' : code ? 'Équipage' : 'Pause'
  const tag = training ? 'Académie' : 'Opération Iris'
  dialog(
    tag + ' · ' + duration(s.time),
    title,
    `
    ${code ? `<div class="groupCode">Code du groupe <b>${code}</b> ${btn('copy', 'Copier')}<small>Partie en cours</small></div>` : ''}
    <div class="split ${map ? 'chart' : ''}">
      <div class="brief">
        <h3>${s.goal?.label || tag}</h3>
        <p>${s.objective}. ${outside ? 'Approchez du véhicule pour embarquer.' : hint(s, role)}</p>
        ${
          map
            ? `<h3>Journal radio</h3><div class="log">${s.radio
                .slice(-4)
                .map((m) => `<p><b>${roles[m.role]?.[0] || 'Iris'}</b> ${safe(m.text)}</p>`)
                .join('')}</div>`
            : `${selectSeats(role, crew)}${keyRow(keys[screenRole])}
          ${keyRow([['M', 'Carte'], ['H', 'Aide'], ['E', outside ? 'Entrer' : 'Sortir à l’arrêt'], ['R', 'Réparer'], ['1–4', 'Postes'], ['C', 'Recentrer'], ...(training ? [['T', 'Réarmer']] : [])])}
          <small>Faites glisser la vue pour regarder ou viser. Touchez les instruments pour les actionner.</small>`
        }
      </div>
      <canvas class="map" width="510" height="640"></canvas>
    </div>
    ${code ? `<form id="radio"><input aria-label="Interphone" placeholder="Message à l’équipage" maxlength="100" required autocomplete="off"><button>Envoyer</button></form>` : ''}
    <div class="actions wrap">${btn('leave', 'Quitter', '', 'flat')}${!code && !training ? btn('save', 'Sauvegarder', '', 'flat') : ''}${btn('settings', 'Options', 'settings', 'flat')}${btn(map ? 'pause' : 'map', map ? 'Équipage' : 'Carte', map ? 'crew' : 'map', 'flat')}${btn('resume', 'Reprendre', 'solo', 'primary')}</div>`,
    true,
  )
  drawMap($('.map'), s.mode, s)
}
export function report({ s, code }) {
  dialog(
    'Opération Iris · Débriefing',
    s.phase === 'won' ? 'Mission accomplie' : 'Mission échouée',
    `
    <p>${s.outcome}</p>
    <div class="row">Durée <b>${duration(s.time)}</b></div>
    <div class="row">Distance parcourue <b>${Math.round(s.distance)} m</b></div>
    <div class="row">Cibles atteintes <b>${s.hits} / ${s.targets.length}</b></div>
    <div class="row">Tirs effectués <b>${s.shots}</b></div>
    <div class="actions">${btn('leave', 'Menu', 'back', 'flat')}${btn(code ? 'crew' : 'solo', 'Rejouer', 'solo', 'primary')}</div>`,
    false,
    false,
  )
}
export function guide(session) {
  const { role, outside, s, code } = session
  const screenRole = outside ? 'outside' : role
  const instruction = outside ? 'Approchez du blindé et embarquez.' : hint(s, role)
  const controls = [...keys[screenRole]]
  if (!outside && role !== 'commander' && role !== 'driver' && s.hold) controls.unshift(['O', 'Départ'])
  if (s.incident) controls.unshift(['R', 'Réparer'])
  if (s.mode === 'training' && s.targets.every((t) => t.down)) controls.unshift(['T', 'Réarmer'])
  return `<div>${code ? `<b>Groupe ${code}</b> · ` : ''}${instruction}</div>${keyRow([...controls, ['M', 'Carte'], ['Échap', 'Menu'], ['H', 'Masquer']])}`
}
export function touchControls({ role, outside, s }) {
  const screenRole = outside ? 'outside' : role
  const buttons = {
    driver: [
      ['F', 'Moteur'],
      ['Space', 'Frein'],
    ],
    commander: [
      ['F', 'Trappe'],
      ['V', 'Zoom'],
      ['O', 'Ordre'],
      ['Space', 'Radio'],
    ],
    gunner: [
      ['V', 'Optique'],
      ['Space', 'Tir'],
    ],
    loader: [
      ['A', 'AP'],
      ['D', 'HE'],
      ['Space', 'Charger'],
    ],
    outside: [],
  }[screenRole]
  if (!outside && role !== 'commander' && role !== 'driver' && s.hold) buttons.push(['O', 'Départ'])
  if (s.incident) buttons.push(['R', 'Réparer'])
  if (s.mode === 'training' && s.targets.every((t) => t.down)) buttons.push(['T', 'Réarmer'])
  return `<div class="touch-top">${tool('map', 'Carte', 'map')}${tool('pause', 'Pause', 'pause')}</div>
    ${outside || role === 'driver' ? '<div id="stick"><i></i></div>' : ''}
    <div class="touch-bottom">${[...buttons, ['E', outside ? 'Entrer' : 'Sortir']].map(([key, title]) => btn('tap:' + key, title)).join('')}</div>`
}
