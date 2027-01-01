import { $, btn, duration, roles } from './ui.js'
import { reviewReport, reviewStart } from './incident-review.js'
import { markerDelta, readReference } from './boarding-reference.js'
import { PROFILES } from './crew-profiles.js'

const clamp = (v, min, max) => Math.max(min, Math.min(v, max))
export function cinema(session, replay, close, notify, review = false) {
  const { scene, s, recorder, archive, fit, pair } = session
  const game = $('#game')
  const hud = [...game.children].filter((el) => el !== scene.canvas)
  const controls = document.createElement('div')
  controls.id = 'cinema'
  const opts = { outside: ['Extérieur'], aerial: ['Vue aérienne'], ...roles }
  const cargo = (name) => name === 'ramp' || name === 'bench'
  if (s.interventions) Object.assign(opts, { ramp: ['Aurore · Rampe'], bench: ['Aurore · Sous la bâche'] })
  if (s.vehicle === 'belierA') delete opts.loader
  const from = review ? reviewStart(recorder) : recorder.start
  let time = replay ? from : s.time,
    playing = replay && !fit,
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
   .filter((role) => PROFILES[role])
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
  if (session.savedRole && opts[session.savedRole]) pov.value = session.savedRole
  let remote,
    lead,
    lastSend = -Infinity
  if (pair && session.link) {
    lead = session.link.role === 'commander' && session.link.s.platoon.team === 'A'
    controls.insertAdjacentHTML(
      'beforeend',
      '<label class="show-support"><input id="sync-review" type="checkbox">' +
        (lead ? 'Animer le débriefing' : 'Suivre le chef A') +
        '</label>' +
        '<button class="flat" id="step-review" aria-label="Image suivante">+ 1 image</button>',
    )
    remote = $('#sync-review')
    event($('#step-review'), 'click', () => {
      setPlay(false)
      time = Math.min(recorder.end, time + 1 / 60)
    })
    event(remote, 'change', () => {
      for (const el of [seek, toggle, $('#rate'), $('#step-review')]) el.disabled = remote.checked && !lead
    })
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
  // Deux rendus de la même pose. Une copie 2D du premier point de vue
  // évite un second contexte WebGL et une seconde copie des modèles.
  let split, second, composition, readout, side, fitSeat, eye, cover, depth, baseline, delta
  const cameraNames = Object.entries(opts)
    .map(([v, [n]]) => '<option value="' + v + '">' + n + '</option>')
    .join('')
  if (review) {
    controls.insertAdjacentHTML(
      'beforeend',
      `
      <label class="show-support"><input type="checkbox" id="compare">Deux vues</label>
      <select id="second" aria-label="Seconde caméra" hidden>${cameraNames}</select>
      ${pair ? '<select id="filmTeam" aria-label="Char principal"><option value="A">Char A</option><option value="B">Char B</option></select>' : ''}`,
    )
    side = $('#filmTeam')
    split = $('#compare')
    second = $('#second')
    second.value = 'driver'
    composition = document.createElement('canvas')
    composition.id = 'comparison'
    readout = document.createElement('div')
    readout.id = 'camera-labels'
    readout.innerHTML = '<span></span><span></span>'
    game.append(composition, readout)
    const compare = () => {
      composition.hidden = readout.hidden = second.hidden = !split.checked
      if (split.checked && pov.value === second.value && !pair)
        second.value = pov.value === 'driver' ? 'outside' : 'driver'
    }
    split.checked = !!pair
    compare()
    event(split, 'change', compare)
  }
  if (fit) {
    controls.classList.add('fit')
    setPlay(false)
    pov.hidden = true
    lens.parentElement.hidden = true
    seek.step = 1 / 60
    controls.insertAdjacentHTML(
      'beforeend',
      `
      <button class="flat" id="prevPose" aria-label="Image précédente">−1</button>
      <button class="flat" id="nextPose" aria-label="Image suivante">+1</button>
      <select id="fitSeat" aria-label="Équipier">${Object.keys(opts)
        .filter((role) => PROFILES[role])
        .map(
          (role) =>
            '<option value="' + role + '">' + PROFILES[role].name + ' · ' + roles[role][0] + '</option>',
        )
        .join('')}</select>
      <label class="show-support"><input type="checkbox" id="boardEyes">Vue subjective</label>
      <label class="show-support"><input type="checkbox" id="fitCover">Housse</label>
      <aside id="review"><b>Contacts · 60 images/s</b><output></output>
      <button class="flat" id="referenceOpen">Comparer un relevé JSONL</button>
      <input hidden type="file" id="referenceFile" accept=".jsonl">
      <span id="poseDistance"></span><small>Vert • appui ou prise. Ambre et rouge • recouvrement estimé.</small></aside>`,
    )
    fitSeat = $('#fitSeat')
    fitSeat.value = fit
    eye = $('#boardEyes')
    cover = $('#fitCover')
    cover.checked = recorder.pose(0).weather === 'rain'
    depth = $('#review output')
    delta = $('#poseDistance')
    const file = $('#referenceFile'),
      open = $('#referenceOpen')
    event(open, 'click', () => {
      if (!baseline) return file.click()
      baseline = null
      file.value = delta.textContent = ''
      open.textContent = 'Comparer un relevé JSONL'
    })
    event(file, 'change', async () => {
      const source = file.files[0]
      if (!source) return
      setPlay(false)
      try {
        if (source.size > 20000000) throw new Error()
        baseline = readReference(await source.text(), s.vehicle, 60)
        open.textContent = 'Retirer la référence'
      } catch {
        file.value = ''
        delta.textContent = 'Choisissez un relevé JSONL du même véhicule, 60 images/s, 20 Mo maximum.'
      }
    })
    time = Math.min(recorder.end, 5.5)
    $('#rate').value = '.25'
    function jump(delta) {
      setPlay(false)
      time = clamp((Math.round(time * 60) + delta) / 60, 0, recorder.end)
      seek.value = time
    }
    event($('#prevPose'), 'click', () => jump(-1))
    event($('#nextPose'), 'click', () => jump(1))
    event(window, 'keydown', (e) => {
      if (
        !['ArrowLeft', 'ArrowRight'].includes(e.code) ||
        e.target.tagName === 'SELECT' ||
        e.target.tagName === 'INPUT'
      )
        return
      e.preventDefault()
      jump(e.code === 'ArrowRight' ? 1 : -1)
    })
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
    if (cargo(pov.value)) lens.value = pov.value === 'ramp' ? 42 : 49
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
      const cue = session.link?.cue
      if (remote?.checked && !lead && cue?.end === recorder.end) {
        const lag = Math.max(0, Math.min(0.35, (now - cue.at) / 1000))
        time = clamp(cue.time + (cue.playing ? lag * cue.rate : 0), from, recorder.end)
        if (playing !== cue.playing) setPlay(cue.playing)
        $('#rate').value = cue.rate === 0.25 ? '.25' : String(cue.rate)
      } else if (playing) time = Math.min(recorder.end, time + dt * Number($('#rate').value))
      if (remote?.checked && lead && now - lastSend >= 100) {
        lastSend = now
        session.link.send({
          type: 'screenCue',
          time,
          end: recorder.end,
          playing: playing && time < recorder.end,
          rate: Number($('#rate').value),
        })
      }
      if (time >= recorder.end) setPlay(false)
      seek.value = time
      $('.readout').textContent = fit
        ? 'Image ' + Math.round(time * 60) + ' · ' + time.toFixed(3) + ' s'
        : duration(time) +
          (review
            ? ',' +
              Math.floor((time % 1) * 100)
                .toString()
                .padStart(2, '0')
            : '')
    }
    const primary = side?.value ?? 'A'
    const opposite = primary === 'A' ? 'B' : 'A'
    const pose = replay ? (pair?.[primary] ?? recorder).pose(time) : s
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
      cargo: cargo(pov.value) ? pov.value : null,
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
    const role =
      aerial() || view.cargo ? 'outside' : view.portrait ? pov.value.slice('portrait-'.length) : pov.value
    if (fit)
      Object.assign(view, {
        boarding: Math.round(time * 60) / 60,
        diagnose: fitSeat.value,
        fitCover: cover.checked,
        boardEyes: eye.checked ? fitSeat.value : null,
      })
    const dual = split?.checked
    const vertical = innerWidth < innerHeight
    const surface = dual ? composition : scene.canvas
    if (dual) {
      view.aspect = (innerWidth / innerHeight) * (vertical ? 2 : 0.5)
      view.pairFirst = true
    }
    let drawn = scene.render(pose, role, view, playing ? dt : 0.016, null)
    if (drawn && fit) {
      const hits = scene.contacts
      depth.textContent = hits.length
        ? hits
            .map(
              (h) =>
                (h.intent ? h.intent + ' · ' : '') +
                h.limb +
                ' · ' +
                h.part +
                ' / ' +
                h.depth.toFixed(1) +
                ' mm',
            )
            .join('\n')
        : 'Aucune pénétration détectée'
      depth.dataset.frame = Math.round(time * 60)
      if (baseline) {
        const offsets = markerDelta(baseline, fitSeat.value, depth.dataset.frame, scene.landmarks)
        delta.textContent = !offsets
          ? 'Image absente du relevé.'
          : Object.keys(offsets).length
            ? Object.entries(offsets)
                .map(([name, mm]) => name + ' · ' + mm + ' mm')
                .join(' / ')
            : 'Aucun écart supérieur à 5 mm aux trois repères.'
      }
    }
    if (drawn && dual) {
      const { width: w, height: h } = scene.canvas
      if (composition.width !== w || composition.height !== h) {
        composition.width = w
        composition.height = h
      }
      const ctx = composition.getContext('2d', { alpha: false })
      const width = vertical ? w : Math.floor(w / 2),
        height = vertical ? Math.floor(h / 2) : h
      ctx.drawImage(scene.canvas, 0, 0, width, height)
      const otherPose = pair ? pair[opposite].pose(time) : pose
      const high = second.value === 'aerial'
      const secondView = {
        ...view,
        pairFirst: false,
        portrait: false,
        yaw: 0,
        pitch: 0,
        cargo: cargo(second.value) ? second.value : null,
        orbit: {
          rotation: high ? Math.PI : -0.66,
          zoom: high ? 92 : 9.6,
          tilt: high ? 0.54 : 0.3,
          focus: high ? null : otherPose.guide,
        },
      }
      drawn = scene.render(
        otherPose,
        high || secondView.cargo ? 'outside' : second.value,
        secondView,
        0,
        null,
      )
      if (drawn) {
        ctx.drawImage(scene.canvas, w - width, h - height, width, height)
        const title = (cam, team) => (pair ? 'Char ' + team + ' · ' : '') + cam.selectedOptions[0].text
        readout.children[0].textContent = title(pov, primary)
        readout.children[1].textContent = title(second, opposite)
        readout.dataset.time = time.toFixed(3)
      }
    }
    if (save && drawn) {
      save = false
      surface.toBlob((blob) => {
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
    composition?.remove()
    readout?.remove()
    hud.forEach((el, i) => (el.hidden = original[i]))
    game.inert = true
    $('#overlay').hidden = false
  }
}
