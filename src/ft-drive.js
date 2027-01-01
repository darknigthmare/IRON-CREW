import * as T from 'three'
import { turretControl } from './turret-control.js'
import { createCourse, advanceCourse, instruction } from './ft-course.js'
import { createYard } from './ft-yard.js'
import { historicalTracks } from './historical-tracks.js'
import { mobility } from './historical-mobility.js'
import { startRun, advanceRun, strip } from './speed-run.js'
import { createStrip } from './speed-strip.js'
import { testInstruments, testMotor } from './speed-instruments.js'

const fmt = (value) => value.toFixed(1).replace('.', ',')
function report(s) {
  const splits = strip.splits
    .filter((m) => s.times[m])
    .map(
      (m) =>
        '<div><dt>' + m + ' m</dt><dd>' + fmt(s.times[m]) + ' s · ' + fmt(s.velocity[m]) + ' km/h</dd></div>',
    )
  return (
    '<small>Relevé de piste · modèle simulé</small><dl>' +
    '<div><dt>Pointe mesurée</dt><dd>' +
    fmt(s.peak) +
    ' km/h</dd></div>' +
    '<div><dt>Référence route</dt><dd>' +
    fmt(s.spec.road) +
    ' km/h</dd></div>' +
    '<div><dt>Parcours</dt><dd>' +
    fmt(s.distance) +
    ' m</dd></div>' +
    splits.join('') +
    (s.stop
      ? '<div><dt>Freinage à ' + fmt(s.stop.from) + ' km/h</dt><dd>' + fmt(s.stop.metres) + ' m</dd></div>'
      : '') +
    '<div><dt>Contacts</dt><dd>' +
    s.contacts +
    '</dd></div></dl>'
  )
}

// Le modèle d'exposition et sa copie partagent les matériaux et les maillages.
// Seuls les objets de scène mobiles et les patins articulés sont temporaires.
export function launchTrial({
  renderer,
  vehicle,
  soft,
  disposeTree,
  leave,
  item,
  run = false,
  beginner = false,
  audio,
}) {
  const canvas = renderer.domElement
  const space = canvas.parentElement
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(82, 1, 0.006, run ? 720 : 200)
  const model = vehicle.clone(true)
  const crew = {
    driver: model.getObjectByName('SOCKET_driver'),
    commander: model.getObjectByName('SOCKET_commander'),
  }
  const turn = turretControl(model.getObjectByName('PIVOT_TURRET'))
  if (!crew.driver || (!run && (!turn || !crew.commander))) throw Error('Poste indisponible')
  const track = historicalTracks(model)
  const spec = mobility[item.id]
  const dimensions = item.dimensions
  const name = item.name.split(' · ')[0] + ' · ' + item.year
  const hull = ['EXTERIOR_HULL', 'EXTERIOR_TURRET'].map((k) => model.getObjectByName(k)).filter(Boolean)
  const hollow = !!hull[0].userData.hollow
  const inside = ['INTERIOR_LAYOUT', 'INTERIOR_TURRET', 'LINER_HULL', 'LINER_TURRET']
    .map((k) => model.getObjectByName(k))
    .filter(Boolean)
  const start = () => (run ? startRun(item, track.gauge) : createCourse())
  const step = run ? advanceRun : advanceCourse
  let previousPose
  const invalidate = () => {
    previousPose = null
  }
  const lighting = run ? createStrip(scene, soft, invalidate) : null
  if (!run) createYard(scene, soft)
  if (run && !hollow) {
    // L'intérieur n'a pas d'ouverture directe. La piste est rendue une seule
    // fois dans l'optique, sans second rendu derrière les parois pleines.
    scene.traverse((n) => {
      if (n.isMesh) n.layers.set(1)
      if (n.isLight) n.layers.enable(1)
    })
  }
  const body = new T.Group()
  body.add(model)
  scene.add(body)
  const instruments = run ? testInstruments(body, crew.driver, spec.road, hollow, soft) : null
  const motor = testMotor(audio, spec.road, item.massTonnes)
  const lamp = new T.PointLight(0xffe6c6, run ? 0.28 : 0.64, 1.8, 1.36)
  scene.add(lamp)
  const shadowTexture = document.createElement('canvas')
  shadowTexture.width = shadowTexture.height = 128
  const ctx = shadowTexture.getContext('2d')
  const dark = ctx.createRadialGradient(64, 64, 14, 64, 64, 64)
  dark.addColorStop(0, '#000000d8')
  dark.addColorStop(0.64, '#00000099')
  dark.addColorStop(1, '#00000000')
  ctx.fillStyle = dark
  ctx.fillRect(0, 0, 128, 128)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.53 * dimensions.width, 1.33 * dimensions.lengthHull),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shadowTexture),
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.008
  body.add(shadow)
  const panel = document.createElement('div')
  panel.className = 'ft-panel'
  const details = run
    ? 'Mesures à 100, 400 et 1 000 m · B pour le bilan à l’arrêt · H pour les commandes'
    : 'Porte 1 · arrêt dans le cercle jaune · relevé du fanion bleu au poste 2 · porte 2 · arrêt dans le cercle blanc'

  panel.innerHTML = `
    <style>
    #museum .ft-yard {position:fixed;inset:0;z-index:91;background:#171c15}
    #museum .ft-yard > :not(.ft-panel,canvas) {display:none}
    #museum .ft-yard canvas {mask-image:none;outline:none}
    #museum .ft-panel {position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:space-between;color:#fff4da;background:linear-gradient(#1219128c,transparent 23%,transparent 73%,#10150ec9)}
    #museum .ft-panel button {pointer-events:auto;background:#182019e8;border:1px solid #fff3cc3b;touch-action:none;padding:6px 13px;font-size:15px}
    #museum .ft-panel button:is(:hover,[aria-pressed=true],:active) {color:#ffd47a;background:#322d1e;border-color:#ffc65f}
    #museum .ft-top,#museum .ft-bottom {display:flex;align-items:center;gap:6px;padding:clamp(8px,2.1vw,30px);flex-wrap:wrap}
    #museum .ft-brief {margin-right:auto;max-width:510px;background:#11180ff0;border-left:3px solid #efbc60;padding:10px 15px}
    #museum .ft-panel small {display:block;font:500 11px/1.5 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:#ffd47a}
    #museum .ft-panel b {font:600 clamp(17px,2vw,24px)/1.22 var(--cond)}
    #museum .ft-bottom {justify-content:center}
    #museum .ft-input {display:flex;gap:3px;flex-wrap:wrap;justify-content:center}
    #museum .ft-bottom p {text-align:center;flex-basis:100%;margin:1px;color:#fffbef;text-shadow:0 1px 3px #000;font:500 14px/1.4 Barlow,sans-serif}
    @media(max-width:680px),(max-height:490px) {
      #museum .ft-panel button {font-size:13px;min-height:36px;padding:5px 8px}
      #museum .ft-panel small {font-size:10px}
      #museum .ft-brief {padding:5px 9px}
      #museum .ft-top,#museum .ft-bottom {padding:8px;gap:3px}
      #museum .ft-bottom p{display:none}
    }
    #museum .ft-panel.quiet {background:none}
    #museum .ft-panel.quiet :is(.ft-brief,.ft-bottom p) {display:none}
    @media (pointer:fine) and (hover:hover) {
      #museum .ft-panel.quiet:not(.touch) :is(.ft-bottom,.ft-top) {display:none}
    }
    #museum .ft-report {pointer-events:auto;background:#11180ff5;position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:min(410px,93%);max-height:90%;overflow:auto;padding:21px;border-top:3px solid #efbc60}
    #museum .ft-report dl {margin-bottom:18px}
    #museum .ft-report button {width:100%}
    </style>
    <div class="ft-top"><div class="ft-brief"><small>${name} · postes estimés</small><b></b></div>
      <button data-ft="report" hidden>B · Bilan</button><button data-ft="retry" title="Recommencer · R">Recommencer</button><button data-ft="leave" title="Retour au musée · Échap">Musée</button></div>
    <div class="ft-bottom">
      <div class="ft-input"><button data-ft="driver">1 · Pilote</button><button data-ft="commander">2 · Chef</button><button data-ft="outside">V · Extérieur</button></div>
      <div class="ft-input"><button data-ft-key="ArrowLeft" aria-label="Tourner à gauche">◀</button><button data-ft-key="ArrowUp">Avancer</button><button data-ft-key="ArrowDown">Reculer</button><button data-ft-key="ArrowRight" aria-label="Tourner à droite">▶</button><button data-ft-key="Space">Freiner</button></div>
      <p></p>
    </div>
    <section class="ft-report" hidden><div></div><button data-ft="report">Fermer le bilan · B</button></section>`
  space.classList.add('ft-yard')
  space.append(panel)
  const title = panel.querySelector('b')
  const hint = panel.querySelector('p')
  const result = panel.querySelector('.ft-report')
  function showReport(on) {
    result.hidden = !on
    if (on) result.firstElementChild.innerHTML = report(s)
    keys.clear()
  }
  const button = (name) => panel.querySelector('[data-ft="' + name + '"]')
  const control = (name) => panel.querySelector('[data-ft-key="' + name + '"]')
  const keys = new Set()
  const events = new AbortController()
  const opts = { signal: events.signal }
  const up = new T.Vector3(0, 1, 0)
  const look = new T.Vector3()
  let s = start(),
    help = false,
    outside = false,
    drag = null,
    spin = 0,
    tilt = 0,
    frame,
    fence
  const gl = renderer.getContext()
  let now = performance.now()
  const resized = new ResizeObserver(invalidate)
  resized.observe(canvas)
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      fence = null
      invalidate()
    },
    opts,
  )
  const inert = []
  for (let root = space; root.id !== 'museum'; root = root.parentElement) {
    for (const node of root.parentElement.children) {
      if (node !== root && !node.inert) {
        node.inert = true
        inert.push(node)
      }
    }
  }

  function view() {
    const driver = s.station === 'driver'
    button('outside').setAttribute('aria-pressed', String(outside))
    button('outside').textContent = outside ? 'V · À bord' : 'V · Extérieur'
    button('commander').hidden = run
    button('report').hidden = !run
    for (const part of hull) part.visible = outside || hollow
    for (const part of inside) part.visible = !outside || hollow
    if (run) invalidate()
    button('driver').setAttribute('aria-pressed', String(driver))
    button('commander').setAttribute('aria-pressed', String(!driver))
    control('ArrowUp').hidden = control('ArrowDown').hidden = !driver
    control('Space').textContent = driver ? 'Freiner' : 'Observer'
    hint.textContent = driver
      ? 'ZQSD ou flèches · Espace pour freiner · V pour la vue · Échap pour quitter · H pour les commandes'
      : 'Q / D ou flèches pour tourner la tourelle · Espace pour relever le signal'
    spin = tilt = 0
    canvas.dataset.ftView = outside ? 'outside' : s.station
    canvas.setAttribute(
      'aria-label',
      'Essai · ' + name + ' · ' + (outside ? 'Vue extérieure' : driver ? 'Conducteur' : 'Chef de char'),
    )
    canvas.focus({ preventScroll: true })
  }
  function command(name) {
    if (name === 'leave') return leave()
    if (name === 'report') {
      if (run && !s.speed) showReport(result.hidden)
      return
    }
    if (!result.hidden) showReport(false)
    if (name === 'help') {
      help = !help
      return
    }
    if (run && name === 'commander') return
    if (name === 'outside') outside = !outside
    else {
      outside = false
      if (name === 'retry') {
        keys.clear()
        s = start()
        help = false
      }
      if (name === 'commander' || name === 'driver') {
        keys.clear()
        s.station = name
      }
    }
    view()
  }
  const shortcuts = {
    Digit1: 'driver',
    Digit2: 'commander',
    KeyV: 'outside',
    KeyR: 'retry',
    KeyB: 'report',
    KeyH: 'help',
    Escape: 'leave',
  }
  function keydown(event) {
    panel.classList.remove('touch')
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.code === 'Tab') return
    const action = shortcuts[event.code]
    if (action || /^(Arrow|Key[WAZSDQ]|Space)/.test(event.code)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (action) {
        if (!event.repeat) command(action)
      } else if (result.hidden) keys.add(event.code)
    }
  }
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  const stop = () => {
    keys.clear()
    drag = null
    now = performance.now()
    motor?.update(s, 0, outside)
  }
  window.addEventListener('blur', stop, opts)
  document.addEventListener('visibilitychange', stop, opts)
  panel.addEventListener(
    'click',
    (e) => {
      if (e.target.dataset.ft) command(e.target.dataset.ft)
    },
    opts,
  )
  panel.addEventListener(
    'pointerdown',
    (e) => {
      const key = e.target.dataset.ftKey
      if (!key || !result.hidden) return
      panel.classList.add('touch')
      e.preventDefault()
      e.target.setPointerCapture(e.pointerId)
      keys.add(key)
    },
    opts,
  )
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    panel.addEventListener(name, (e) => keys.delete(e.target.dataset.ftKey), opts)
    canvas.addEventListener(name, () => (drag = null), opts)
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      drag = e.pointerId
      canvas.setPointerCapture(drag)
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (drag !== e.pointerId) return
      spin -= e.movementX * 0.004
      tilt = T.MathUtils.clamp(tilt - e.movementY * 0.004, -1, 1)
    },
    opts,
  )
  function simulate() {
    const t = performance.now()
    const elapsed = document.hidden ? 0 : Math.min(0.5, (t - now) / 1000)
    now = t
    const down = (...codes) => Number(codes.some((key) => keys.has(key)))
    const input = {
      drive: down('KeyW', 'KeyZ', 'ArrowUp') - down('KeyS', 'ArrowDown'),
      steer: down('KeyD', 'ArrowRight') - down('KeyQ', 'KeyA', 'ArrowLeft'),
      brake: !!down('Space'),
    }
    const atEnd = s.stage === 4
    const n = result.hidden ? Math.ceil(elapsed * 60) : 0
    for (let i = 0; i < n; i++) step(s, input, elapsed / n)
    motor?.update(s, Math.abs(input.drive), outside)
    if (run && !atEnd && s.stage === 4) showReport(true)
    const quiet = !beginner && s.started && !help && s.stage !== 4
    panel.classList.toggle('quiet', quiet)
    if (!quiet) {
      const text = run
        ? beginner && s.started
          ? fmt(s.speed * 3.6) + ' km/h · ' + fmt(s.distance) + ' m'
          : details
        : beginner || s.stage === 4
          ? instruction(s)
          : details
      if (title.textContent !== text) title.textContent = text
    }
    if (run) {
      if (button('report').disabled !== !!s.speed) button('report').disabled = !!s.speed
      canvas.dataset.ftSpeed = (s.speed * 3.6).toFixed(2)
    }
    canvas.dataset.ftStage = s.stage
    canvas.dataset.ftDistance = s.distance.toFixed(2)
    canvas.dataset.ftTurret = Math.round(T.MathUtils.radToDeg(s.turret))
    canvas.dataset.ftHeading = Math.round(T.MathUtils.radToDeg(s.yaw))
  }
  function draw() {
    frame = requestAnimationFrame(draw)
    if (document.hidden || gl.isContextLost()) return
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return
      gl.deleteSync(fence)
      fence = null
    }
    const pose = [
      s.x,
      s.z,
      s.yaw,
      s.turret,
      s.station,
      s.speed,
      s.pitch?.toFixed(4),
      s.roll?.toFixed(4),
      outside,
      spin,
      tilt,
      canvas.width,
      canvas.height,
    ]
    if (previousPose && pose.every((v, i) => previousPose[i] === v)) return
    previousPose = pose
    body.position.set(s.x, 0, s.z)
    body.rotation.y = -s.yaw
    turn?.(T.MathUtils.radToDeg(s.turret))
    if (outside || hollow) track.update(s)
    body.updateMatrixWorld(true)
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    if (outside) camera.layers.enable(1)
    else camera.layers.disable(1)
    camera.near = outside ? 0.22 : 0.006
    lamp.visible = false
    lighting?.(s, false)
    instruments?.render(renderer, scene, s, !outside)
    lighting?.(s, !outside)
    lamp.visible = !outside
    if (outside) {
      const yaw = s.yaw + spin + (s.station === 'commander' ? s.turret : 0)
      camera.fov = 52
      const reach = (1.32 * (dimensions.lengthOverall || dimensions.lengthHull)) / Math.min(1, camera.aspect)
      camera.position.set(
        s.x - reach * Math.sin(yaw),
        dimensions.height * (1.59 + tilt * 0.8),
        s.z + reach * Math.cos(yaw),
      )
      camera.lookAt(s.x + 2 * Math.sin(yaw), dimensions.height * 0.39, s.z - 2 * Math.cos(yaw))
    } else {
      const seat = crew[s.station]
      seat.getWorldPosition(camera.position)
      look.set(0, 0, -1).transformDirection(seat.matrixWorld)
      camera.rotation.set(tilt - (run ? 0.279 : 0.035), Math.atan2(-look.x, -look.z) + spin, 0, 'YXZ')
      lamp.position.copy(camera.position).addScaledVector(up, -0.16)
      camera.fov = run ? 61 : 82
    }
    camera.updateProjectionMatrix()
    if (!soft) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    if (soft) {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
    }
  }
  view()
  simulate()
  const timer = setInterval(simulate, 1000 / 60)
  draw()
  return {
    keydown,
    dispose() {
      events.abort()
      resized.disconnect()
      for (const node of inert) node.inert = false
      clearInterval(timer)
      cancelAnimationFrame(frame)
      if (fence) gl.deleteSync(fence)
      space.classList.remove('ft-yard')
      panel.remove()
      for (const key of ['ftSpeed', 'ftStage', 'ftView', 'ftDistance', 'ftTurret', 'ftHeading'])
        delete canvas.dataset[key]
      model.removeFromParent()
      motor?.dispose()
      instruments?.dispose()
      track.dispose()
      disposeTree(scene)
    },
  }
}
