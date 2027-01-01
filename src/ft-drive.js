import * as T from 'three'
import { turretControl } from './turret-control.js'
import { createCourse, advanceCourse, instruction } from './ft-course.js'
import { createYard } from './ft-yard.js'
import { runningGear } from './ft-running-gear.js'

// Le modèle d'exposition et sa copie partagent les matériaux et les maillages.
// Seuls les objets de scène mobiles et les patins articulés sont temporaires.
export function launchTrial({ renderer, vehicle, soft, disposeTree, leave }) {
  const canvas = renderer.domElement
  const space = canvas.parentElement
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(82, 1, 0.006, 200)
  const model = vehicle.clone(true)
  const crew = {
    driver: model.getObjectByName('SOCKET_driver'),
    commander: model.getObjectByName('SOCKET_commander'),
  }
  const turn = turretControl(model.getObjectByName('PIVOT_TURRET'))
  if (!turn || !crew.driver || !crew.commander) throw Error('Points de visite du Renault FT manquants')
  const track = runningGear(model)
  createYard(scene, soft)
  const body = new T.Group()
  body.add(model)
  scene.add(body)
  const lamp = new T.PointLight(0xffe6c6, 0.64, 1.8, 1.36)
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
    new T.PlaneGeometry(3.2, 6.1),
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
  panel.innerHTML = `
    <style>
    #museum .ft-yard {position:fixed;inset:0;z-index:91;background:#171c15}
    #museum .ft-yard > :not(.ft-panel,canvas) {display:none}
    #museum .ft-yard canvas {mask-image:none}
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
    </style>
    <div class="ft-top"><div class="ft-brief"><small>Renault FT canon · 1918 · postes estimés</small><b></b></div>
      <button data-ft="retry" title="Recommencer · R">Recommencer</button><button data-ft="leave" title="Retour au musée · Échap">Musée</button></div>
    <div class="ft-bottom">
      <div class="ft-input"><button data-ft="driver">1 · Pilote</button><button data-ft="commander">2 · Chef</button><button data-ft="outside">V · Extérieur</button></div>
      <div class="ft-input"><button data-ft-key="ArrowLeft" aria-label="Tourner à gauche">◀</button><button data-ft-key="ArrowUp">Avancer</button><button data-ft-key="ArrowDown">Reculer</button><button data-ft-key="ArrowRight" aria-label="Tourner à droite">▶</button><button data-ft-key="Space">Freiner</button></div>
      <p></p>
    </div>`
  space.classList.add('ft-yard')
  space.append(panel)
  const title = panel.querySelector('b')
  const hint = panel.querySelector('p')
  const button = (name) => panel.querySelector('[data-ft="' + name + '"]')
  const control = (name) => panel.querySelector('[data-ft-key="' + name + '"]')
  const keys = new Set()
  const events = new AbortController()
  const opts = { signal: events.signal }
  const up = new T.Vector3(0, 1, 0)
  const look = new T.Vector3()
  let s = createCourse(),
    outside = false,
    drag = null,
    spin = 0,
    tilt = 0,
    frame,
    fence
  const gl = renderer.getContext()
  let now = performance.now()
  let previousPose
  const invalidate = () => {
    previousPose = null
  }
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
    button('driver').setAttribute('aria-pressed', String(driver))
    button('commander').setAttribute('aria-pressed', String(!driver))
    control('ArrowUp').hidden = control('ArrowDown').hidden = !driver
    control('Space').textContent = driver ? 'Freiner' : 'Observer'
    hint.textContent = driver
      ? 'ZQSD ou flèches pour conduire · Espace pour freiner · Glisser pour regarder'
      : 'Q / D ou flèches pour tourner la tourelle · Espace pour relever le signal'
    spin = tilt = 0
    keys.clear()
    canvas.dataset.ftView = outside ? 'outside' : s.station
    canvas.setAttribute(
      'aria-label',
      'Essai du Renault FT · ' + (outside ? 'Vue extérieure' : driver ? 'Conducteur' : 'Chef de char'),
    )
    canvas.focus({ preventScroll: true })
  }
  function command(name) {
    if (name === 'leave') return leave()
    if (name === 'outside') outside = !outside
    else {
      outside = false
      if (name === 'retry') s = createCourse()
      if (name === 'commander' || name === 'driver') s.station = name
    }
    view()
  }
  const shortcuts = { Digit1: 'driver', Digit2: 'commander', KeyV: 'outside', KeyR: 'retry', Escape: 'leave' }
  function keydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.code === 'Tab') return
    const action = shortcuts[event.code]
    if (action || /^(Arrow|Key[WAZSDQ]|Space)/.test(event.code)) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (action) {
        if (!event.repeat) command(action)
      } else keys.add(event.code)
    }
  }
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  const stop = () => {
    keys.clear()
    drag = null
    now = performance.now()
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
      if (!key) return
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
    const n = Math.ceil(elapsed * 60)
    for (let i = 0; i < n; i++) advanceCourse(s, input, elapsed / n)
    const text = instruction(s)
    if (title.textContent !== text) title.textContent = text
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
    const pose = [s.x, s.z, s.yaw, s.turret, s.station, outside, spin, tilt, canvas.width, canvas.height]
    if (previousPose && pose.every((v, i) => previousPose[i] === v)) return
    previousPose = pose
    body.position.set(s.x, 0, s.z)
    body.rotation.y = -s.yaw
    turn(T.MathUtils.radToDeg(s.turret))
    track.update(s)
    body.updateMatrixWorld(true)
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    lamp.visible = !outside
    if (outside) {
      const yaw = s.yaw + spin + (s.station === 'commander' ? s.turret : 0)
      camera.fov = 52
      camera.position.set(s.x - 6.3 * Math.sin(yaw), 3.3 + 2 * tilt, s.z + 6.3 * Math.cos(yaw))
      camera.lookAt(s.x + 2 * Math.sin(yaw), 0.78, s.z - 2 * Math.cos(yaw))
    } else {
      const seat = crew[s.station]
      seat.getWorldPosition(camera.position)
      look.set(0, 0, -1).transformDirection(seat.matrixWorld)
      camera.rotation.set(tilt - 0.035, Math.atan2(-look.x, -look.z) + spin, 0, 'YXZ')
      lamp.position.copy(camera.position).addScaledVector(up, -0.16)
      camera.fov = 82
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
      for (const key of ['ftStage', 'ftView', 'ftDistance', 'ftTurret', 'ftHeading'])
        delete canvas.dataset[key]
      model.removeFromParent()
      track.dispose()
      disposeTree(scene)
    },
  }
}
