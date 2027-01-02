import { canTransmit } from './crew-coordination.js'
import { binocularFov, opticalContact } from './pathfinder.js'
import { retreat } from './crew-world.js'
import { beginCrossing } from './access.js'
import { WatchLog, receiveFilm } from './watch-log.js'
import { loadTrolley, stepTrolley } from './trolley.js'
import { cabinKey } from './cabin-panel.js'
import { Base } from './base.js'
import { boardCamera, boardingDuration, boardingLine, boardingPose } from './boarding.js'
import { truckContact, truckPose } from './convoy.js'
import { placeTruck } from './world-convoy.js'
import { isVisit } from './free-drive.js'
import { currentLine, handoff } from './crew-briefing.js'
import { say } from './mission-flow.js'
import { advanceGait } from './footwork.js'
import { contactDisplay } from './incident-review.js'
import { createFootfalls } from './footfalls.js'
import { ordersFor, passageOrders } from './crew-roles.js'
import { PROFILES } from './crew-profiles.js'
import { crewUrl } from './lobby.js'
import { CrewLink } from './crew-link.js'
import { nearby, inspection } from './workshop.js'
import { weathering } from './weathering.js'
import { fieldBlocked, fieldAction } from './interventions.js'
import { Recorder } from './recorder.js'
import { pipeline } from './render.js'
import { Resolution, FrameTimes } from './resolution.js'
import { decodeSnapshot, SnapshotBuffer } from './net.js'
import * as T from 'three'
import { createTank } from './tank.js'
import { createWorld } from './world.js'
import { createSim, step, ROLES, rolesFor, TURN_RATE, LIFT_RATE } from './sim.js'
import { terrainFor } from './terrain.js'
import { $, roles, guide, touchControls, safe } from './ui.js'

const clamp = (x, max = 1) => Math.max(-max, Math.min(max, x))
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const worldStep = 1 / 60

// Des particules réutilisées pour chaque tir. L’impact vient du serveur,
// la lumière et les éclats sont purement visuels.
function effects(scene) {
  const img = document.createElement('canvas')
  img.width = img.height = 64
  const c = img.getContext('2d')
  const grad = c.createRadialGradient(32, 32, 1, 32, 32, 32)
  grad.addColorStop(0, '#fffae5')
  grad.addColorStop(0.4, '#ffe9c390')
  grad.addColorStop(1, '#eee0ce00')
  c.fillStyle = grad
  c.fillRect(0, 0, 64, 64)
  const texture = new T.CanvasTexture(img)
  const flash = new T.PointLight(0xff9d36, 0, 14)
  scene.add(flash)
  const puffs = Array.from({ length: 20 }, (_, i) => {
    const particle = new T.Sprite(
      new T.SpriteMaterial({
        map: texture,
        color: i < 4 ? 0xffac48 : 0xb69a7a,
        transparent: true,
        depthWrite: false,
      }),
    )
    scene.add(particle)
    return particle
  })
  return (s) => {
    const t = s.shot ? s.time - s.shot.time : 10
    flash.intensity = t < 0.18 ? 380 * (1 - t / 0.18) ** 2 : 0
    const a = s.yaw + s.turret
    flash.position.set(
      s.x + Math.sin(a) * 6,
      s.y + 2.25 + 6 * Math.sin(s.elevation + s.pitch),
      s.z - Math.cos(a) * 6,
    )
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i]
      const dust = i >= 14
      p.visible = dust ? Math.abs(s.speed) > 1.5 : t < 2
      if (!p.visible) continue
      if (dust) {
        const f = (i * 0.215 + s.time * 0.8) % 1
        const dx = (i % 2 ? 1 : -1) * 1.6,
          dz = (3 + f * 2) * Math.sign(s.speed)
        p.position.set(
          s.x + Math.cos(s.yaw) * dx - Math.sin(s.yaw) * dz,
          s.y + f,
          s.z + Math.cos(s.yaw) * dz + Math.sin(s.yaw) * dx,
        )
        p.scale.setScalar(1 + 2 * f)
        p.material.opacity = Math.min(0.22, Math.abs(s.speed) * 0.015) * (1 - f)
      } else {
        const spark = i < 4
        p.position.set(
          s.shot.x + Math.sin(i * 9) * t * 5,
          s.shot.y + t * (2 + (i % 4)),
          s.shot.z + Math.cos(i * 6) * t * 5,
        )
        p.material.opacity = Math.max(0, 1 - t * (spark ? 3 : 0.5))
        p.scale.setScalar(2.5 + t * 4)
      }
    }
  }
}

export function createScene(canvas, prefs, mapId = 'orne') {
  const { height } = terrainFor(mapId)
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  })
  if (!gl) throw Error('WebGL 2 indisponible')
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const soft = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const quality = prefs.quality === 3 ? (soft ? 1 : 2) : prefs.quality
  const cinematic = quality === 2
  const low = quality === 0 || (soft && !cinematic)
  const renderer = new T.WebGLRenderer({ canvas, context: gl })
  renderer.shadowMap.enabled = !low
  renderer.shadowMap.type = T.PCFShadowMap
  const camera = new T.PerspectiveCamera(73, 1, 0.022, 2400)
  const rearRotation = new T.Quaternion().setFromEuler(new T.Euler(-0.085, Math.PI, 0, 'YXZ'))
  const scene = new T.Scene()
  const world = createWorld(scene, { low, mapId, prefs, upload: (texture) => renderer.initTexture(texture) })
  const contacts = contactDisplay(T, scene)
  const tank = createTank(scene, { low })
  const truckFrame = new T.Group()
  const cargoTarget = new T.Vector3()
  let other
  const patina = weathering(tank)
  const post = pipeline(renderer, scene, camera, { low, cinematic, prefs })
  const adaptive = new Resolution()
  const cadence = new FrameTimes()
  renderer.info.autoReset = false
  const fx = effects(scene)
  const displays = {}
  tank.root.traverse((object) => {
    if (object.userData.console) displays[object.userData.console] = object
  })
  const ray = new T.Raycaster()
  function panelAction(role, x, y) {
    ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera)
    const hit = ray.intersectObject(displays[role], false)[0]
    if (!hit || hit.distance > 1.3) return null
    const { x: u, y: v } = hit.uv
    if (u < 0.18 && v > 0.79) return 'Y'
    if (role === 'commander') return u < 0.56 ? 'map' : v > 0.61 ? 'O' : v > 0.38 ? 'F' : 'Space'
    if (role === 'driver') return u > 0.76 ? 'F' : u > 0.43 ? 'map' : 'Space'
    if (role === 'loader') return u < 0.6 ? 'Space' : v > 0.5 ? 'A' : 'D'
    return 'V'
  }
  let fence
  let lost = false
  const interrupt = () => {
    lost = true
    fence = null
  }
  const restore = () => {
    post.restore()
    cadence.resume()
    lost = false
    resize()
  }
  canvas.addEventListener('webglcontextlost', interrupt)
  canvas.addEventListener('webglcontextrestored', restore)
  function resize() {
    const scale = soft
      ? Math.min(1, [520, 720, 1600][quality] / Math.max(innerWidth, innerHeight))
      : Math.min(
          devicePixelRatio,
          [0.78, 1.3, 1.85][quality],
          Math.sqrt([1150000, 2600000, 4200000][quality] / (innerWidth * innerHeight)),
        ) * (prefs.adaptive ? adaptive.scale : 1)
    renderer.setSize(innerWidth * scale, innerHeight * scale, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', resize)
  return {
    resize,
    canvas,
    panelAction,
    prepareBoarding: tank.prepareBoarding,
    get landmarks() {
      return tank.root.userData.landmarks
    },
    get contacts() {
      return tank.root.userData.contacts ?? []
    },
    footfalls: createFootfalls(scene, mapId),
    quality: prefs.quality,
    cadence,
    diagnostics() {
      const timing = cadence.summary()
      const { render, memory } = renderer.info
      return {
        timing,
        software: !!soft,
        pipeline: post.name,
        width: canvas.width,
        height: canvas.height,
        calls: render.calls,
        triangles: render.triangles,
        textures: memory.textures,
      }
    },
    mapId,
    dispose() {
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('webglcontextlost', interrupt)
      canvas.removeEventListener('webglcontextrestored', restore)
      if (fence) gl.deleteSync(fence)
      post.dispose()
      patina.dispose()
      scene.traverse((obj) => {
        obj.geometry?.dispose()
        obj.shadow?.dispose()
        if (obj.material)
          for (const m of [obj.material].flat()) {
            for (const value of Object.values(m)) if (value?.isTexture) value.dispose()
            m.dispose()
          }
        if (obj.isInstancedMesh) obj.dispose()
        if (obj.isSkinnedMesh) obj.skeleton.dispose()
      })
      renderer.dispose()
    },
    render(s, role, view, dt, walker) {
      if (lost) return false
      if (!soft && prefs.adaptive && !view.orbit && adaptive.observe(dt)) resize()
      // Do not queue more geometry while a software renderer is still busy.
      if (fence) {
        if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return
        gl.deleteSync(fence)
        fence = null
      }
      camera.aspect = view.aspect || innerWidth / innerHeight
      const rear = role === 'driver' && view.optic && !s.access?.crossings?.[role]
      camera.fov =
        view.boarding != null
          ? camera.aspect < 1
            ? 79
            : 53
          : view.fov || (rear ? 62 : view.optic ? 21 : role === 'outside' ? 59 : 73)
      if (camera.aspect < 1) camera.fov = Math.min(106, camera.fov / Math.sqrt(camera.aspect))
      if (role === 'commander' && view.optic) camera.fov = binocularFov(view.zoom, camera.aspect)
      camera.updateProjectionMatrix()
      if (walker) {
        camera.position.set(
          walker.x,
          height(walker.x, walker.z) + (walker.eyes ?? 1.62) + 0.025 * Math.sin(walker.stride * 3),
          walker.z,
        )
        camera.rotation.set(view.pitch, -view.yaw, 0, 'YXZ')
      }
      if (view.orbit && role === 'outside') {
        const { rotation, tilt, zoom, focus } = view.orbit
        const { heading, lead } = tank.orbit(s, rotation)
        const dist = zoom * Math.cos(tilt)
        const x = (focus?.x ?? s.x) + dist * Math.sin(heading),
          z = (focus?.z ?? s.z) - dist * Math.cos(heading)
        let y = Math.max(height(x, z) + 0.37, s.y + 1.6 + zoom * Math.sin(tilt))
        if (zoom > 25) {
          // Laisser passer le regard au-dessus du versant intermédiaire.
          // L'altitude locale ménage aussi un dégagement au-dessus des cimes.
          const aim = s.y + 1.53
          y = Math.max(y, height(x, z) + 19)
          for (let i = 1; i < 16; i++) {
            const t = i / 16
            const ground = height(s.x + (x - s.x) * t, s.z + (z - s.z) * t)
            y = Math.max(y, aim + (ground + 1 - aim) / t)
          }
        }
        camera.position.set(x, y, z)
        if (focus) camera.lookAt(focus.x, height(focus.x, focus.z) + 0.68, focus.z)
        else
          camera.lookAt(
            s.x + lead * Math.sin(s.yaw + s.turret),
            s.y + 1.53,
            s.z - lead * Math.cos(s.yaw + s.turret),
          )
      }
      if (view.boarding != null) boardCamera(camera, s, view.boarding)
      if (s.platoon?.other) {
        other ??= createTank(scene, { low: true, exterior: true })
        other.root.visible = true
        other.update({ ...s, ...s.platoon.other, platoon: null })
      } else if (other) other.root.visible = false
      patina.update(s)
      view.beginner = prefs.beginner === true
      tank.update(s, role, view, dt, camera)
      if (rear) {
        // Caméra solidaire de la plaque arrière, au-dessus des grilles.
        camera.position.set(0, 1.94, 3.78).applyMatrix4(tank.root.matrixWorld)
        camera.quaternion.copy(tank.root.quaternion).multiply(rearRotation)
      }
      if (view.cargo) {
        const pose = truckPose(s)
        if (pose) {
          // Le point de vue du camion conserve le dévers de l'essieu.
          placeTruck(truckFrame, pose, height)
          const bench = view.cargo === 'bench'
          if (bench) camera.position.set(0, 2.18, -4.76)
          else camera.position.set(-3.1, 2.52, -10.5)
          truckFrame.localToWorld(camera.position)
          camera.lookAt(
            truckFrame.localToWorld(cargoTarget.set(0, bench ? 2.16 : 1.52, bench ? -1.98 : -5.58)),
          )
          camera.rotateY(-view.yaw)
          camera.rotateX(view.pitch)
        }
      }
      camera.userData.fieldGlass = role === 'commander' && !!view.optic
      world.update(s, camera, dt)
      contacts(view.contacts)
      fx(s)
      renderer.info.reset()
      post.render(s, role, view, dt, prefs.adaptive ? adaptive.scale : 1)
      if (!view.orbit) cadence.submit(performance.now())
      if (canvas.dataset.pipeline !== post.name) {
        canvas.dataset.pipeline = post.name
        canvas.dataset.shadows = String(renderer.shadowMap.enabled)
        canvas.dataset.reflections = String(!!scene.environment)
      }
      if (soft && !view.pairFirst) {
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        gl.flush()
      }
      return true
    },
  }
}

const availableActions = {
  driver: { F: 'engine', Space: 'brake' },
  gunner: { Space: 'fire' },
  loader: { A: 'ap', D: 'he', Space: 'load' },
  commander: { F: 'hatch', O: 'order', Space: 'mark' },
}
const movementKeys = [
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyZ',
  'KeyQ',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]
const neutral = () => ({ drive: 0, steer: 0, turn: 0, lift: 0, actions: [] })
export class Play {
  constructor(scene, prefs, audio, callbacks) {
    Object.assign(this, { scene, prefs, audio, ...callbacks })
    this.keys = new Set()
    this.crew = {}
    this.recorder = new Recorder()
    this.log = new WatchLog()
    this.photos = []
    this.events = new AbortController()
    this.resetKeys()
    this.paused = true
    this.view = { yaw: 0, pitch: 0, optic: false, shake: 0 }
    this.budget = 0
    this.frame = this.frame.bind(this)
  }

  async start(setup, walk, saved) {
    this.runId = saved?.runId || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
    this.duty = saved?.duty || {}
    this.s = saved?.s ?? createSim(setup.mode, setup.weather, setup)
    if (!saved && !setup.net && setup.condition) {
      this.s.systems = { ...setup.condition }
      if (setup.workshop) this.s.workshop = true
    }
    if (this.s.workshop) loadTrolley(this.s)
    this.autoStage = this.s.stage
    this.autoTime = this.s.time
    this.seat(saved?.role ?? setup.role)
    if (setup.net) await this.connect(setup)
    this.recorder.add(this.s, this.role)
    if (walk) {
      this.walker = { x: 6.1, z: 812.7, stride: 0, eyes: PROFILES[this.role].eyes }
      this.view.yaw = Math.atan2(-6.1, -6.62)
      this.view.pitch = -0.024
    }
    if (!setup.net) this.base = new Base(this, !!walk)
    if (setup.net || (this.prefs.boarding && (saved || walk || setup.mode !== 'mission'))) {
      await this.scene.prepareBoarding(this.s.vehicle)
      if (this.ended) return
    }
    if (!setup.net && !saved && !walk && setup.mode === 'mission' && this.prefs.boarding) {
      await this.scene.prepareBoarding(this.s.vehicle)
      if (this.ended) return
      this.view.boarding = 0
      this.boardingSteps = {}
      this.boardingLine = null
      $('#eyesBoard').hidden = false
      $('#eyesBoard').textContent = 'Vue de ' + PROFILES[this.role].name + ' · V'
      $('#skipBoard').hidden = false
      $('#scene').dataset.boarding = 'true'
    }
    this.bindGestures()
    this.introUntil = this.s.time + 9
  }

  connect({
    code,
    role,
    mode,
    join,
    name,
    weather,
    operation,
    livery,
    vehicle,
    custom,
    duel,
    platoon,
    floodExercise,
    team,
    mapId,
    branch,
  }) {
    this.socket = new CrewLink(crewUrl(), {
      signal: this.events.signal,
      screenCue: (cue) => {
        if (this.sharedFilm?.A.end === cue.end) this.cue = { ...cue, at: performance.now() }
      },
      film: (packet) => {
        const tapes = receiveFilm(packet)
        if (!tapes || this.ended) return
        this.cue = null
        this.sharedFilm = tapes
        this.notify('Extrait du peloton disponible · Échap pour revoir les deux chars.')
        const button = document.querySelector('[data-act="sharedFilm"]')
        if (button) {
          button.disabled = false
          button.textContent = 'Voir le croisement · ' + tapes.A.end.toFixed(1) + ' s'
        }
      },
      canTalk: () =>
        canTransmit(this.s, this.role) && !this.paused && !this.ended && this.s.phase === 'playing',
      notify: this.notify,
      status: (text) => {
        const label = $('#crewLink')
        if (label) label.textContent = text
      },
      interrupted: () => {
        this.resetKeys()
        this.audio.idle()
        if (this.s.phase === 'playing')
          this.notify('Liaison interrompue. Reconnexion au groupe ' + this.code + '…')
      },
      disconnected: (message) => {
        if (!this.ended && this.s.phase === 'playing') this.disconnected(message)
      },
      joined: (role, code) => {
        this.code = code
        this.seat(role)
        this.snapshots = new SnapshotBuffer()
      },
      frame: (msg) => {
        if (this.ended || this.s.phase !== 'playing') return
        const next = decodeSnapshot(this.s, msg)
        if (next === this.s) return
        this.s = next
        const remote = next.walkers?.[this.role]
        if (remote && !this.walker) {
          this.walker = { ...remote, eyes: PROFILES[this.role].eyes }
          this.view.optic = false
          this.view.yaw = remote.yaw
          this.view.pitch = 0
          this.introUntil = next.time + 6
          this.resetKeys()
        } else if (!remote && this.walker) {
          this.seat(this.role)
          this.snapshots = new SnapshotBuffer()
        }
        this.snapshots.push(next, performance.now())
        if (Object.keys(msg.occupants).length > 1) this.cooperated = true
        this.crew = msg.occupants
        this.recorder.add(next, this.role)
        this.log.observe(this.recorder)
        // Le menu local suspend tick, le serveur continue sa mission.
        if (next.phase !== 'playing' && this.paused && this.last !== undefined) this.finish()
      },
    })
    this.voice = this.socket.voice
    return this.socket
      .connect({
        mapId: join ? undefined : mapId,
        branch: join ? undefined : branch,
        duel: join ? undefined : duel,
        platoon: join ? undefined : platoon,
        floodExercise: join ? undefined : floodExercise,
        team: join ? team : 'A',
        code: join ? code : '',
        role,
        mode,
        name,
        weather,
        operation,
        livery,
        vehicle,
        custom: operation === 'custom' ? custom : undefined,
      })
      .then(() => this.notify('Code du groupe · ' + this.code + '   —   Échap pour le retrouver'))
  }
  get linkLabel() {
    return this.socket?.label
  }
  send(data) {
    if (this.paused) this.voice?.release()
    return this.socket?.send(data) ?? false
  }
  get outside() {
    return !!this.walker
  }
  seat(role) {
    this.role = role
    this.walker = null
    this.view.optic = false
    this.captureScout = false
    this.resetKeys()
    this.center()
    this.introUntil = this.s.time + 7
  }
  changeRole(role) {
    if (this.view.boarding != null || this.s.access?.crossings?.[this.role]) return
    if (this.socket && !this.socket.online) return
    if (!rolesFor(this.s.vehicle).includes(role))
      return this.notify('Le Bélier 04 A possède un chargeur automatique.')
    if (this.s.truckFault && this.s.inspectorTime > 0 && role === 'gunner')
      return this.notify('Le tireur est sorti pour inspecter Aurore. Attendez son retour à bord.')
    if (this.crew[role] && role !== this.role) return this.notify('Poste déjà occupé.')
    if (this.socket) this.send({ type: 'role', role })
    else {
      if (role !== this.role && this.s.crewAI?.[role]) handoff(this.s, role, say)
      this.seat(role)
    }
  }
  center() {
    this.view.yaw = 0
    this.view.pitch = 0
    if (this.outside) this.view.yaw = Math.atan2(this.s.x - this.walker.x, this.walker.z - this.s.z)
  }
  enter() {
    if (this.s.access?.crossings?.[this.role]) return false
    if (this.socket) {
      this.send({ type: 'enter', animated: true })
      // Attendre la confirmation avant tout changement de poste.
      return false
    }
    if (this.s.workshop) {
      this.notify('Atelier du parc. Ouvrez Échap pour consulter le carnet ou quitter.')
      return false
    }
    if (this.s.drill) {
      this.notify('Terminez le contrôle ou interrompez-le depuis le menu de pause.')
      return false
    }
    if (this.outside && Math.hypot(this.walker.x - this.s.x, this.walker.z - this.s.z) > 5.6) {
      this.notify('Rapprochez-vous du blindé pour embarquer.')
      return false
    }
    if (this.walker && this.prefs.boarding)
      beginCrossing(this.s, this.role, false, { ...this.walker, yaw: this.view.yaw })
    this.seat(this.role)
    return !this.s.access?.crossings?.[this.role]
  }
  exit() {
    const s = this.s
    if (Math.abs(s.speed) > 0.3) return this.notify('Immobilisez le véhicule pour descendre.')
    if (this.socket) return this.send({ type: 'exit', animated: true })
    const sideOfStep = ['driver', 'loader'].includes(this.role) && this.prefs.boarding ? -1 : 1
    for (const side of [sideOfStep, -sideOfStep]) {
      const x = s.x + side * Math.cos(s.yaw) * 3.1,
        z = s.z + side * Math.sin(s.yaw) * 3.1
      if (terrainFor(s.mapId).blocked(x, z, 0.35) || truckContact(s, terrainFor(s.mapId), x, z, 0.35))
        continue
      this.walker = { x, z, stride: 0, eyes: PROFILES[this.role].eyes }
      if (this.prefs.boarding) beginCrossing(s, this.role, true, this.walker)
      this.center()
      this.view.optic = false
      this.introUntil = s.time + 6
      this.resetKeys()
      return
    }
    this.notify('Pas de place pour descendre ici.')
  }
  resetKeys() {
    this.pad = null
    this.actions = []
    this.keys.clear()
    this.aimX = this.aimY = 0
    this.steer = this.drive = 0
    this.look = null
    this.joystick = null
    this.strapPointer = null
  }
  pause() {
    this.paused = true
    this.controlsOnly = false
    cancelAnimationFrame(this.animation)
    clearInterval(this.logic)
    this.resetKeys()
    this.send({ type: 'input', ...neutral() })
    this.audio.idle()
  }
  resume() {
    this.paused = false
    this.scene.cadence?.resume()
    this.scene.resize()
    this.scene.canvas.focus({ preventScroll: true })
    this.last = performance.now()
    this.lastRender = this.last
    this.sent = 0
    this.logic = setInterval(() => this.tick(performance.now()), 1000 / 60)
    this.frame(this.last)
  }
  end() {
    this.ended = true
    if (this.view.boarding != null) this.endBoarding()
    this.pause()
    this.events.abort()
    this.socket?.close()
    $('#optic').hidden = true
    for (const id of ['#captions', '#guidance', '#touch']) $(id).replaceChildren()
  }
  command(key) {
    if (this.paused || (this.socket && !this.socket.online)) return
    if (this.view.boarding != null) {
      if (key === 'V') {
        this.view.boardEyes = this.view.boardEyes ? undefined : this.role
        $('#eyesBoard').textContent = this.view.boardEyes
          ? 'Caméra extérieure · V'
          : 'Vue de ' + PROFILES[this.role].name + ' · V'
      }
      if (key === 'Space' || key === 'Enter' || key === 'E') this.endBoarding()
      return
    }
    const crossing = this.s.access?.crossings?.[this.role]
    if (crossing) {
      if (key !== 'E' || crossing.exit) return
      if (this.socket) return this.send({ type: 'retreat' })
      const back = retreat(this.s, this.role)
      if (typeof back === 'string') return this.notify(back)
      this.walker = { ...back, eyes: PROFILES[this.role].eyes }
      this.view.yaw = back.yaw
      this.resetKeys()
      return
    }
    if (this.base?.command(key)) return
    if (key === 'E') return this.outside ? this.enter() : this.exit()
    if (key === 'C') return this.center()
    if (key === 'H') {
      if (!this.prefs.beginner) {
        this.controlsOnly = !this.controlsOnly
        return
      }
      const show = this.showGuide
      this.introUntil = 0
      this.configure('help', show ? 0 : 2)
      return
    }
    if (this.outside) {
      if (key === 'R') {
        if (this.s.platoon) {
          this.actions.push('repair')
          return
        }
        const result = fieldAction(this.s, this.walker)
        if (result) return this.notify(result)
        const point = nearby(this.s, this.walker)
        if (!point || (this.s.fault && this.s.fault !== point)) this.notify(inspection(this.s, this.walker))
        else {
          this.actions.push('repair', 'service:' + point)
        }
      }
      return
    }
    if (cabinKey(this, key)) return
    if (key === 'N') {
      this.actions.push('foldStep')
      return
    }
    if (key === 'U' && (this.role === 'driver' || this.role === 'commander')) {
      this.actions.push(this.role === 'driver' ? 'askScout' : 'observeMarker')
      return
    }
    if (this.role === 'commander' && this.view.optic) {
      if (key === '+' || key === '=' || key === '-') {
        this.view.zoom = key === '-' || this.view.zoom === 7 ? 4 : 7
        return
      }
      if (key === 'T') {
        this.captureScout = true
        this.actions.push('recordSight')
        return
      }
    }
    if (['I', 'U', 'J', 'K'].includes(key)) {
      if (this.role !== 'commander' && this.crew?.commander)
        return this.notify('Le chef coordonne cet ordre.')
      const action =
        key === 'I'
          ? 'rollCall'
          : key === 'U'
            ? 'observeMarker'
            : passageOrders(this.s, this.crew).find(([shortcut]) => shortcut === key)?.[2]
      if (action) this.actions.push(action)
      return
    }
    if (this.role === 'commander' && (key === 'L' || key === 'X')) {
      const order = ordersFor(this.s, this.crew).find(([shortcut]) => shortcut === key)
      if (!order) return this.notify('Poste occupé par un joueur. Utilisez l’interphone.')
      this.actions.push(order[2])
      return
    }
    if (key === 'V' && this.role !== 'loader') {
      this.view.optic = !this.view.optic
      if (this.role === 'driver' || (this.view.optic && this.role === 'gunner')) this.center()
      return
    }
    if (this.s.vehicle === 'belierA' && this.role === 'gunner' && ['A', 'D'].includes(key)) {
      this.actions.push(key === 'A' ? 'ap' : 'he')
      return
    }
    if (key === 'B' || (this.s.mode === 'training' && isVisit(key))) {
      if (this.role !== 'commander' && this.crew?.commander)
        return this.notify('Le chef de char choisit l’itinéraire.')
      this.actions.push(key === 'B' ? 'branch' : key)
      return
    }
    const act = availableActions[this.role][key] || { R: 'repair', O: 'order', T: 'reset' }[key]
    if (act) this.actions.push(act)
  }
  keyDown(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (movementKeys.includes(e.code) || e.code === 'Space') e.preventDefault()
    if (e.repeat) return
    if (e.code.startsWith('Digit')) {
      const role = ROLES[Number(e.code[5]) - 1]
      if (role && (!this.outside || this.enter())) this.changeRole(role)
      return
    }
    this.keys.add(e.code)
    // Les positions physiques ZQSD et WASD coïncident, les lettres d’action
    // suivent le caractère effectivement affiché sur la touche.
    const key = e.code === 'Space' ? 'Space' : e.key.toUpperCase()
    this.command(key)
  }
  keyUp(e) {
    this.keys.delete(e.code)
  }

  bindGestures() {
    const canvas = this.scene.canvas
    const opt = { signal: this.events.signal }
    canvas.addEventListener(
      'wheel',
      (event) => {
        if (this.paused || !this.view.optic || this.role !== 'commander' || this.outside) return
        event.preventDefault()
        this.view.zoom = event.deltaY < 0 ? 7 : 4
      },
      { ...opt, passive: false },
    )
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opt)
    $('#game').addEventListener(
      'pointerdown',
      (e) => {
        if (this.paused) return
        if (e.target.matches('[data-strap]') && !this.outside && !this.s.access?.crossings?.[this.role]) {
          this.strapPointer = e.pointerId
          e.target.setPointerCapture(e.pointerId)
          if (!this.actions.includes('strap')) this.actions.push('strap')
        } else if (e.target.id === 'stick') {
          this.joystick = e.pointerId
          e.target.setPointerCapture(e.pointerId)
          this.stick(e)
        } else if (e.target === canvas) {
          if (e.button === 2) return this.command('V')
          canvas.setPointerCapture(e.pointerId)
          this.look = { x: e.clientX, y: e.clientY, id: e.pointerId, travel: 0 }
        }
      },
      opt,
    )
    document.addEventListener(
      'pointermove',
      (e) => {
        if (this.paused) return
        if (e.pointerId === this.joystick) return this.stick(e)
        if (this.look?.id !== e.pointerId) return
        const dx = e.clientX - this.look.x,
          dy = e.clientY - this.look.y
        this.look.travel += Math.abs(dx) + Math.abs(dy)
        this.look.x = e.clientX
        this.look.y = e.clientY
        this.rotate(dx, dy)
      },
      opt,
    )
    const release = (e) => {
      if (e.pointerId === this.strapPointer) this.strapPointer = null
      if (e.pointerId === this.joystick) {
        this.joystick = null
        this.drive = this.steer = 0
        if ($('#stick i')) $('#stick i').style.transform = ''
      }
      if (this.look?.id === e.pointerId) {
        if (e.type === 'pointerup' && this.look.travel < 5 && !this.outside && e.button === 0) {
          const act = !this.view.optic && this.scene.panelAction(this.role, e.clientX, e.clientY)
          if (act === 'map') this.togglePause(true)
          else if (act) this.command(act)
          else if (this.role === 'gunner' && e.pointerType === 'mouse') this.command('Space')
        }
        this.look = null
      }
    }
    document.addEventListener('pointerup', release, opt)
    document.addEventListener('pointercancel', release, opt)
  }
  rotate(dx, dy) {
    if (!this.outside && this.role === 'driver' && this.view.optic) return
    const scale =
      this.prefs.sensitivity *
      (this.view.optic ? (this.role === 'commander' && this.view.zoom === 7 ? 0.00055 : 0.0012) : 0.0038)
    if (this.role === 'gunner' && !this.outside) {
      this.aimX = clamp(this.aimX + dx * scale, 0.45)
      this.aimY = clamp(this.aimY - dy * scale, 0.2)
    } else {
      this.view.yaw = angle(this.view.yaw + dx * scale)
      this.view.pitch = clamp(this.view.pitch - dy * scale, 1.31)
    }
  }
  stick(e) {
    const pad = $('#stick')
    if (!pad) return
    const rect = pad.getBoundingClientRect()
    this.steer = clamp((e.clientX - rect.x - rect.width * 0.5) / 36)
    this.drive = clamp((rect.y + rect.height * 0.5 - e.clientY) / 36)
    pad.firstChild.style.transform = `translate(${this.steer * 32}px,${-this.drive * 32}px)`
  }
  readInput(dt) {
    const down = (...codes) => Number(codes.some((c) => this.keys.has(c)))
    const horizontal = down('ArrowRight') - down('ArrowLeft')
    const vertical = down('ArrowUp') - down('ArrowDown')
    const pilot = this.role === 'driver' && !this.outside
    const axisX =
      this.s.vehicle === 'belierA' && this.role === 'gunner' && !this.outside
        ? 0
        : down('KeyD') - down('KeyA', 'KeyQ')
    const axisY = down('KeyW', 'KeyZ') - down('KeyS')
    const gamepad = this.prefs.controller && this.pad
    const data = neutral()
    const fine = !this.outside && this.role === 'commander' && this.view.optic ? 1 / (this.view.zoom ?? 4) : 1
    if (this.s.access?.crossings?.[this.role]) {
      this.actions.length = 0
      this.footCommand = null
      return data
    }
    if (gamepad && (this.role !== 'gunner' || this.outside)) {
      this.view.yaw = angle(this.view.yaw + gamepad.turn * dt * fine * 2 * this.prefs.sensitivity)
      this.view.pitch = clamp(this.view.pitch + gamepad.lift * dt * fine * 1.35 * this.prefs.sensitivity, 1.3)
    }
    data.actions = this.actions.splice(0)
    if (
      !this.outside &&
      (this.strapPointer != null || down('ShiftLeft', 'ShiftRight')) &&
      !data.actions.includes('strap')
    )
      data.actions.push('strap')
    if (this.outside || pilot) {
      data.drive = clamp(axisY + this.drive + (gamepad?.drive || 0) + (pilot ? vertical : 0))
      data.steer = clamp(axisX + this.steer + (gamepad?.steer || 0) + (pilot ? horizontal : 0))
    }
    if (this.role === 'gunner' && !this.outside) {
      const scale = this.view.optic ? 0.45 : 1
      const takeX = clamp(this.aimX / (TURN_RATE * dt))
      const takeY = clamp(this.aimY / (LIFT_RATE * dt))
      this.aimX -= takeX * dt * TURN_RATE
      this.aimY -= takeY * dt * LIFT_RATE
      data.turn = clamp((horizontal + axisX + (gamepad?.turn || 0)) * scale + takeX)
      data.lift = clamp((vertical + axisY + (gamepad?.lift || 0)) * scale + takeY)
    } else if (!pilot) {
      this.view.yaw = angle(this.view.yaw + horizontal * dt * fine * 1.65)
      this.view.pitch = clamp(this.view.pitch + vertical * dt * fine, 1.3)
    }
    if (this.outside) {
      this.walk(dt, data, down('ShiftLeft', 'ShiftRight') || gamepad?.run)
      return { ...neutral(), actions: data.actions }
    }
    if (this.role === 'commander') {
      data.look = this.view.yaw
      if (this.view.optic) data.binoculars = this.glass
    }
    return data
  }
  walk(dt, { drive, steer }, run) {
    if (this.socket) {
      this.footCommand = { drive, steer, run: !!run, yaw: this.view.yaw }
      return
    }
    if (this.s.incident && (this.s.workshop || (this.s.repairer === this.role && this.s.repair))) return
    const s = this.s,
      w = this.walker
    const v = ((run ? 6.4 : 3.65) * dt) / Math.max(1, Math.hypot(drive, steer))
    const dx = (Math.sin(this.view.yaw) * drive + Math.cos(this.view.yaw) * steer) * v
    const dz = (-Math.cos(this.view.yaw) * drive + Math.sin(this.view.yaw) * steer) * v
    const clear = (x, z) => {
      const a = x - s.x,
        b = z - s.z
      const u = a * Math.cos(s.yaw) + b * Math.sin(s.yaw),
        d = b * Math.cos(s.yaw) - a * Math.sin(s.yaw)
      return (
        !terrainFor(s.mapId).blocked(x, z, 0.35) &&
        !fieldBlocked(s, x, z, 0.35) &&
        !truckContact(s, terrainFor(s.mapId), x, z, 0.35) &&
        (Math.abs(u) > 2 || Math.abs(d) > 3.7)
      )
    }
    const x0 = w.x,
      z0 = w.z
    if (clear(w.x + dx, w.z)) w.x += dx
    if (clear(w.x, w.z + dz)) w.z += dz
    advanceGait(w, x0, z0, this.view.yaw, dt, s, this.role)
  }

  boardingReview() {
    const { mapId, vehicle, livery, weather } = this.s
    const s = createSim('training', weather, { mapId, vehicle, livery })
    this.scene.prepareBoarding(vehicle)
    return {
      scene: this.scene,
      s,
      fit: this.role,
      recorder: { start: 0, end: boardingDuration, pose: () => s },
    }
  }
  endBoarding() {
    delete this.view.boarding
    delete this.view.boardEyes
    $('#eyesBoard').hidden = true
    delete this.scene.canvas.dataset.boarding
    $('#skipBoard').hidden = true
    $('#captions').replaceChildren()
    this.resetKeys()
    this.center()
    this.audio.idle(true)
    this.scene.cadence?.resume()
  }
  board(dt) {
    const t = (this.view.boarding += Math.min(0.2, dt))
    if (t >= boardingDuration) return this.endBoarding()
    const line = boardingLine(t, this.s.vehicle)
    const [, role, text] = line
    if (this.boardingLine !== line) {
      this.boardingLine = line
      if (this.prefs.captions) $('#captions').innerHTML = '<b>' + PROFILES[role].name + '</b>' + safe(text)
    }
    if (!this.audio.ctx || !this.audio.volume) return
    this.audio.update(
      { ...this.s, time: t, radio: [{ role, text, id: -line[0] - 1, time: line[0] }] },
      'outside',
      dt,
      { x: this.s.x + 3.6, z: this.s.z - 2 },
      -2,
    )
    for (const seat of rolesFor(this.s.vehicle)) {
      const pose = boardingPose(seat, t)
      const port = this.audio.ports[seat]?.input || this.audio.master
      if (this.boardingSteps[seat] !== pose.step) {
        if (pose.metal) this.audio.clunk(port, 0.29)
        else if (pose.step) this.audio.pulse(port, 128, 0.27, 0.12)
      }
      if (!this.boardingSteps[seat + 'Lid'] && pose.lid > 0) this.audio.clunk(port, 0.49)
      this.boardingSteps[seat] = pose.step
      if (this.boardingSteps[seat + 'Lid'] && pose.lid === 0) this.audio.clunk(port, 0.8)
      this.boardingSteps[seat + 'Lid'] = pose.lid
    }
  }
  tick(now) {
    if (this.paused || this.ended) return
    const dt = Math.max(0.001, Math.min(1, (now - this.last) / 1000))
    this.last = now
    if (this.view.boarding != null) return this.board(dt)
    const s = this.s
    if (this.socket) {
      // Ne comptabiliser ni temps de poste ni relevés pendant la coupure.
      if (!this.socket.online && s.phase === 'playing') return
      if (this.walker) {
        // La caméra rejoint la position serveur entre les instantanés, sans
        // prolonger la marche à travers une paroi ou un véhicule à l'arrêt.
        const target = s.walkers[this.role]
        for (const key of ['x', 'z', 'stride']) {
          this.walker[key] += (target[key] - this.walker[key]) * (1 - Math.exp(-dt * 38))
        }
        this.walker.motion = target.motion
        this.walker.tool = target.tool
        this.walker.working = target.working
      }
      if (now - this.sent >= 32 || this.actions.length) {
        const input = this.readInput(Math.max(0.016, Math.min(0.18, (now - this.sent) / 1000)))
        if (this.walker) input.walk = this.footCommand
        this.send({ type: 'input', ...input })
        this.sent = now
      }
    } else {
      this.budget += dt
      while (this.budget >= worldStep) {
        const input = this.readInput(worldStep)
        // Le véhicule reste immobilisé pendant une inspection à pied.
        const inputs = { [this.role]: input }
        if (this.outside && this.role !== 'driver') inputs.driver = neutral()
        const activeRepair = s.workshop && s.fault
        if (this.outside) {
          input.outside = true
          input.walker = { x: this.walker.x, z: this.walker.z }
        }
        this.base?.before(inputs)
        step(s, inputs, worldStep)
        if (s.workshop) stepTrolley(s, this.walker, worldStep)
        this.base?.after()
        if (activeRepair && !s.incident) this.onService?.(activeRepair)
        this.recorder.add(
          s,
          this.role,
          this.walker && {
            ...this.walker,
            yaw: this.view.yaw,
            ...(s.incident && s.repair && s.repairer === this.role
              ? { motion: 'repair', tool: 'wrench', serviceKey: s.fault }
              : {}),
          },
        )
        this.log.observe(this.recorder)
        if (s.phase !== 'playing') break
        this.budget -= worldStep
      }
    }
    if (!this.outside && (!s.duel || s.duel.status === 'racing'))
      this.duty[this.role] = (this.duty[this.role] || 0) + dt
    if (s.phase !== 'playing') return this.finish()
    const role = this.outside ? 'outside' : this.role
    // Une reprise automatique indépendante du créneau manuel. En réseau
    // seul le serveur détient le parcours. Ne pas quitter une inspection à pied.
    if (
      !this.socket &&
      !this.outside &&
      s.mode === 'mission' &&
      s.route.some((p) => p.z < -1000) &&
      (this.autoStage !== s.stage || s.time - this.autoTime >= 120)
    ) {
      this.autoTime = s.time
      this.autoStage = s.stage
      this.onCheckpoint?.()
    }
    this.survey?.update(s, this.walker)
    this.audio.update(s, role, dt, this.walker, this.view.yaw)
    this.refreshUI()
  }

  get glass() {
    return { yaw: this.view.yaw, pitch: this.view.pitch, zoom: this.view.zoom ?? 4 }
  }
  scoutPhoto(pose) {
    this.captureScout = false
    if (this.outside || this.role !== 'commander' || !this.view.optic) return
    const contact = opticalContact(pose, terrainFor(pose.mapId), this.glass)
    const source = this.scene.canvas
    // Lire le tampon pendant la trame rendue, avant sa libération par WebGL.
    // Les sous-titres, noms de joueurs et menus ne font pas partie du cliché.
    const film = document.createElement('canvas')
    film.width = Math.min(960, source.width)
    film.height = Math.round((film.width * source.height) / source.width)
    const ctx = film.getContext('2d')
    ctx.drawImage(source, 0, 0, film.width, film.height)
    const name = this.crew.commander || PROFILES.commander.name
    this.photos.unshift({
      contact,
      name,
      time: pose.time,
      zoom: this.glass.zoom,
      src: film.toDataURL('image/jpeg', 0.87),
    })
    this.photos.length = Math.min(4, this.photos.length)
    this.audio.click()
  }
  frame(now) {
    if (this.paused || this.ended) return
    const dt = Math.max(0.001, Math.min(0.25, (now - this.lastRender) / 1000))
    this.lastRender = now
    // Lissage réservé à l'affichage. Les contrôles et la sauvegarde restent
    // calés sur le dernier état validé par le serveur.
    const pose = this.snapshots?.pose(now) ?? this.s
    this.view.shake = this.prefs.shake ? pose.recoil : 0
    this.view.stable = !this.prefs.shake
    this.view.accessRole = this.role
    this.view.vacant = this.outside ? this.role : null
    this.view.mechanic =
      !this.socket && this.walker && pose.incident && pose.repairer === this.role
        ? { ...this.walker, yaw: this.view.yaw }
        : null
    if (this.view.boarding == null) this.scene.footfalls?.(pose, this.walker, this.view, this.audio)
    const drawn = this.scene.render(
      pose,
      this.outside || this.view.boarding != null ? 'outside' : this.role,
      this.view,
      dt,
      this.walker,
    )
    if (drawn && this.captureScout) this.scoutPhoto(pose)
    this.animation = requestAnimationFrame(this.frame)
  }

  get showGuide() {
    if (!this.prefs.beginner)
      return (
        !!this.controlsOnly ||
        !!this.base?.lesson ||
        !!(this.s.duel && (this.s.duel.status !== 'racing' || this.s.duel.eliminated))
      )
    return (
      ((this.s.drill || this.s.workshop) && this.prefs.help !== 0) ||
      (this.s.duel && (this.s.duel.status !== 'racing' || this.s.duel.eliminated)) ||
      this.prefs.help === 2 ||
      (this.prefs.help === 1 && this.s.time < this.introUntil)
    )
  }
  refreshUI() {
    const s = this.s
    const optic = $('#optic')
    optic.hidden = !this.view.optic
    optic.classList.toggle('binoculars', this.role === 'commander')
    optic.classList.toggle('rear', this.role === 'driver')
    const msg = currentLine(s)
    const visible =
      !this.base?.blind &&
      this.prefs.captions &&
      msg &&
      (this.prefs.captions !== 1 || this.audio.spokenId !== msg.id || !this.audio.volume) &&
      s.time - msg.time < 5.5 &&
      !this.outside
    const key = visible ? msg.id : 0
    if (this.radioKey !== key) {
      this.radioKey = key
      const caller = visible && s.crewAI?.[msg.role] ? PROFILES[msg.role]?.name.split(' ')[0] : ''
      const channel = msg?.role === 'commander' ? 'Chef · pisteur' : roles[msg?.role]?.[0] || 'Radio'
      $('#captions').innerHTML = visible
        ? `<b>${caller ? caller + ' · ' : ''}${channel}</b>${safe(msg.text)}`
        : ''
    }
    const help = this.showGuide ? guide(this) : ''
    if (help !== this.lastGuide) {
      this.lastGuide = help
      $('#guidance').innerHTML = help
    }
    const touch = this.prefs.touch ? touchControls(this) : ''
    if (touch !== this.lastTouch) {
      this.lastTouch = touch
      $('#touch').innerHTML = touch
      this.joystick = null
      this.drive = this.steer = 0
    }
  }
}
