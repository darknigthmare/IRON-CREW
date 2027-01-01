import './style.css'
import './play.css'
import { $, home, settings, spec, briefing, pause, report, dialog, btn } from './ui.js'
import { icon, ink, sparks } from './art.js'
import { ROLES } from './sim.js'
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
function checkpoint() {
  const saved = read('mission-v1')
  if (ROLES.includes(saved?.role) && saved?.s?.mode === 'mission' && saved.s.phase === 'playing') return saved
}
const touch = matchMedia('(pointer:coarse)').matches
const prefs = {
  quality: touch ? 0 : 1,
  captions: true,
  voice: false,
  volume: 0.55,
  mute: false,
  help: 1,
  shake: true,
  sensitivity: 1,
  touch,
  ...read('options'),
}
const stats = { wins: 0, best: 0, ...read('stats') }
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
  session?.end()
  audio.idle()
  session = null
  screen = 'home'
  home(prefs)
}
function configure(key, value) {
  prefs[key] = value
  if (key === 'volume') prefs.mute = !value
  if (key === 'mute' && !value && !prefs.volume) prefs.volume = 0.55
  persist('options', prefs)
  audio.configure(prefs)
  if (screen === 'home') $('[data-act=volume]').innerHTML = icon(prefs.mute ? 'mute' : 'volume')
}
function setBriefing() {
  screen = 'briefing'
  briefing(setup, prefs.touch, checkpoint())
}
function togglePause(map = false) {
  if (!session) return
  screen = map ? 'map' : 'pause'
  session.pause()
  pause(session, map)
}
function resume() {
  overlay.hidden = true
  $('#game').inert = false
  screen = 'play'
  session.resume()
}
function finish() {
  if (session.s.phase === 'won') {
    stats.wins++
    stats.best = Math.min(stats.best || Infinity, session.s.time)
    persist('stats', stats)
  }
  screen = 'report'
  session.pause()
  report(session)
}
function disconnected(message) {
  if (!session) return
  const code = session.code
  if (code) {
    setup.code = code
    setup.role = session.role
    setup.join = true
  }
  leave()
  setBriefing()
  notify(message || 'Connexion interrompue. Rejoignez à nouveau le groupe.')
}
async function deploy(outside = false, saved = null) {
  if (setup.join && !/^[A-Z0-9]{5}$/.test(setup.code)) {
    notify('Saisissez les cinq caractères du code de groupe.')
    return
  }
  persist('name', setup.name)
  screen = 'loading'
  dialog(
    'Bélier 04',
    'Embarquement',
    '<div class="load"></div><p>Préparation du terrain et de l’équipage…</p>',
    false,
    false,
  )
  try {
    const { Play, createScene } = await import('./play.js')
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    if (screen !== 'loading') return
    scene ??= createScene($('#scene'), prefs)
    session = new Play(scene, prefs, audio, { notify, finish, disconnected, togglePause, configure })
    await session.start(setup, outside, saved)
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
  if (screen === 'play') togglePause()
  else if (screen === 'settings' && session) togglePause(parent === 'map')
  else if (screen === 'map' || screen === 'pause') resume()
  else if (screen !== 'home') leave()
}
function action(value) {
  const [a, arg] = value.split(':')
  switch (a) {
    case 'back':
      back()
      break
    case 'settings':
      parent = screen
      screen = 'settings'
      settings(prefs)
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
      spec(stats)
      break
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
        weather: 'clear',
        mode: ['aim', 'garage'].includes(a) ? 'training' : 'mission',
        role: 'driver',
        net: a === 'crew',
        join: false,
        code: '',
        name: read('name') || '',
      }
      if (a === 'garage') deploy(true)
      else setBriefing()
      break
    case 'join':
    case 'create':
      setup.join = a === 'join'
      setBriefing()
      break
    case 'role':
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
    case 'restore':
      deploy(false, checkpoint())
      break
    case 'save': {
      const ok = persist('mission-v1', { role: session.role, s: session.s })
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
  if (t.id === 'mode') {
    setup.mode = t.value
    setBriefing()
  }
  if (t.id === 'weather') setup.weather = t.value
  if (t.id === 'code') setup.code = t.value.toUpperCase().trim()
  if (t.id === 'playerName') setup.name = t.value
  const key = t.dataset.pref
  if (key) configure(key, t.type === 'checkbox' ? t.checked : Number(t.value))
})
document.addEventListener('submit', (event) => {
  if (event.target.id !== 'radio' || !session?.code) return
  event.preventDefault()
  const message = event.target.querySelector('input').value.trim()
  if (!message) return
  session.send({ type: 'radio', text: message })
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
    if (ROLES[e.code.slice(5) - 1] && e.code.startsWith('Digit') && e.target.tagName !== 'INPUT')
      action('role:' + ROLES[e.code.slice(5) - 1])
    if (e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON') deploy()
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
