import { roadTally } from './road-events.js'
import { watchTally } from './watch-posts.js'
import { schoolVehicles } from './mobility.js'
import { reviewPanel } from './review-panel.js'
import { trialPanel } from './hangar-trial.js'
import { reliefPanel } from './relief.js'
import { cabinPanel, bindCabin } from './cabin-panel.js'
import { fieldHint, interventionActions } from './interventions.js'
import { vehicleRecord } from './fleet.js'
import { convoyLabel, escorted } from './convoy.js'
import { surveyKeys } from './survey.js'
import { terrainFor } from './terrain.js'
import { mapCanvas, mapPanel, forkControl } from './sector.js'
import { markerText, readiness } from './crew-briefing.js'
import { ordersFor, passageOrders } from './crew-roles.js'
import { PROFILES } from './crew-profiles.js'
import { CREW_TASKS, nextBranch } from './crew-ai.js'
import { boarding } from './lobby.js'
import { stations, inspection } from './workshop.js'
import { INTERVENTION_MINUTES, getRoute, customMinutes, missionBrief, remainingMetres } from './missions.js'
import { badges, operationFor, nextMission, sectorLog } from './career.js'
import { missionPicker, paintPicker, tasks, service } from './academy.js'
import { icon, wordmark, tankIcon } from './art.js'
import { ROLES, rolesFor, hint } from './sim.js'
import { drawMap } from './map.js'

export const $ = (sel) => document.querySelector(sel)
export const safe = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export const roles = {
  driver: [
    'Conducteur',
    'Démarrez le moteur, suivez la route et arrêtez-vous près de chaque fanion. Avec U, demandez un repère au pisteur par interphone.',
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
    'Vous êtes aussi le pisteur. Scrutez la route aux jumelles avec V, puis transmettez vos observations avec U.',
  ],
}
const keys = {
  driver: [
    ['F', 'Moteur'],
    ['V', 'Caméra arrière'],
    ['U', 'Appeler le pisteur'],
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
    ['U', 'Guider'],
    ['+ / –', 'Grossissement ×4 / ×7'],
    ['T', 'Photo aux jumelles'],
    ['O', 'Marche / halte'],
    ['Espace', 'Radio · désigner'],
    ['L', 'Allure IA'],
    ['X', 'Autorisation de tir IA'],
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
  ['museum', 'Musée des blindés'],
  ['career', 'Carrière'],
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
    <div class="edition"><i class="slash"></i> v0.12.0 <span></span> Prototype</div>
    <button class="spec" data-act="spec">${tankIcon}<span><small>VBC-04${prefs.vehicle === 'belierA' ? ' A' : ''}</small>Bélier</span>${icon('plus')}</button>`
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
export function settings(p, canBenchmark = false) {
  const check = (v, title) =>
    `<label class="row">${title}<input type="checkbox" data-pref="${v}" ${p[v] ? 'checked' : ''}><i></i></label>`
  dialog(
    'Options de jeu',
    'Paramètres',
    `
    <label class="row">Indicatif<input type="text" id="profileName" placeholder="Pilote" maxlength="20"></label>
    <label class="row">Volume général<input type="range" min="0" max="1" step=".05" value="${p.mute ? 0 : p.volume}" data-pref="volume"></label>
    ${check('beginner', 'Mode Débutant · guidage assisté')}
    <small>En simulation, le pisteur guide par interphone. Le mode Débutant ajoute flèche, cap, distance, position en direct sur la carte et consignes à l’écran.</small>
    <label class="row">Sous-titres radio<select data-pref="captions">${['Non', 'Si la voix manque', 'Toujours'].map((m, i) => `<option value="${i}" ${p.captions === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    ${check('boarding', 'Embarquement et déplacements par les trappes en solo')}
    ${check('radioPriority', 'Atténuer les bruits pendant la radio')}
    ${check('mono', 'Son mono')}
    ${check('voice', 'Pisteur vocal et lecture locale de la radio')}
    <label class="row">Aide en mode Débutant<select data-pref="help" ${p.beginner ? '' : 'disabled'}>${['Non', 'À l’entrée', 'Toujours'].map((m, i) => `<option value="${i}" ${p.help === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    ${check('persistentWear', 'Conserver l’usure en campagne solo')}
    <small>La sortie suivante reprend l’état du véhicule. Révision à pied depuis Carrière → Parc.</small>
    ${check('shake', 'Vibrations de la caméra')}
    ${check('flashes', 'Lueurs d’orage')}
    ${check('touch', 'Commandes tactiles')}
    ${check('controller', 'Manette standard')}
    <label class="row">Rendu 3D<select data-pref="quality">${['Économie', 'Équilibré', 'Cinéma', 'Auto'].map((m, i) => `<option value="${i}" ${p.quality === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    ${check('adaptive', 'Résolution adaptative')}
    ${check('advanced', 'Lumière avancée (Cinéma)')}
    <small>La lumière avancée ajoute rebonds, faisceaux des phares et reflets dans l’eau sur matériel compatible. Sur un appareil peu puissant, privilégiez le mode Économie.</small>
    <label class="row">Sensibilité<input type="range" min=".25" max="2" step=".05" value="${p.sensitivity}" data-pref="sensitivity"></label>
    <div class="actions">${canBenchmark ? btn('benchmark', 'Banc graphique', 'settings', 'flat') : ''}${btn('back', 'Terminé', 'check', 'primary')}</div>`,
  )
}
function fleet(value) {
  return `<div class="fleet" role="group" aria-label="Blindé">${[
    ['belier', '04', '4 postes · Manuel'],
    ['belierA', '04 A', '3 postes · Automatique'],
  ]
    .map(
      ([key, id, label]) =>
        `<button aria-pressed="${key === value}" data-act="vehicle:${key}"><strong>Bélier ${id}</strong><small>${label}</small></button>`,
    )
    .join('')}</div>`
}
export function spec(stats, livery, vehicle) {
  const automated = vehicle === 'belierA'
  const ch = schoolVehicles[vehicle]
  dialog(
    'Fiche du blindé',
    automated ? 'Bélier 04 A' : 'Bélier 04',
    `
    ${fleet(vehicle)}<div class="blueprint ${livery}">${tankIcon}</div>${paintPicker(livery)}
    <p>Véhicule blindé fictif de l’académie. ${automated ? 'Trois membres d’équipage. Le tireur sélectionne la prochaine munition et le convoyeur la charge.' : 'Quatre membres d’équipage, chargement manuel et tourelle indépendante.'}</p>
    <div class="row">Châssis <b>7,0 × 3,6 m</b></div>
    <div class="row">Masse et puissance <b>${ch.tonnes.toLocaleString('fr-FR')} t · ${ch.kw} kW</b></div>
    <div class="row">Route / piste / recul <b>${[ch.road, ch.rough, ch.reverse].map((n) => n.toLocaleString('fr-FR')).join(' / ')} km/h</b></div>
    <small>Performances simulées sur sol plat. Les blindés historiques ont leurs propres fiches au musée.</small>
    <div class="row">Munitions d’exercice <b>AP · HE</b></div>
    <div class="row">Missions solo réussies sur cette variante <b>${vehicleRecord(stats, vehicle).wins}</b></div>
    <div class="row">Record Iris <b>${stats.best ? duration(stats.best) : '—'}</b></div>
    <div class="actions">${btn('garage', 'Explorer le garage', 'garage', 'primary')}</div>`,
  )
}
export const portraits = {
  driver: new URL('./crew/driver.webp', import.meta.url).href,
  gunner: new URL('./crew/gunner.webp', import.meta.url).href,
  loader: new URL('./crew/loader.webp', import.meta.url).href,
  commander: new URL('./crew/commander.webp', import.meta.url).href,
}

function selectSeats(selected, crew, vehicle, s) {
  const members = rolesFor(vehicle).map((role) => {
    const current = role === selected
    const player = crew[role]
    const profile = PROFILES[role]
    const task = s?.crewAI?.[role]?.task
    const status = current ? 'Vous' : player ? 'Occupé' : s ? 'IA · ' + (CREW_TASKS[task] || 'Relève') : 'IA'
    const name = player && player !== 'Pris' ? player : profile.name
    const height = profile.height.toFixed(2).replace('.', ',') + ' m'
    return `<button data-act="role:${role}" aria-pressed="${current}" ${player && !current ? 'disabled' : ''}>
      <img src="${portraits[role]}" alt="" width="58" height="70" draggable="false">
      <span><b>${roles[role][0]}</b><span>${safe(name)}</span>
      <small>${safe(status)}${!s ? ' · ' + height : ''}</small></span></button>`
  })
  return `<div class="seats ${vehicle === 'belierA' ? 'automatic' : ''}">${members.join('')}</div>`
}
export function briefing(setup, touch, saved, stats = {}, automatic) {
  const { role, net, join, name, code, weather, livery, duel, team, lobby } = setup
  const { mode, operation, custom } = lobby || setup
  const { vehicle, occupied, mapId, branch } = boarding(setup)
  const rescue = setup.interventions
  const pair = join ? lobby?.floodExercise : setup.floodExercise
  const rescueName = setup.flood ? 'Relève après la crue' : 'Secours Aurore'
  const crossing = mapId === 'chaine'
  const stops = pair ? terrainFor(mapId).route.slice(0, 2) : getRoute(operation, custom, mapId, rescue)
  const crew = Object.fromEntries(occupied.map((seat) => [seat, 'Pris']))
  const mission = operationFor(operation)
  const manual = operation === 'custom'
  const minutes = rescue
    ? INTERVENTION_MINUTES
    : crossing
      ? 135
      : manual
        ? customMinutes(custom, mapId, stops)
        : mission.minutes
  const free = mode === 'training'
  const title = join
    ? 'Rejoindre un équipage'
    : pair
      ? 'Crue du Delta'
      : free
        ? 'Terrain d’essai'
        : rescue
          ? rescueName
          : crossing
            ? 'Grande traversée'
            : mission.title
  dialog(
    net
      ? duel && !join
        ? 'Duel · 2 équipages'
        : 'Réseau · 1 à 4 par équipage'
      : free
        ? 'Académie · Libre'
        : 'Campagne solo · limite de ' + minutes + ' min',
    title,
    `
    <div class="split">
      <div class="brief">
        ${net && import.meta.env?.MODE === 'vercel' ? '<small>Réseau expérimental · Sessions en mémoire, jusqu’à 5 minutes par connexion. Pour une mission longue, utilisez le serveur Node dédié.</small>' : ''}
        ${
          net
            ? `<div class="switch">${btn('create', 'Créer', '', join ? '' : 'on')}${btn('join', 'Rejoindre', '', join ? 'on' : '')}</div>
          <div class="fields"><label>Indicatif<input type="text" id="playerName" maxlength="20" placeholder="Pilote" autocomplete="off"></label>${join ? '<label>Code du groupe<input type="text" maxlength="5" autocomplete="off" id="code" placeholder="ABCDE"></label>' : ''}</div>`
            : ''
        }
        ${join ? `<label class="row">Équipage<select id="team"><option value="A">${lobby?.platoon ? 'Peloton · A' : lobby?.occupied.B ? 'Duel · A' : 'Coopération / A'}</option>${!lobby || lobby.occupied.B ? `<option value="B" ${team === 'B' ? 'selected' : ''}>${lobby?.platoon ? 'Peloton · B' : 'Duel · B'}</option>` : ''}</select></label>` : ''}
        ${missionPicker(setup)}
        ${!net && !free ? `<div class="longRoutes specials" aria-label="Missions spéciales"><button data-act="interventions" aria-pressed="${!!rescue && !setup.flood}">Secours Aurore <b>Delta · dépannage</b></button><button data-act="flood" aria-pressed="${!!setup.flood}">Relève après la crue <b>Delta · deux véhicules</b></button><button data-act="veille" aria-pressed="${operation === 'veille'}">Les Feux du col <b>Cimes · nuit sous la neige</b></button><button data-act="traverse" aria-pressed="${crossing}">Grande traversée <b>La Chaîne · 256 km²</b></button></div>` : ''}
        ${automatic && !net && !free ? btn('autoRestore', 'Reprise auto · ' + runName(automatic.s) + ' · ' + terrainFor(automatic.s.mapId).name + ' · ' + duration(automatic.s.time), 'solo', 'saved') : ''}
        <p>${
          join
            ? lobby
              ? `Bélier 04${vehicle === 'belierA' ? ' A' : ''} · ${terrainFor(mapId).name} · ${pair ? 'Crue du Delta' : free ? 'Terrain d’essai' : rescue ? rescueName : crossing ? 'Grande traversée' : mission.title}`
              : 'Entrez le code du groupe pour voir le véhicule et les places disponibles.'
            : pair
              ? 'Du sas de l’Écluse aux Docks, les deux équipages se partagent la route.'
              : free
                ? 'Trois cibles réarmables et munitions illimitées. La carte permet de choisir une des huit haltes pour le conducteur IA. Restez trois secondes à moins de 25 m de chaque repère pour le carnet.'
                : manual
                  ? tasks[custom.task] +
                    ' ' +
                    custom.sites.length * custom.count +
                    ' disques · ' +
                    minutes +
                    ' min.'
                  : rescue
                    ? setup.flood
                      ? 'L’eau monte sur la bretelle du Delta. À la première halte, ouvrez M pour répartir le balisage et le transport. À l’écluse, descendez avec E puis utilisez R près du piquet jaune.'
                      : 'Aurore est en panne. Ouvrez la carte (M) pour répartir les tâches, puis choisissez le passage et l’équipe à évacuer. Descendez avec E et intervenez avec R. Aux jumelles du chef (V), relevez le sémaphore.' +
                        (stats.waitingTeam ? ' Priorité à ' + stats.waitingTeam + '.' : '')
                    : (crossing
                        ? 'Douze étapes et onze bifurcations par sens. B change la prochaine voie. Comptez environ 1 h 35 à 1 h 45 avec le pilote IA. '
                        : '') + missionBrief(operation, mapId, weather)
        }</p>
        ${
          !join
            ? `<div class="conditions">${net ? `<select aria-label="Mode" id="mode"><option value="mission">Coopération</option><option value="duel" ${duel ? 'selected' : ''}>Duel chronométré</option><option value="platoon" ${setup.platoon && !pair ? 'selected' : ''}>Peloton · Deux chars</option><option value="floodPair" ${pair ? 'selected' : ''}>Crue · Deux équipages</option><option value="training" ${free && !setup.platoon ? 'selected' : ''}>Académie</option></select>` : 'Conditions'}
        <select id="weather" aria-label="Conditions" ${operation === 'veille' || pair ? 'disabled' : ''}>${Object.entries(
          {
            clear: 'Temps clair',
            rain: mapId === 'cimes' ? 'Neige' : 'Pluie',
            dusk: 'Crépuscule',
            night: mapId === 'cimes' ? 'Nuit sous la neige' : 'Nuit',
          },
        )
          .map(([v, n]) => `<option value="${v}" ${v === weather ? 'selected' : ''}>${n}</option>`)
          .join('')}</select></div>`
            : ''
        }
        ${pair ? '<p>Relève du Delta · À l’Écluse, A sonde le piquet jaune et dépose le relais sur le socle bleu. Après le sondage, B pose les deux feux sur les socles blancs. E pour descendre, R pour agir. Le transport attend les deux équipes à bord. L’IA prend une équipe absente après 45 s.</p>' : net && setup.platoon && !join ? '<p>Peloton · Le char B attend devant le hangar. Texte et voix relient les deux équipages. Frein de sécurité tant qu’un équipier reste à pied.</p>' : ''}
        ${net && duel && !join ? '<p>Vous pilotez le char A. Un adversaire rejoint le char B avec votre code. Le premier équipage qui termine sa mission sur le parcours parallèle l’emporte.</p>' : ''}
        ${join ? '' : fleet(setup.vehicle) + paintPicker(livery)}
        <label class="row">Mode Débutant<input type="checkbox" data-pref="beginner" ${setup.beginner ? 'checked' : ''}><i></i></label>
        <small>${setup.beginner ? 'Aide à la conduite, navigation sur pupitre et position sur carte.' : 'Simulation · Carte papier et guidage par le chef-pisteur. H rappelle les commandes.'}</small>
        <h3>Choisissez votre poste</h3>${selectSeats(role, crew, vehicle)}
        <p class="roleDesc">${!role ? 'Équipage complet. Vérifiez les places ou changez d’équipe.' : vehicle === 'belierA' && role === 'gunner' ? 'Visez les disques à la lunette. A et D sélectionnent AP ou HE pour le prochain cycle automatique.' : roles[role][1]}</p>${touch || !role ? '' : keyRow(free && ['loader', 'gunner'].includes(role) ? [['O', 'Départ'], ...keys[role]] : keys[role])}
        <small>L’IA occupe chaque poste libre. ${touch ? 'Choisissez un poste dans le menu de pause.' : 'Changez de place avec les touches ' + (vehicle === 'belierA' ? '1, 2 et 4.' : '1 à 4.')}</small>
      </div>
      ${mapPanel({ mapId, branch, mode, join: join || pair || operation === 'veille', stops, rescue })}
    </div>
    ${saved && !net && !free ? btn('restore', 'Reprendre ' + runName(saved.s) + ' · ' + terrainFor(saved.s.mapId).name + ' · ' + duration(saved.s.time) + ' · ' + roles[saved.role][0], 'solo', 'saved') : ''}
    <div class="actions">${btn('back', 'Retour', 'back', 'flat')}${btn('deploy', net ? (join ? (role ? 'Rejoindre' : 'Actualiser') : 'Créer et embarquer') : 'Embarquer', 'next', 'primary')}</div>`,
    true,
  )
  if (net) $('#playerName').value = name
  if (join) $('#code').value = code
  drawMap($('.map'), pair ? 'floodPair' : mode, null, stops, mapId, branch, surveyKeys(stats, mapId))
}

export function duration(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(' : ')
}
export function runName(s) {
  return s.floodExercise
    ? 'Crue du Delta'
    : s.interventions
      ? s.flood
        ? 'Relève après la crue'
        : 'Secours Aurore'
      : s.mapId === 'chaine'
        ? 'Grande traversée'
        : operationFor(s.operation).title
}
function rescuePanel(s, orders = false) {
  if (!s.interventions) return ''
  const status = s.recovered
    ? 'Bélier récupéré'
    : s.towing
      ? 'Remorquage en cours'
      : s.hooked
        ? 'Treuil accroché'
        : s.truckFault
          ? 'Aurore en panne'
          : 'Aurore'
  return `<h3>${status}</h3>
 ${s.flood && !s.duty && s.goal.task === 'truck' && s.arrived && !interventionActions(s).length ? '<p>Aurore termine sa manœuvre. Reprenez la partie, attendez son arrêt puis rouvrez la carte pour répartir les tâches.</p>' : ''}
 ${s.crossing ? `<div class="row">Passage par ${s.crossing === 'bac' ? 'le bac' : 'la digue'}<b>+${Math.ceil(s.delay)} s</b></div>` : ''}
 ${s.evacuated ? `<div class="row">${safe(s.evacuated)} ${s.refugeDone ? 'au refuge' : 'à bord'}<b>${safe(s.waitingTeam)} en attente</b></div>` : ''}
 ${
   orders
     ? interventionActions(s)
         .map(({ id, label }) => btn('field:' + id, label, 'next', 'saved'))
         .join('')
     : ''
 }`
}
function diagnostics(scene) {
  const d = scene?.diagnostics?.()
  if (!d) return ''
  const { timing: t } = d
  const ms = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' ms'
  return `<details class="diagnostics"><summary>Performances · ${d.pipeline}</summary>
    <p>${d.width} × ${d.height} px${d.software ? ' · rendu logiciel' : ''}<br>
    ${d.calls} appels de dessin · ${d.triangles.toLocaleString('fr-FR')} triangles · ${d.textures} textures</p>
    ${t ? `<small>Sur ${t.n} intervalles entre rendus WebGL, médiane de ${ms(t.median)} et 95ᵉ percentile de ${ms(t.p95)}.</small>` : ''}</details>`
}

// Les ordres restent disponibles à la carte même si les aides sont masquées.
function watchPanel(session, canChoose) {
  const { s, crew, role, outside } = session
  const list = readiness(s, outside ? { [role]: { outside: true } } : {})
  const prompt = canChoose
    ? [['I', 'Appel des postes'], ['U', 'Observer le fanion'], ...passageOrders(s, crew)]
    : []
  return `<section class="crew-check"><h3>Quart de bord</h3>
    <p>${safe(markerText(s))}</p>
    ${list.map((item) => `<div class="row"><span>${safe(item.text)}</span><b>${item.role === role ? 'Vous' : crew?.[item.role] ? 'Équipier' : 'IA'}</b></div>`).join('')}
    ${s.handoff ? `<small>${duration(s.handoff.time)} · ${safe(s.handoff.text)}</small>` : ''}
    ${prompt.length ? '<div class="drills">' + prompt.map(([key, label]) => btn('dispatch:' + key, key + ' · ' + label, '', 'flat')).join('') + '</div>' : ''}
    </section>`
}

export function pause(session, map = false) {
  const { s, role, outside, crew, code } = session
  const beginner = session.prefs?.beginner === true
  const screenRole = outside ? 'outside' : role
  const training = s.mode === 'training'
  const visits = surveyKeys(session.survey?.log ?? {}, s.mapId)
  const terrain = terrainFor(s.mapId)
  const next = nextBranch(s, terrain)
  const canChoose = !outside && (role === 'commander' || !crew?.commander)
  const title = s.workshop ? 'Atelier du parc' : map ? 'Carte de bord' : code ? 'Équipage' : 'Pause'
  const tag =
    terrainFor(s.mapId).name +
    ' · ' +
    (s.floodExercise ? 'Crue du Delta' : training ? 'Académie' : runName(s))
  dialog(
    tag + ' · ' + duration(s.time) + (training ? '' : ' / ' + duration(s.deadline)),
    title,
    `
    ${code ? `<div class="groupCode">Code du groupe <b>${code}</b> ${btn('copy', 'Copier')}<small id="crewLink" aria-live="polite">${safe(session.linkLabel)}</small>${session.voice?.controls() || ''}</div>` : ''}
    <div class="split ${map ? 'chart' : ''}">
      <div class="brief">
        <h3>${safe(s.goal?.label || tag)}</h3>
        <p>${session.base?.blind ? 'Diagnostic en cours.' : s.workshop ? '' : safe(s.objective) + '. '}${session.base?.blind ? '' : outside ? fieldHint(s, session.walker) || inspection(s, session.walker) : s.floodExercise ? '' : !beginner && role === 'driver' && !s.arrived && !s.incident ? 'U · Demander un repère au pisteur.' : hint(s, role)}</p>
        ${rescuePanel(s, !outside)}
        ${s.floodExercise ? '<h3>Relève de l’Écluse · Char ' + s.platoon.team + '</h3><small>Sondage ' + (s.sampled ? 'fait' : 'en attente') + ' · Relais ' + (s.transportReady ? 'posé' : 'en attente') + ' · Feux ' + s.stakes + '/2</small>' : reliefPanel(s, session.walker, beginner)}
        ${!session.base?.blind && !s.workshop ? cabinPanel(session) : ''}
        ${!session.base?.blind && (map || s.departure?.blocked || s.passage?.choice === 'ask') ? watchPanel(session, canChoose) : ''}
        ${!s.interventions && escorted(s) ? `<h3>Convoi Aurore · ${s.deliveries}/2 livraisons</h3><div class="row">${convoyLabel(s)}<b>${s.breaks} rupture(s)</b></div><small>Restez à moins de 125 m du camion. À bord, le conducteur le surveille avec V.</small>` : ''}
        ${s.duel ? `<h3>Duel · Char ${s.duel.team}</h3><p>Adversaire · ${s.duel.rival.players} à bord · ${s.duel.rival.hits} cibles · ${Math.round(s.duel.rival.distance)} m</p>` : ''}
        ${
          map && !training
            ? `<div class="row">Étape ${s.stage + 1} / ${s.route.length}<b>${beginner ? Math.round(remainingMetres(s)).toLocaleString('fr-FR') + ' m par la route' : 'Carte papier'}</b></div>
          ${beginner && next ? `<small>Prochaine bifurcation · ${next.name}</small>` : ''}
          <small>Distance totale au départ</small>`
            : ''
        }
        ${map && !training ? forkControl(s.mapId, s.route, s.branch, s.operation === 'veille' || !canChoose || (s.interventions && !s.passedBridge)) : ''}
        ${
          training && map && canChoose && !s.floodExercise
            ? `<h3>Itinéraire libre</h3>
          <div class="picker"><select id="destination" aria-label="Destination">
            <option value="range">Pas de tir</option>
            ${terrain.route.map((p, i) => `<option value="${i}" ${String(i) === s.visit ? 'selected' : ''}>${p.label}</option>`).join('')}
          </select>${btn('visit', 'Départ', 'next', 'flat')}</div>
          <small>${beginner && s.visit ? Math.round(remainingMetres(s)).toLocaleString('fr-FR') + ' m par la route · ' : ''}${s.branch ? 'Voies secondaires' : 'Route principale'}</small>
          ${btn('branch', 'Changer d’itinéraire', '', 'saved')}`
            : ''
        }
        ${
          training && map && !s.floodExercise
            ? `<h3>Relevés · ${visits.length}/${terrain.survey.length}</h3><small>Restez 3 s à moins de 25 m de chaque repère à pied ou à l’arrêt.</small>${terrainFor(
                s.mapId,
              )
                .survey.map((p) => {
                  const { x, z } = session.walker ?? s
                  return `<div class="row">${p.label}<b>${visits.includes(p.kind) ? 'Relevé' : !beginner ? 'À relever' : Math.round(Math.hypot(x - p.x, z - p.z)) + ' m'}</b></div>`
                })
                .join('')}`
            : ''
        }
        ${session.base?.blind ? '' : service(s)}
        ${s.workshop ? '<h3>Entretien à pied</h3><p>Approchez du composant et appuyez sur R. Moteur à l’arrière, chenilles sur les flancs et radio à l’avant. Chaque révision est enregistrée séparément.</p>' + btn('park', 'Retour au parc', 'garage', 'flat') : ''}
        ${!map && training && !code && !s.workshop ? paintPicker(s.livery) : ''}
        ${
          outside && !map && training && !code && !s.workshop
            ? `<h3>Atelier mécanique</h3>${
                s.drill
                  ? btn('cancelDrill', 'Interrompre le contrôle', '', 'flat')
                  : s.incident
                    ? 'Panne en cours.'
                    : `<small>Simulez une panne, rejoignez le composant à pied et utilisez R pour le remettre en état.</small><div class="drills">${Object.entries(
                        stations,
                      )
                        .map(([v, n]) => btn('exercise:' + v, n.label, '', 'flat'))
                        .join('')}</div>`
              }`
            : ''
        }
        ${
          map && !session.base?.blind
            ? `<h3>Journal radio</h3><div class="log">${s.radio
                .slice(-6)
                .map((m) => `<p><b>${roles[m.role]?.[0] || 'Radio'}</b> ${safe(m.text)}</p>`)
                .join('')}</div>`
            : s.workshop
              ? keyRow([
                  ['ZQSD', 'Marcher'],
                  ['R', 'Réviser'],
                  ['C', 'Recentrer'],
                  ['H', 'Aide'],
                ])
              : `${selectSeats(role, crew, s.vehicle, s)}${keyRow(keys[screenRole])}
          ${keyRow([['M', 'Carte'], ['H', 'Aide'], ['E', outside ? 'Entrer' : 'Sortir à l’arrêt'], ['R', 'Réparer'], [s.vehicle === 'belierA' ? '1, 2, 4' : '1–4', 'Postes'], ['C', 'Recentrer'], ...(s.floodExercise ? [] : training ? [['T', 'Réarmer']] : [['B', 'Itinéraire']])])}
          <small>N déploie ou replie le marchepied. Appuyez sur Maj pour lever la trappe, puis maintenez Maj pour tirer la sangle. Relâchez pour la retenir. Faites glisser la vue pour regarder ou viser. Touchez les instruments pour les actionner.</small>`
        }
        ${!map ? (session.base?.panel() ?? '') : ''}
        ${!map ? trialPanel(session) : ''}
        ${!map ? diagnostics(session.scene) : ''}
      </div>
      ${map ? mapCanvas : '<div class="watch-column">' + mapCanvas + reviewPanel(session) + '</div>'}
    </div>
    ${code ? `<form id="radio"><input aria-label="Interphone" placeholder="Message à l’équipage" maxlength="100" required autocomplete="off"><button>Envoyer</button></form>` : ''}
    <div class="actions wrap">${btn('leave', 'Quitter', '', 'flat')}${!code && !training ? btn('save', 'Sauvegarder', '', 'flat') : ''}${!code ? btn('photo', 'Photo', 'photo', 'flat') + (session.recorder.length > 2 ? btn('replay', 'Replay', 'replay', 'flat') + btn('archive', 'Archiver', 'replay', 'flat') : '') : ''}${btn('settings', 'Options', 'settings', 'flat')}${btn(map ? 'pause' : 'map', map ? 'Équipage' : 'Carte', map ? 'crew' : 'map', 'flat')}${btn('resume', 'Reprendre', 'solo', 'primary')}</div>`,
    true,
  )
  drawMap(
    $('.map'),
    s.mode,
    session.walker ? { ...s, x: session.walker.x, z: session.walker.z, yaw: session.view.yaw } : s,
    s.route,
    s.mapId,
    s.branch,
    visits,
    beginner,
  )
  if (!session.base?.blind && !s.workshop) bindCabin(session)
}
function roadRow(s) {
  const { total, managed } = roadTally(s)
  const watch = watchTally(s)
  if (!total && !watch.total) return ''
  const flags = watch.total
    ? `<div class="row">Fanions de veille relevés <b>${watch.seen} / ${watch.total}</b></div>`
    : ''
  const rounds = s.road.rounds ? ` · ${s.road.rounds} obus récupérés` : ''
  return `<div class="row">Imprévus de route maîtrisés <b>${managed} / ${total}${rounds}</b></div>${flags}`
}
export function report({ s, code, recorder }, log, awards = []) {
  const next = nextMission(sectorLog(log, s.mapId))
  const nextButton =
    !s.interventions && s.mapId !== 'chaine' && !code && s.phase === 'won' && next && s.operation !== 'custom'
  dialog(
    terrainFor(s.mapId).name + ' · ' + runName(s),
    s.duel
      ? s.duel.winner === 'draw'
        ? 'Match nul'
        : s.phase === 'won'
          ? 'Duel remporté'
          : 'Duel perdu'
      : s.phase === 'won'
        ? 'Mission accomplie'
        : 'Mission échouée',
    `
    <p>${safe(s.outcome)}</p>
    ${s.duel ? `<div class="row">Char adverse <b>${s.duel.rival.hits} cibles · ${Math.round(s.duel.rival.distance)} m</b></div>` : ''}
    <div class="row">Durée <b>${duration(s.time)}</b></div>
    <div class="row">Distance parcourue <b>${Math.round(s.distance)} m</b></div>
    <div class="row">Cibles atteintes <b>${s.hits} / ${s.targets.length}</b></div>
    ${rescuePanel(s)}
    ${!s.interventions && escorted(s) ? `<div class="row">Livraisons d’Aurore <b>${s.deliveries} / 2</b></div><div class="row">Ruptures de contact <b>${s.breaks}</b></div>` : ''}
    <div class="row">Tirs effectués <b>${s.shots}</b></div>
    ${s.resupplied ? `<div class="row">Munitions reçues à l’atelier <b>${s.resupplied}</b></div>` : ''}
    ${s.operation === 'traversee' && s.decision ? `<div class="row">Zone affaissée <b>${s.decision === 'detour' ? 'Contournée' : 'Chenilles touchées'}</b></div>` : ''}
    ${roadRow(s)}
    <div class="row">Réparations <b>${s.repairs || 0}</b></div>
    ${awards.map((id) => `<p class="earned">${icon('medal')} ${badges[id][0]}</p>`).join('')}
    ${!s.interventions && s.mapId !== 'chaine' && !next && s.phase === 'won' && s.operation !== 'custom' ? '<h3>Campagne du secteur terminée</h3>' : ''}
    ${!code && s.operation !== 'custom' ? service(s) + btn('maintain:' + s.vehicle, 'Réviser au garage', 'garage', 'flat') : ''}
    <div class="actions wrap">${btn('leave', 'Menu', 'back', 'flat')}${recorder.length > 2 ? btn('replay', 'Replay', 'replay', 'flat') + (!code ? btn('archive', 'Archiver', 'replay', 'flat') : '') : ''}${btn('again', 'Rejouer', 'solo', nextButton ? 'flat' : 'primary')}${nextButton ? btn('chapter:' + next.id, next.title, 'next', 'primary') : ''}</div>`,
    false,
    false,
  )
}
export function guide(session) {
  const { role, outside, s, code } = session
  const beginner = session.prefs?.beginner === true
  const screenRole = outside ? 'outside' : role
  const instruction =
    session.base?.hint() ||
    (outside ? fieldHint(s, session.walker) || inspection(s, session.walker) : hint(s, role))
  if (s.duel && (s.duel.status !== 'racing' || s.duel.eliminated))
    return (
      `<div><b>Groupe ${code} · Char ${s.duel.team}</b> ${instruction}</div>` +
      keyRow([['Échap', 'Équipage']])
    )
  const controls = [...keys[screenRole]]
  if (session.voice?.enabled) controls.unshift(['P', 'Maintenir pour parler'])
  if (outside && session.base?.signal) controls.unshift(['F', 'Signal'])
  if (!outside && role !== 'commander' && role !== 'driver' && s.hold) controls.unshift(['O', 'Départ'])
  if (!outside && role === 'gunner' && s.vehicle === 'belierA')
    controls.unshift(['A / D', 'AP / HE · ' + s.nextRound])
  if (screenRole === 'commander') {
    controls.splice(-2)
    controls.push(...ordersFor(s, session.crew))
  }
  if (
    !outside &&
    !s.floodExercise &&
    s.operation !== 'veille' &&
    (s.mode === 'mission' || s.visit) &&
    (role === 'commander' || !session.crew?.commander)
  )
    controls.push(['B', 'Itinéraire'])
  if (!outside && !s.workshop && (role === 'commander' || !session.crew?.commander)) {
    if (role !== 'commander') controls.unshift(...passageOrders(s, session.crew))
    if (s.hold || s.departure?.blocked) controls.push(['I', 'Appel'])
    if (role !== 'driver' && role !== 'commander' && s.marker && !s.marker.visible)
      controls.push(['U', 'Observer'])
  }
  if (s.drill || s.workshop) controls.pop()
  if (s.incident || s.workshop)
    controls.unshift([
      'R',
      s.interventions || s.floodExercise || s.operation === 'veille'
        ? 'Intervenir'
        : s.workshop
          ? 'Réviser ou régler la desserte'
          : 'Réparer',
    ])
  if (!outside && s.mode === 'training' && s.targets.length && s.targets.every((t) => t.down))
    controls.unshift(['T', 'Réarmer'])
  if (!beginner && !session.base?.lesson)
    return keyRow([...controls, ['M', 'Carte'], ['Échap', 'Menu'], ['H', 'Masquer']])
  return `<div>${code ? `<b>Groupe ${code}</b> · ` : ''}${instruction}</div>${keyRow([...controls, ['M', 'Carte'], ['Échap', 'Menu'], ['H', 'Masquer']])}`
}
export function touchControls(session) {
  const { role, outside, s, crew = {} } = session
  const screenRole = outside ? 'outside' : role
  const buttons = {
    driver: [
      ['F', 'Moteur'],
      ['V', 'Caméra arrière'],
      ['U', 'Appeler le pisteur'],
      ['Space', 'Frein'],
    ],
    commander: [
      ['F', 'Trappe'],
      ['V', 'Jumelles'],
      ['U', 'Guider'],
      ...(session.view?.optic
        ? [
            ['T', 'Photo'],
            ['+', 'Grossissement'],
          ]
        : []),
      ['O', 'Ordre'],
      ['Space', 'Radio'],
      ...ordersFor(s, crew),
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
  if (!outside && role === 'gunner' && s.vehicle === 'belierA') buttons.push(['A', 'AP'], ['D', 'HE'])
  if (!outside && role !== 'commander' && !crew.commander) buttons.push(...passageOrders(s, crew))
  if (outside && session.base?.signal) buttons.push(['F', 'Signal'])
  if (s.incident || outside)
    buttons.push([
      'R',
      s.interventions || s.floodExercise || s.operation === 'veille'
        ? 'Intervenir'
        : s.workshop
          ? 'Réviser ou régler la desserte'
          : 'Réparer',
    ])
  if (!outside && s.mode === 'training' && s.targets.length && s.targets.every((t) => t.down))
    buttons.push(['T', 'Réarmer'])
  const handling = outside
    ? ''
    : '<button data-act="tap:N">Marchepied</button><button data-strap aria-label="Maintenir pour tirer la sangle">Sangle</button>'
  if (
    !outside &&
    (s.micFault?.role === role || (s.silentDrill?.active && (role === 'commander' || !crew.commander)))
  )
    buttons.push(['G', 'Signal'])
  return `<div class="touch-top">${handling}${tool('map', 'Carte', 'map')}${tool('pause', 'Pause', 'pause')}</div>
    ${outside || role === 'driver' ? '<div id="stick"><i></i></div>' : ''}
    <div class="touch-bottom">${session.voice?.enabled ? '<button data-ptt>Parler</button>' : ''}${(s.drill || s.workshop ? buttons : [...buttons, ['E', outside ? 'Entrer' : 'Sortir']]).map(([key, title]) => btn('tap:' + key, title)).join('')}</div>`
}
