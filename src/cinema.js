import { $, btn, duration, roles } from './ui.js'
import { reviewReport, reviewStart } from './incident-review.js'
import { PROFILES } from './crew-profiles.js'

const clamp = (v, min, max) => Math.max(min, Math.min(v, max))
export function cinema(session, replay, close, notify, review = false) {
  const { scene, s, recorder, archive } = session
  const game = $('#game')
  const hud = [...game.children].filter((el) => el !== scene.canvas)
  const controls = document.createElement('div')
  controls.id = 'cinema'
  const opts = { outside: ['Extérieur'], aerial: ['Vue aérienne'], ...roles }
  if (s.vehicle === 'belierA') delete opts.loader
  const from = review ? reviewStart(recorder) : recorder.start
  let time = replay ? from : s.time,
    playing = replay,
    rotation = 0.78,
    tilt = 0.14,
    zoom = 9.8,
    yaw = 0,
    pitch = 0
  let previous = performance.now(),
    drag,
    frame,
    save = false
  const original = hud.map((el) => el.hidden)
  const abort = new AbortController()
  const event = (el, name, cb) => el.addEventListener(name, cb, { signal: abort.signal })
  hud.forEach((el) => (el.hidden = true))
  game.inert = false
  $('#overlay').hidden = true
  controls.innerHTML = `${btn('exitCinema', 'Retour', 'back', 'flat')}
 ${
   replay
     ? `<button class="flat" id="togglePlay">Pause</button>
 <span class="readout"></span>
 <input id="seek" type="range" min="${from}" max="${recorder.end}" step="0.01" value="${from}" aria-label="Temps">
 <select id="rate" aria-label="Vitesse"><option value=".25">× 0,25</option><option value="1" selected>× 1</option><option value="2">× 2</option><option value="4">× 4</option></select>`
     : ''
 }
 <select id="angle" aria-label="Caméra">${Object.entries(opts)
   .map(([v, [n]]) => `<option value="${v}">${n}</option>`)
   .join('')}<optgroup label="Portraits">${Object.keys(opts)
   .filter((role) => role !== 'outside' && role !== 'aerial')
   .map((role) => `<option value="portrait-${role}">${PROFILES[role].name} · ${opts[role][0]}</option>`)
   .join('')}</optgroup></select>
 <label>Zoom <input id="focal" type="range" min="28" max="90" value="49" aria-label="Angle de champ"></label>
 ${
   scene.canvas.dataset.metering === 'hdr'
     ? '<label>Exposition<input id="filmEv" type="range" min="-1.5" max="1.5" step="0.1" value="0" aria-label="Correction d’exposition en EV"><output for="filmEv">0 EV</output></label>'
     : ''
 }
 <button id="still" class="flat">Capturer</button>`
  document.body.append(controls)
  const lens = $('#focal'),
    pov = $('#angle'),
    ev = $('#filmEv'),
    seek = $('#seek'),
    toggle = $('#togglePlay')
  const aerial = () => pov.value === 'aerial'
  const portrait = () => pov.value.startsWith('portrait-')
  function setPlay(value) {
    playing = value
    toggle.textContent = playing ? 'Pause' : 'Lecture'
  }
  let diagnostic
  if (review) {
    $('#rate').value = '.25'
    controls.insertAdjacentHTML(
      'beforeend',
      '<label class="show-support"><input id="supports" type="checkbox" checked>Appuis</label><aside id="review"><b>Analyse du mouvement</b><output></output><small>Vert • appui  /  Ambre • en mouvement</small></aside>',
    )
    diagnostic = $('#review output')
    zoom = 9.6
    tilt = 0.32
  }
  let caption
  if (archive) {
    const events = document.createElement('select')
    events.setAttribute('aria-label', 'Événements')
    events.id = 'markers'
    for (const entry of archive.events) events.add(new Option(duration(entry.time) + ' · ' + entry.label))
    controls.insertBefore(events, pov)
    caption = document.createElement('output')
    caption.id = 'filmRadio'
    controls.append(caption)
    const jump = (index) => {
      const mark = archive.events[index]
      events.selectedIndex = index
      pov.value = mark.role
      time = mark.time
      seek.value = time
      yaw = pitch = 0
      setPlay(false)
    }
    jump(archive.focus)
    event(events, 'change', () => jump(events.selectedIndex))
  }
  if (replay) {
    event(toggle, 'click', () => {
      if (time >= recorder.end) time = from
      setPlay(!playing)
    })
    event(seek, 'input', () => {
      time = Number(seek.value)
      setPlay(false)
    })
  }
  event($('#still'), 'click', () => (save = true))
  if (ev)
    event(ev, 'input', () => {
      ev.nextElementSibling.value = Number(ev.value).toLocaleString('fr-FR') + ' EV'
    })
  const centre = () => {
    yaw = pitch = 0
  }
  event(pov, 'change', () => {
    centre()
    zoom = aerial() ? 92 : 9.8
    tilt = aerial() ? 0.54 : 0.14
    rotation = aerial() ? Math.PI : 0.78
  })
  event(scene.canvas, 'dblclick', centre)
  event(scene.canvas, 'wheel', (e) => {
    if (aerial()) zoom = clamp(zoom + e.deltaY * 0.09, 32, 175)
    else if (pov.value === 'outside') zoom = clamp(zoom + e.deltaY * 0.008, 4.4, 14)
    else lens.value = clamp(Number(lens.value) + e.deltaY * 0.05, 28, 90)
  })
  event(scene.canvas, 'pointerdown', (e) => {
    scene.canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY]
  })
  event(scene.canvas, 'pointermove', (e) => {
    if (!drag) return
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1]
    if (pov.value === 'outside' || aerial()) {
      rotation -= dx * 0.006
      tilt = clamp(tilt + dy * 0.005, aerial() ? 0.12 : -0.12, aerial() ? 1.55 : 1.25)
    } else {
      const rate = Number(lens.value) * 0.00009
      if (portrait()) {
        yaw = clamp(yaw + dx * rate * 0.45, -0.44, 0.44)
        pitch = clamp(pitch - dy * rate * 0.45, -0.16, 0.23)
      } else {
        yaw += dx * rate
        pitch = clamp(pitch - dy * rate, -1.31, 1.31)
      }
    }
    drag = [e.clientX, e.clientY]
  })
  event(scene.canvas, 'lostpointercapture', () => (drag = null))
  event(window, 'keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopImmediatePropagation()
      close()
    }
    if (e.code === 'Space' && replay && e.target.tagName !== 'BUTTON') {
      e.preventDefault()
      toggle.click()
    }
  })
  const render = (now) => {
    const dt = Math.max(0.001, Math.min((now - previous) / 1000, 0.4))
    previous = now
    if (replay) {
      if (playing) time = Math.min(recorder.end, time + dt * Number($('#rate').value))
      if (time >= recorder.end) setPlay(false)
      seek.value = time
      $('.readout').textContent = duration(time)
    }
    const pose = replay ? recorder.pose(time) : s
    if (diagnostic) {
      const result = reviewReport(pose)
      if (diagnostic.textContent !== result) diagnostic.textContent = result
      $('#review small').hidden = !$('#supports').checked
    }
    if (caption) {
      const line = pose.radio.at(-1)
      const message = line
        ? duration(line.time) + ' · ' + (roles[line.role]?.[0] ?? 'Radio') + ' · ' + line.text
        : ''
      if (caption.textContent !== message) caption.textContent = message
    }
    const view = {
      stable: true,
      shake: 0,
      optic: false,
      portrait: portrait(),
      contacts: review && $('#supports').checked,
      yaw,
      pitch,
      playing,
      ev: ev ? Number(ev.value) : 0,
      fov: Number(lens.value),
      orbit: {
        rotation,
        tilt,
        zoom,
        focus:
          review && !aerial()
            ? (pose.walkers?.[pose.recordedRole] ?? Object.values(pose.walkers ?? {})[0] ?? pose.guide)
            : null,
      },
    }
    const role = aerial() ? 'outside' : view.portrait ? pov.value.slice('portrait-'.length) : pov.value
    const drawn = scene.render(pose, role, view, playing ? dt : 0.016, null)
    if (save && drawn) {
      save = false
      scene.canvas.toBlob((blob) => {
        if (!blob) return notify('La capture a échoué.')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'IRON-CREW-' + s.mapId + '-' + Math.round(time * 1000) + '.png'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      })
    }
    frame = requestAnimationFrame(render)
  }
  frame = requestAnimationFrame(render)
  return () => {
    cancelAnimationFrame(frame)
    abort.abort()
    controls.remove()
    hud.forEach((el, i) => (el.hidden = original[i]))
    game.inert = true
    $('#overlay').hidden = false
  }
}
