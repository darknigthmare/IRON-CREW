import { saveFieldLog, readFieldLog } from './field-log.js'
import { startTrial } from './hangar-trial.js'
import './watch.css'
import './cabin.css'
import { issueIntervention } from './interventions.js'
import { prepareVehicle, serviceComponent } from './fleet.js'
import { Survey, surveyCount } from './survey.js'
import { archiveFilm, listFilms, readFilm } from './archive.js'
import { duration, roles, safe, runName } from './ui.js'
import { terrainFor, isMapId } from './terrain.js'
import { hasEmbeddedModels } from './model-data.js'
import { boarding, lookupSeats } from './lobby.js'
import { exercise } from './workshop.js'
import { Controller } from './gamepad.js'
import { customEditor, career } from './academy.js'
import { readCheckpoint, record, readLog, operationFor, liveries } from './career.js'
import { DEFAULT_CUSTOM, validateCustom } from './missions.js'
import { cinema } from './cinema.js'
import './style.css'
import './play.css'
import './academy.css'
import { $, home, settings, spec, briefing, pause, report, dialog, btn } from './ui.js'
import { icon, ink, sparks } from './art.js'
import { ROLES, rolesFor } from './sim.js'
import { AudioRig } from './audio.js'

function read(key) {
  try {
    return JSON.parse(localStorage.getItem('iron04.' + key))
  } catch {
    return null
  }
}
function persist(key, value) {
  try {
    localStorage.setItem('iron04.' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
function checkpoint(slot = 'mission-v1') {
  return readCheckpoint(read(slot))
}
function saveRun(slot) {
  const { role, s, duty, runId } = session
  if (!persist(slot, { role, s, duty, runId })) return false
  saveFieldLog(slot, session).catch(() =>
    notify('Mission sauvegardée sans les films ni les photos. Stockage local indisponible.'),
  )
  return true
}
const touch = matchMedia('(pointer:coarse)').matches
const prefs = {
  quality: touch ? 0 : 3,
  beginner: false,
  captions: 1,
  boarding: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  voice: true,
  radioPriority: true,
  mono: false,
  persistentWear: false,
  volume: 0.55,
  mute: false,
  help: 1,
  shake: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  controller: true,
  adaptive: true,
  advanced: true,
  flashes: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  livery: 'olive',
  vehicle: 'belier',
  sensitivity: 1,
  touch,
}
const options = read('options') ?? {}
for (const [k, v] of Object.entries(prefs))
  if (typeof v === 'boolean' && typeof options[k] === 'boolean') prefs[k] = options[k]
if ([0, 1, 2, 3].includes(options.quality)) prefs.quality = options.quality
if (typeof options.captions === 'boolean') prefs.captions = options.captions ? 2 : 0
else if ([0, 1, 2].includes(options.captions)) prefs.captions = options.captions
if ([0, 1, 2].includes(options.help)) prefs.help = options.help
if (Number.isFinite(options.volume)) prefs.volume = Math.min(1, Math.max(0, options.volume))
if (Number.isFinite(options.sensitivity)) prefs.sensitivity = Math.min(2, Math.max(0.25, options.sensitivity))
if (['belier', 'belierA'].includes(options.vehicle)) prefs.vehicle = options.vehicle
if (typeof options.livery === 'string' && Object.hasOwn(liveries, options.livery))
  prefs.livery = options.livery
prefs.mapId = options.mapId !== 'chaine' && isMapId(options.mapId) ? options.mapId : 'orne'
const stats = readLog(read('stats'))
let draft, returnFromFilm, film
let museumCleanup, benchmarkCleanup
async function openMuseum() {
  if (location.protocol === 'file:' && !hasEmbeddedModels()) {
    screen = 'info'
    dialog(
      'Collection historique',
      'Musée des blindés',
      '<p>Les trente modèles 3D sont fournis dans l’archive complète. Démarrez son serveur avec Node.js, puis ouvrez le musée depuis le menu.</p>' +
        btn('back', 'Retour', 'back', 'flat'),
    )
    return
  }
  screen = 'museum-loading'
  dialog('Collection historique', 'Ouverture du musée', '<div class="load"></div>')
  try {
    const { museum } = await import('./museum.js')
    if (screen !== 'museum-loading') return
    $('#menu').hidden = true
    $('#cover').hidden = true
    $('#overlay').hidden = true
    screen = 'museum'
    museumCleanup = await museum(
      () => {
        museumCleanup = null
        home(prefs)
        screen = 'home'
      },
      prefs.beginner,
      audio,
    )
  } catch (error) {
    console.error(error)
    leave()
    notify('Le musée n’a pas pu démarrer. Vérifiez WebGL 2 et les fichiers de l’archive.')
  }
}
async function showArchives() {
  screen = 'archives'
  dialog('Carrière · Journal', 'Archives', '<div class="load"></div>')
  try {
    const films = await listFilms()
    if (screen !== 'archives') return
    const rows = films.map((item) => {
      const mark = item.events[item.focus]
      const title = item.mode === 'training' ? 'Académie' : runName(item)
      const date = new Date(item.id).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
      return btn(
        'film:' + Number(item.id),
        title +
          ' · ' +
          terrainFor(item.mapId).name +
          '<small>' +
          date +
          ' · ' +
          duration(item.end - item.start) +
          ' · ' +
          safe(mark.label) +
          ' · ' +
          roles[mark.role][0] +
          '</small>',
        'replay',
        'saved',
      )
    })
    dialog(
      'Carrière · Journal',
      'Archives',
      '<p>La pause et le bilan solo permettent d’archiver les deux dernières minutes. Cet appareil garde les six extraits les plus récents. La lecture se place sur la dernière panne.</p>' +
        (rows.join('') || '<p>Aucun extrait conservé.</p>') +
        btn('back', 'Journal', 'back', 'flat'),
    )
  } catch {
    if (screen === 'archives')
      dialog(
        'Journal',
        'Archives indisponibles',
        '<p>Autorisez le stockage local du navigateur pour retrouver vos extraits.</p>',
      )
  }
}
async function watchFilm(id) {
  screen = 'film-loading'
  dialog('Archives', 'Ouverture de l’extrait', '<div class="load"></div>')
  try {
    const [record, { createScene }] = await Promise.all([readFilm(id), import('./play.js')])
    if (screen !== 'film-loading') return
    sceneBuilder = createScene
    refreshScene(record.s.mapId)
    $('#cover').hidden = true
    $('#game').hidden = false
    returnFromFilm = 'archives'
    film = cinema({ ...record, scene }, true, closeFilm, notify)
    screen = 'cinema'
  } catch {
    if (screen !== 'film-loading') return
    $('#game').hidden = true
    $('#cover').hidden = false
    showArchives()
    notify('Lecture impossible. Vérifiez le stockage local et WebGL 2.')
  }
}
function closeFilm() {
  film?.()
  film = null
  screen = returnFromFilm
  if (screen === 'archives') {
    $('#game').hidden = true
    $('#cover').hidden = false
    showArchives()
  }
}
function refreshBriefing() {
  const top = $('.panel')?.scrollTop || 0
  const expanded = $('.atlas.expanded')
  setBriefing()
  if (expanded) action('foldMap')
  $('.panel').scrollTop = top
}
function edit() {
  const top = screen === 'custom' ? $('.panel').scrollTop : 0
  const expanded = $('.atlas.expanded')
  screen = 'custom'
  customEditor(draft, setup.mapId, setup.branch)
  if (expanded) action('foldMap')
  $('.panel').scrollTop = top
}
const audio = new AudioRig(prefs)
let screen = 'home',
  parent = 'home',
  session,
  scene,
  setup,
  messageTimer
const overlay = $('#overlay')
const notify = (message) => {
  const box = $('#notice')
  box.textContent = message
  box.hidden = false
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => (box.hidden = true), 3200)
}
function leave() {
  benchmarkCleanup?.()
  benchmarkCleanup = null
  museumCleanup?.()
  museumCleanup = null
  if (film) closeFilm()
  session?.end()
  audio.idle(true)
  session = null
  screen = 'home'
  home(prefs)
}
function configure(key, value) {
  prefs[key] = value
  if (key === 'controller' && !value && session) session.pad = null
  if (key === 'volume') prefs.mute = !value
  if (key === 'mute' && !value && !prefs.volume) prefs.volume = 0.55
  persist('options', prefs)
  audio.configure(prefs)
  if (screen === 'home') $('[data-act=volume]').innerHTML = icon(prefs.mute ? 'mute' : 'volume')
}
function previewGroup() {
  const group = setup
  const code = group.code
  if (!/^[A-Z0-9]{5}$/.test(code)) return
  lookupSeats(code, (result) => {
    if (screen !== 'briefing' || setup !== group || !group.join || code !== group.code) return
    if (result.type === 'error') return notify(result.message)
    if (result.type !== 'seats') return
    setup.lobby = result
    if (!result.occupied.B) setup.team = 'A'
    const focus = document.activeElement?.id
    refreshBriefing()
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true })
  })
}
function setBriefing() {
  const { free } = boarding(setup)
  if (!free.includes(setup.role)) setup.role = free.includes('gunner') ? 'gunner' : free[0] || null
  setup.standardMap = prefs.mapId
  setup.beginner = prefs.beginner
  screen = 'briefing'
  briefing(setup, prefs.touch, checkpoint(), stats, checkpoint('expedition-v1'))
}
function togglePause(map = false) {
  if (session?.view.boarding != null) session.endBoarding()
  if (!session) return
  screen = map ? 'map' : 'pause'
  session.pause()
  pause(session, map)
}
let sceneBuilder
function refreshScene(mapId = session?.s.mapId ?? boarding(setup).mapId) {
  if (scene && (scene.quality !== prefs.quality || scene.mapId !== mapId)) {
    scene.dispose()
    scene = null
  }
  scene ??= sceneBuilder($('#scene'), prefs, mapId)
}
function resume() {
  refreshScene()
  session.scene = scene
  overlay.hidden = true
  $('#game').inert = false
  screen = 'play'
  session.resume()
}
function finish() {
  if (film) closeFilm()
  const awards = record(stats, session)
  if (!persist('stats', stats))
    notify('Stockage local indisponible. Bilan conservé jusqu’à la fermeture du jeu.')
  if (session.s.phase === 'won') {
    for (const slot of ['mission-v1', 'expedition-v1'])
      if (checkpoint(slot)?.runId === session.runId) persist(slot, null)
  }
  screen = 'report'
  session.pause()
  report(session, stats, awards)
}
function disconnected(message) {
  if (!session) return
  const code = session.code
  if (code) {
    setup.team = session.s.duel?.team || session.s.platoon?.team || 'A'
    setup.lobby = null
    setup.code = code
    setup.role = session.role
    setup.join = true
  }
  leave()
  setBriefing()
  previewGroup()
  notify(message || 'Connexion interrompue. Rejoignez à nouveau le groupe.')
}
async function deploy(outside = false, saved = null) {
  if (setup.join && !/^[A-Z0-9]{5}$/.test(setup.code)) {
    notify('Saisissez les cinq caractères du code de groupe.')
    return
  }
  if (!setup.role) {
    previewGroup()
    return notify('Équipage complet. Vérification des places disponibles…')
  }
  persist('name', setup.name)
  screen = 'loading'
  dialog(
    boarding(setup).vehicle === 'belierA' ? 'Bélier 04 A' : 'Bélier 04',
    'Embarquement',
    '<div class="load"></div><p>Préparation du terrain et de l’équipage…</p>',
    false,
    false,
  )
  try {
    const { Play, createScene } = await import('./play.js')
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    if (screen !== 'loading') return
    sceneBuilder = createScene
    refreshScene()
    session = new Play(scene, prefs, audio, { notify, finish, disconnected, togglePause, configure })
    session.survey = new Survey(stats, (label, count) => {
      const stored = persist('stats', stats)
      notify(
        'Relevé · ' +
          label +
          ' · ' +
          count +
          '/' +
          surveyCount +
          (count === 9 ? ' · Éclaireur' : count === surveyCount ? ' · Veilleur' : '') +
          (stored ? '' : ' · Mémoire temporaire'),
      )
    })
    session.onCheckpoint = () => {
      if (!saveRun('expedition-v1')) notify('Sauvegarde automatique indisponible sur cet appareil.')
    }
    session.onService = (key) => {
      if (serviceComponent(stats, session.s.vehicle, key))
        notify(
          persist('stats', stats)
            ? 'Révision enregistrée dans le carnet du véhicule.'
            : 'Révision en mémoire temporaire.',
        )
    }
    const condition = !saved && prepareVehicle(stats, setup, prefs.persistentWear)
    await session.start({ ...setup, condition, waitingTeam: stats.waitingTeam }, outside, saved)
    if (saved?.slot && screen === 'loading')
      await readFieldLog(saved.slot, session).catch(() => notify('Reprise sans le carnet local.'))
    if (screen !== 'loading') return
    $('#cover').hidden = true
    $('#game').hidden = false
    resume()
  } catch (error) {
    console.error(error)
    if (screen !== 'loading') return
    leave()
    dialog(
      'Démarrage',
      'Session indisponible',
      `<p id="reason"></p><div class="actions">${btn('back', 'Menu', 'back', 'flat')}${btn('retry', 'Réessayer', 'next', 'primary')}</div>`,
    )
    $('#reason').textContent = error.message.includes('WebGL')
      ? 'Le rendu 3D nécessite WebGL 2. Vérifiez l’accélération graphique de votre navigateur.'
      : error.message
    screen = 'error'
  }
}
function back() {
  if (screen === 'benchmark') {
    benchmarkCleanup?.()
    benchmarkCleanup = null
    action('settings')
  } else if (screen === 'archives') action('tab:journal')
  else if (screen === 'museum') leave()
  else if (screen === 'cinema') closeFilm()
  else if (screen === 'custom') setBriefing()
  else if (screen === 'play') togglePause()
  else if (screen === 'settings' && session) togglePause(parent === 'map')
  else if (screen === 'map' || screen === 'pause') resume()
  else if (screen !== 'home') leave()
}
function regularOperation() {
  setup.flood = false
  setup.interventions = false
  if (setup.mapId === 'chaine') setup.mapId = prefs.mapId
}
function action(value) {
  const [a, arg] = value.split(':')
  switch (a) {
    case 'benchmark':
      if (session) break
      screen = 'benchmark'
      scene?.dispose()
      scene = null
      import('./benchmark.js')
        .then(({ openBenchmark }) => {
          if (screen === 'benchmark') benchmarkCleanup = openBenchmark()
        })
        .catch(() => {
          if (screen === 'benchmark') {
            back()
            notify('Banc graphique indisponible.')
          }
        })
      break
    case 'dispatch':
      if (session && ['I', 'U', 'J', 'K'].includes(arg)) {
        resume()
        session.command(arg)
      }
      break
    case 'field':
      if (session && issueIntervention(session.s, arg)) resume()
      break
    case 'veille':
      if (setup.net || setup.mode !== 'mission') break
      Object.assign(setup, {
        operation: 'veille',
        mapId: 'cimes',
        weather: 'night',
        branch: false,
        interventions: false,
        flood: false,
      })
      refreshBriefing()
      break
    case 'flood':
    case 'interventions':
    case 'traverse':
      if (setup.net || setup.mode !== 'mission') break
      setup.flood = a === 'flood'
      setup.interventions = a === 'interventions' || setup.flood
      setup.operation = setup.interventions ? 'escorte' : 'endurance'
      setup.mapId = setup.interventions ? 'delta' : 'chaine'
      setup.weather = setup.flood ? 'rain' : operationFor(setup.operation).weather
      setup.branch = false
      refreshBriefing()
      break
    case 'eyesBoard':
      if (session?.view.boarding != null) session.command('V')
      break
    case 'skipBoard':
      if (session?.view.boarding != null) session.endBoarding()
      break
    case 'base':
      if (session?.base?.action(arg)) resume()
      else if (session) pause(session)
      break
    case 'museum':
      openMuseum()
      break
    case 'back':
      back()
      break
    case 'settings':
      parent = screen
      screen = 'settings'
      settings(prefs, !session)
      $('#profileName').value = read('name') || ''
      break
    case 'volume':
      configure('mute', !prefs.mute)
      break
    case 'screen':
      if (document.fullscreenElement) document.exitFullscreen()
      else document.documentElement.requestFullscreen().catch(() => notify('Plein écran indisponible.'))
      break
    case 'spec':
      screen = 'spec'
      spec(stats, prefs.livery, prefs.vehicle)
      break
    case 'career':
    case 'tab':
      screen = 'career'
      career(stats, read('name'), arg, prefs.mapId)
      break
    case 'exercise':
      if (session && !session.code && exercise(session.s, session.walker, arg)) {
        session.introUntil = session.s.time + 45
        resume()
      }
      break
    case 'cancelDrill':
      if (session?.s.drill) {
        session.s.systems[session.s.drill] = 1
        Object.assign(session.s, { incident: false, repair: 0, drill: null, fault: null })
        resume()
      }
      break
    case 'archives':
      showArchives()
      break
    case 'film':
      watchFilm(Number(arg))
      break
    case 'archive':
      if (session && !session.code && session.recorder.length > 2)
        archiveFilm(session)
          .then(() => notify('Extrait enregistré dans Carrière → Archives.'))
          .catch(() => notify('Archivage impossible. Vérifiez l’espace et le stockage local.'))
      break
    case 'trial':
      if (startTrial(session, $('#trial-sky').value, $('#trial-fault').value)) resume()
      else notify('Terminez la manœuvre avant de recommencer.')
      break
    case 'pinFilm': {
      const top = $('.panel').scrollTop
      session.log.mark(session.recorder)
      pause(session)
      $('.panel').scrollTop = top
      notify('Instant épinglé au carnet de cette sortie.')
      break
    }
    case 'shareFilm':
      if (session.s.platoon && !session.send({ type: 'shareFilm' })) notify('Liaison indisponible.')
      break
    case 'pinView':
    case 'fitFilm':
    case 'sharedFilm':
    case 'photo':
    case 'incidentFilm':
    case 'replay': {
      let screening = session
      if (a === 'fitFilm') {
        screening = session.boardingReview()
      } else if (a === 'pinView' || a === 'incidentFilm' || a === 'sharedFilm') {
        const pair = a === 'sharedFilm' ? session.sharedFilm : null
        const recorder =
          a === 'pinView'
            ? session.log.all.find((e) => e.id === Number(arg))?.tape
            : a === 'sharedFilm'
              ? pair?.A
              : session.recorder.excerpt()
        if (!recorder?.length) return notify('Extrait indisponible.')
        const mark = a === 'pinView' ? session.log.all.find((e) => e.id === Number(arg)) : null
        screening = {
          scene: session.scene,
          recorder,
          s: recorder.at(0),
          pair,
          savedRole: mark?.role,
          link: pair ? session : null,
        }
      }
      returnFromFilm = screen
      screen = 'cinema'
      film = cinema(screening, a !== 'photo', closeFilm, notify, !['photo', 'replay', 'fitFilm'].includes(a))
      break
    }
    case 'exitCinema':
      closeFilm()
      break
    case 'again':
      setup = {
        ...setup,
        lobby: null,
        mapId: session.s.mapId,
        branch: session.s.branch,
        mode: session.s.mode,
        vehicle: session.s.vehicle,
        duel: !!session.s.duel,
        flood: !!session.s.flood,
        interventions: !!session.s.interventions,
        team: 'A',
        join: false,
        code: '',
        role: session.role,
        weather: session.s.night ? 'night' : (session.s.departureWeather ?? session.s.weather),
        operation: session.s.operation,
        livery: session.s.livery,
        custom: session.s.custom || setup.custom,
      }
      leave()
      setBriefing()
      break
    case 'foldMap': {
      const shown = $('.atlas').classList.toggle('expanded')
      const button = $('[data-act=foldMap]')
      button.setAttribute('aria-expanded', String(shown))
      button.textContent = shown ? 'Masquer' : 'Voir la carte'
      break
    }
    case 'sector': {
      if (!isMapId(arg)) return
      if (screen === 'career') {
        configure('mapId', arg)
        career(stats, read('name'), 'campaign', arg)
      } else if ((screen === 'briefing' || screen === 'custom') && !setup.join) {
        configure('mapId', arg)
        setup.flood = false
        setup.interventions = false
        if (setup.operation === 'veille' && arg !== 'cimes') {
          setup.operation = 'iris'
          setup.weather = 'clear'
        }
        setup.mapId = arg
        if (screen === 'briefing') refreshBriefing()
        else edit()
      }
      document.querySelector('[data-act="sector:' + arg + '"]')?.focus({ preventScroll: true })
      break
    }
    case 'visit': {
      const stop = $('#destination').value
      resume()
      session.command('visit:' + stop)
      break
    }
    case 'branch':
      if (screen === 'briefing' || screen === 'custom') {
        if (setup.join) break
        setup.branch = !setup.branch
        if (screen === 'briefing') refreshBriefing()
        else edit()
        document.querySelector('[data-act=branch]')?.focus({ preventScroll: true })
      } else if (session && !session.outside) {
        resume()
        session.command('B')
      }
      break
    case 'vehicle': {
      if (!['belier', 'belierA'].includes(arg)) return
      configure('vehicle', arg)
      if (screen === 'spec') spec(stats, prefs.livery, arg)
      else if (screen === 'briefing') {
        setup.vehicle = arg
        if (!rolesFor(arg).includes(setup.role)) setup.role = 'gunner'
        refreshBriefing()
      }
      break
    }
    case 'paint':
      if (!Object.hasOwn(liveries, arg)) return
      configure('livery', arg)
      if (screen === 'spec') spec(stats, arg, prefs.vehicle)
      else if (screen === 'pause' && session?.s.mode === 'training' && !session.code) {
        session.s.livery = arg
        setup.livery = arg
        resume()
      } else if (screen === 'briefing') {
        setup.livery = arg
        refreshBriefing()
      }
      break
    case 'longRoute':
      regularOperation()
      setup.operation = arg
      setup.weather = operationFor(arg).weather
      refreshBriefing()
      break
    case 'custom':
      regularOperation()
      draft = validateCustom(setup.custom)
      edit()
      break
    case 'stop': {
      const i = Number(arg)
      if (draft.sites.includes(i)) {
        if (draft.sites.length === 1) return notify('Gardez au moins une halte.')
        draft.sites = draft.sites.filter((v) => v !== i)
      } else if (draft.sites.length === 4)
        return notify('Quatre haltes maximum. Retirez une halte pour la remplacer.')
      else draft.sites.push(i)
      edit()
      break
    }
    case 'defaultRules':
      draft = validateCustom(DEFAULT_CUSTOM)
      edit()
      break
    case 'applyRules':
      setup.custom = validateCustom(draft, setup.mapId)
      if (!setup.custom) return notify('Parcours invalide.')
      setup.operation = 'custom'
      if (!persist('exercise', setup.custom))
        notify('Stockage indisponible, exercice conservé pour cette session.')
      setBriefing()
      break
    case 'park':
      leave()
      action('tab:park')
      break
    case 'maintain':
      if (!rolesFor(arg).length) return
      configure('vehicle', arg)
      action('garage:workshop')
      break
    case 'chapter':
      if (screen === 'report' && session && session.s.mapId !== 'chaine') configure('mapId', session.s.mapId)
    // fall through
    case 'aim':
    case 'solo':
    case 'crew':
    case 'garage':
      if (session) leave()
      if (a === 'crew' && location.protocol === 'file:') {
        screen = 'info'
        dialog(
          'Coopération',
          'Jeu en réseau',
          '<p>Pour jouer à plusieurs, démarrez le serveur fourni dans l’archive du projet et ouvrez le jeu depuis ce serveur. Les modes solo, garage et terrain d’essai fonctionnent hors ligne.</p>' +
            btn('back', 'Retour', 'back', 'flat'),
        )
        break
      }
      setup = {
        mapId: prefs.mapId,
        branch: false,
        weather: operationFor(arg).weather,
        operation: operationFor(arg).id,
        livery: prefs.livery,
        vehicle: prefs.vehicle,
        custom: validateCustom(read('exercise')) || validateCustom(DEFAULT_CUSTOM),
        workshop: a === 'garage' && arg === 'workshop',
        mode: ['aim', 'garage'].includes(a) ? 'training' : 'mission',
        role: 'driver',
        net: a === 'crew',
        join: false,
        team: 'A',
        duel: false,
        code: '',
        name: read('name') || '',
      }
      if (a === 'chapter' && arg === 'custom') action('custom')
      else if (a === 'garage') deploy(true)
      else setBriefing()
      break
    case 'join':
    case 'create':
      setup.join = a === 'join'
      setup.lobby = null
      setBriefing()
      if (setup.join) previewGroup()
      break
    case 'role':
      if (!(session ? rolesFor(session.s.vehicle) : boarding(setup).free).includes(arg)) return
      if (session) {
        if (session.outside && !session.enter()) return
        session.changeRole(arg)
        resume()
      } else {
        const scroll = $('.panel').scrollTop
        setup.role = arg
        setBriefing()
        $('.panel').scrollTop = scroll
        $('[data-act="role:' + arg + '"]').focus({ preventScroll: true })
      }
      break
    case 'deploy':
      deploy()
      break
    case 'autoRestore':
    case 'restore':
      {
        const slot = a === 'restore' ? 'mission-v1' : 'expedition-v1'
        const saved = checkpoint(slot)
        if (!saved) return notify('Sauvegarde introuvable.')
        setup = {
          ...setup,
          mapId: saved.s.mapId,
          interventions: !!saved.s.interventions,
          flood: !!saved.s.flood,
          branch: saved.s.branch,
          vehicle: saved.s.vehicle,
          operation: saved.s.operation,
          custom: saved.s.custom || setup.custom,
          weather: saved.s.weather,
          livery: saved.s.livery,
          role: saved.role,
        }
        deploy(false, { ...saved, slot })
      }
      break
    case 'save': {
      const ok = saveRun('mission-v1')
      notify(
        ok
          ? 'Mission sauvegardée. Retrouvez-la dans Jouer en solo.'
          : 'Stockage indisponible sur cet appareil.',
      )
      break
    }
    case 'retry':
      setBriefing()
      break
    case 'pause':
      togglePause()
      break
    case 'map':
      togglePause(true)
      break
    case 'resume':
      resume()
      break
    case 'leave':
      leave()
      break
    case 'copy':
      if (navigator.clipboard)
        navigator.clipboard
          .writeText(session.code)
          .then(() => notify('Code copié.'))
          .catch(() => notify(session.code))
      else notify(session.code)
      break
    case 'tap':
      session.command(arg)
      break
  }
}
document.addEventListener('fullscreenchange', () => {
  const button = $('[data-act=screen]')
  if (button) button.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')
})
document.addEventListener('input', ({ target: t }) => {
  if (t.id === 'operation') {
    regularOperation()
    setup.operation = t.value
    setup.weather = operationFor(t.value).weather
    refreshBriefing()
  }
  if (screen === 'custom') {
    if (t.dataset.rule) draft[t.dataset.rule] = t.checked
    else if (['minutes', 'task', 'count'].includes(t.id))
      draft[t.id] = t.id === 'task' ? t.value : Number(t.value)
    else return
    edit()
  }
  if (t.id === 'mode') {
    setup.floodExercise = t.value === 'floodPair'
    setup.platoon = setup.floodExercise || t.value === 'platoon'
    if (setup.floodExercise) Object.assign(setup, { weather: 'rain', mapId: 'delta', branch: false })
    setup.duel = t.value === 'duel'
    setup.mode = setup.duel ? 'mission' : setup.platoon ? 'training' : t.value
    setBriefing()
  }
  if (t.id === 'team') {
    setup.team = t.value
    refreshBriefing()
    previewGroup()
  }
  if (t.id === 'weather') {
    setup.weather = t.value
    refreshBriefing()
    $('#weather').focus({ preventScroll: true })
  }
  if (t.id === 'code') {
    setup.code = t.value.toUpperCase().trim()
    if (setup.lobby) {
      setup.lobby = null
      refreshBriefing()
      $('#code').focus({ preventScroll: true })
    }
    previewGroup()
  }
  if (t.id === 'profileName') persist('name', t.value.trim())
  if (t.id === 'playerName') setup.name = t.value
  const key = t.dataset.pref
  if (key) {
    configure(key, t.type === 'checkbox' ? t.checked : Number(t.value))
    if (key === 'beginner') {
      if (screen === 'briefing') refreshBriefing()
      const help = document.querySelector('[data-pref="help"]')
      if (help) help.disabled = !prefs.beginner
    }
  }
})
document.addEventListener('submit', (event) => {
  if (event.target.id !== 'radio' || !session?.code) return
  event.preventDefault()
  const message = event.target.querySelector('input').value.trim()
  if (!message) return
  if (!session.send({ type: 'radio', text: message }))
    return notify('Interphone hors liaison. Réessayez après la reconnexion.')
  resume()
})
document.addEventListener('pointerdown', () => audio.unlock())
document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-act]')
  if (button) {
    audio.unlock()
    if (button.dataset.act !== 'volume') audio.click()
    action(button.dataset.act)
  } else if (e.target === overlay && screen !== 'loading') back()
})
document.addEventListener('keydown', (e) => {
  if (!e.repeat) audio.unlock()
  if (screen === 'cinema' || screen === 'museum') return
  if (screen === 'play' && session?.view.boarding != null && e.code === 'Escape') {
    session.endBoarding()
    return
  }
  if (e.code === 'Escape') {
    if (!e.repeat) back()
    return
  }
  if (screen === 'play') {
    if (e.key.toLowerCase() === 'm' && !e.repeat) togglePause(true)
    else session.keyDown(e)
    return
  }
  if (screen === 'map' && e.target.tagName !== 'INPUT' && e.key.toLowerCase() === 'm' && !e.repeat) resume()
  if (screen === 'home') {
    const choices = [...document.querySelectorAll('.choice')]
    const i = choices.indexOf(document.activeElement)
    if (['ArrowDown', 'ArrowUp'].includes(e.code)) {
      e.preventDefault()
      const next = ((i < 0 ? 0 : i) + (e.code === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
      choices[next].focus()
    }
    if (e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON') choices[0].click()
  } else if (screen === 'briefing') {
    if (
      ROLES[e.code.slice(5) - 1] &&
      e.code.startsWith('Digit') &&
      !['INPUT', 'SELECT'].includes(e.target.tagName)
    )
      action('role:' + ROLES[e.code.slice(5) - 1])
    if (e.code === 'Enter' && !['BUTTON', 'SELECT'].includes(document.activeElement.tagName)) deploy()
  }
})
document.addEventListener('keyup', (e) => session?.keyUp(e))
window.addEventListener('blur', () => session?.resetKeys())
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') togglePause()
})
window.addEventListener('pagehide', () => session?.end())
ink()
sparks($('#embers'))
home(prefs)

// A shared exhibit link must never interrupt a running game.
function openExhibitLink() {
  if (screen === 'home' && location.hash.startsWith('#musee/')) openMuseum()
}
window.addEventListener('hashchange', openExhibitLink)
openExhibitLink()

// Focus navigation works even before a world is loaded. Poll only while a
// standard controller is connected, independently of the WebGL frame rate.
const padReader = new Controller()
let poll
function gamepad() {
  const pad = Array.from(navigator.getGamepads?.() || []).find((p) => p?.mapping === 'standard')
  if (!pad) {
    clearInterval(poll)
    poll = null
    return
  }
  if (!prefs.controller || document.hidden) return
  const data = padReader.poll(pad)
  if (screen === 'play') {
    session.pad = data
    for (const key of data.press) {
      if (key === 'M' || key === 'Escape') {
        togglePause(key === 'M')
        return
      }
      if (key === 'Prev' || key === 'Next') {
        const available = rolesFor(session.s.vehicle)
        if (!session.outside || session.enter())
          session.changeRole(
            available[
              (available.indexOf(session.role) + (key === 'Next' ? 1 : -1) + available.length) %
                available.length
            ],
          )
      } else if (session.role === 'commander' && (key === 'A' || key === 'D')) {
        // Les deux boutons d'épaule sélectionnent les ordres du chef.
        session.command(key === 'A' ? 'L' : 'X')
      } else session.command(key === 'T' && session.s.mode === 'mission' ? 'B' : key)
    }
    return
  }
  for (const key of data.press) {
    if (key === 'E' || key === 'Escape') {
      back()
      return
    }
    const targets = [...document.querySelectorAll('button:not(:disabled), select, input')].filter(
      (el) => el.offsetWidth && !el.closest('[inert]'),
    )
    const current = document.activeElement
    const index = targets.indexOf(current)
    if (key === 'Space') {
      ;(index < 0 ? targets.find((t) => t.matches('.choice')) || targets[0] : current)?.click()
      return
    }
    if (key === 'R' || key === 'T') {
      const direction = key === 'T' ? 1 : -1
      targets[(Math.max(0, index) + direction + targets.length) % targets.length]?.focus()
    }
    if (key === 'Prev' || key === 'Next') {
      const direction = key === 'Next' ? 1 : -1
      if (current.tagName === 'SELECT') {
        current.selectedIndex = (current.selectedIndex + direction + current.length) % current.length
        const id = current.id
        current.dispatchEvent(new Event('input', { bubbles: true }))
        if (id) document.getElementById(id)?.focus()
      } else if (current.type === 'range') {
        direction > 0 ? current.stepUp() : current.stepDown()
        current.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }
  }
}
function connectPad() {
  poll ??= setInterval(gamepad, 1000 / 45)
}
window.addEventListener('gamepadconnected', connectPad)
window.addEventListener('gamepaddisconnected', () => {
  if (session) session.pad = null
})
try {
  if (Array.from(navigator.getGamepads?.() || []).some(Boolean)) connectPad()
} catch {}
