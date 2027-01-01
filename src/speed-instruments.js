import * as T from 'three'
import { paint, grain, rng } from './world-art.js'

// Carrés de patine projetés sur les UV métriques des études Blender.
// Les matériaux originaux de l'exposition restent partagés et intacts.
function wear(body) {
  const rand = rng(762)
  const map = paint(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#d9d8d1'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 390; i++) {
        const x = rand() * w,
          y = rand() * h
        const shade = ctx.createRadialGradient(x, y, 0, x, y, 8 + rand() * 43)
        shade.addColorStop(0, i % 3 ? '#553b1e44' : '#fffde788')
        shade.addColorStop(1, '#a98e6400')
        ctx.fillStyle = shade
        ctx.fillRect(x - 54, y - 54, 108, 108)
      }
      for (let i = 0; i < 500; i++) {
        const x = rand() * w,
          y = rand() * h
        ctx.strokeStyle = i % 2 ? '#f5ead972' : '#4936274f'
        ctx.lineWidth = 0.4 + rand() * 0.7
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + 24 * rand(), y + 6 * (rand() - 0.5))
        ctx.stroke()
      }
      grain(ctx, w, h, 37)
    },
    true,
  )
  map.repeat.set(2.17, 2.17)
  map.flipY = false
  const materials = new Map()
  body.traverse((n) => {
    if (!n.isMesh || !n.name.startsWith('ESTIMATE_') || n.material.map || !n.geometry.attributes.uv) return
    if (!materials.has(n.material)) {
      const m = n.material.clone()
      m.map = map
      m.color.multiplyScalar(1.38)
      materials.set(n.material, m)
    }
    n.material = materials.get(n.material)
  })
  return () => {
    for (const m of materials.values()) m.dispose()
    map.dispose()
  }
}

function gauge(base, casing, x, y, z, size, min, max, step, unit, red) {
  const angle = (n) => ((n - min) / (max - min) - 0.5) * 4.65
  const face = paint(512, 512, (ctx, w, h) => {
    ctx.translate(256, 256)
    const shade = ctx.createRadialGradient(210, 230, 120, 256, 256, 263)
    shade.addColorStop(0, '#28302c')
    shade.addColorStop(1, '#101510')
    ctx.fillStyle = shade
    ctx.fillRect(-256, -256, w, h)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let i = min; i <= max + 1e-4; i += step / 5) {
      const major = Math.abs(i / step - Math.round(i / step)) < 0.001
      ctx.fillStyle = i > red + 1e-4 ? '#ee7c48' : '#f9edd4'
      ctx.save()
      ctx.rotate(angle(i))
      ctx.fillRect(major ? -4 : -2, -231, major ? 8 : 4, major ? 34 : 18)
      ctx.restore()
      if (major) {
        ctx.font = 'bold 42px sans-serif'
        ctx.fillText(Math.round(i), 156 * Math.sin(angle(i)), -156 * Math.cos(angle(i)))
      }
    }
    ctx.fillStyle = '#ece6cd'
    ctx.font = 'bold 36px sans-serif'
    ctx.fillText(unit, 0, 80)
    ctx.font = '25px monospace'
    ctx.fillText('ESSAIS', 0, 159)
    const shine = ctx.createLinearGradient(-90, -256, 70, 256)
    shine.addColorStop(0, '#d6f2ec2b')
    shine.addColorStop(0.43, '#e7ffff12')
    shine.addColorStop(0.432, '#c6ecea00')
    ctx.fillStyle = shine
    ctx.fillRect(-256, -256, w, h)
    grain(ctx, w, h, 13)
  })
  const centre = new T.Group()
  centre.position.set(x, y, z)
  centre.scale.setScalar(size)
  const housing = new T.Mesh(new T.CylinderGeometry(0.066, 0.067, 0.025, 42), casing)
  housing.rotation.x = Math.PI / 2
  housing.position.z = -0.014
  const dial = new T.Mesh(new T.CircleGeometry(0.058, 48), new T.MeshBasicMaterial({ map: face }))
  const rim = new T.Mesh(new T.TorusGeometry(0.061, 0.004, 8, 48), casing)
  const arm = new T.Group()
  const needle = new T.Mesh(
    new T.BoxGeometry(0.0025, 0.064, 0.0018),
    new T.MeshBasicMaterial({ color: 0xf3b24d }),
  )
  needle.position.set(0, 0.021, 0.002)
  arm.add(needle)
  const nut = new T.Mesh(new T.SphereGeometry(0.0064, 16, 8), casing)
  nut.position.z = 0.003
  centre.add(housing, dial, rim, arm, nut)
  base.add(centre)
  return (value) => {
    arm.rotation.z = -angle(T.MathUtils.clamp(value, min, max))
  }
}

// Les cadrans amovibles du banc suivent le support des instruments en mètres.
// La maquette du FT possède des fentes ouvertes. Les autres ont un épiscope
// d'étude plein, animé par une seconde vue de la piste au niveau des yeux.
export function testInstruments(body, socket, road, hollow, soft) {
  const release = wear(body)
  const fixture = new T.Group()
  socket.getWorldPosition(fixture.position)
  socket.getWorldScale(fixture.scale)
  // Les cuvettes sont construites dans le repère du siège. Le conducteur
  // du Chieftain est incliné, les yeux 139 mm derrière ce plan.
  fixture.position.z -= socket.position.z * fixture.scale.z
  const driver = fixture.position
  const casing = new T.MeshStandardMaterial({ color: 0x918365, metalness: 0.38, roughness: 0.39 })
  const scale = 10 * Math.ceil(road / 10)
  const velocity = gauge(
    fixture,
    casing,
    0,
    hollow ? -0.206 : -0.235,
    hollow ? -0.277 : -0.339,
    1,
    0,
    scale,
    scale <= 20 ? 2 : 10,
    'km/h',
    road,
  )
  let distance, acceleration
  if (hollow) {
    const mount = new T.Mesh(new T.BoxGeometry(0.055, 0.048, 0.1), casing)
    mount.position.set(0, -0.206, -0.35)
    fixture.add(mount)
  } else {
    acceleration = gauge(fixture, casing, -0.123, -0.235, -0.339, 0.66, -4, 4, 2, 'm/s²', 4)
    distance = gauge(fixture, casing, 0.123, -0.235, -0.339, 0.66, 0, 12, 2, '100 m', 10)
  }
  body.add(fixture)
  const optic = new T.PerspectiveCamera(20, 3.5, 0.2, 720)
  optic.layers.set(1)
  const target = hollow ? null : new T.WebGLRenderTarget(soft ? 420 : 896, soft ? 120 : 256)
  let glass
  if (target) {
    const frame = new T.Mesh(
      new T.BoxGeometry(0.308, 0.111, 0.027),
      new T.MeshStandardMaterial({ color: 0x262a25, roughness: 0.58 }),
    )
    frame.position.set(0, -0.032, -0.433)
    glass = new T.Mesh(
      new T.PlaneGeometry(0.28, 0.08),
      new T.MeshBasicMaterial({ map: target.texture, color: 0xe7fbf6 }),
    )
    glass.position.set(0, -0.032, -0.418)
    fixture.add(frame, glass)
  }
  return {
    render(renderer, scene, s, show) {
      fixture.visible = show
      if (!show) return
      velocity(Math.abs(s.speed) * 3.6)
      distance?.(s.distance / 100)
      acceleration?.(s.pitch / 0.006)
      if (!target) return
      optic.position.copy(driver)
      optic.position.y += 0.09
      optic.position.z -= 0.49
      body.localToWorld(optic.position)
      optic.rotation.set(-0.057 + s.pitch, -s.yaw, s.roll, 'YXZ')
      const previous = renderer.getRenderTarget()
      body.visible = false
      try {
        renderer.setRenderTarget(target)
        renderer.render(scene, optic)
      } finally {
        body.visible = true
        renderer.setRenderTarget(previous)
      }
    },
    dispose() {
      release()
      if (glass) glass.material.map = null
      target?.dispose()
    },
  }
}

// Couche de bruitage continue, raccordée au gain général déjà configuré.
export function testMotor(audio, road, mass) {
  audio?.unlock()
  if (!audio?.ctx || !audio?.master) return
  const c = audio.ctx
  const gain = c.createGain()
  gain.gain.value = 0
  gain.connect(audio.master)
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.connect(gain)
  const engine = c.createOscillator()
  engine.type = 'sawtooth'
  engine.connect(filter)
  engine.frequency.value = 32
  engine.start()
  const rumble = c.createOscillator()
  rumble.type = 'triangle'
  rumble.connect(filter)
  rumble.start()
  let previous
  return {
    update(s, drive, outside) {
      const idle = document.hidden || !s.started || s.stage === 4
      if (
        previous &&
        previous.speed === s.speed &&
        previous.outside === outside &&
        previous.drive === drive &&
        previous.idle === idle
      )
        return
      previous = { speed: s.speed, outside, drive, idle }
      const amount = (Math.abs(s.speed) * 3.6) / road
      const t = c.currentTime
      engine.frequency.setTargetAtTime(29 + (67 - mass / 2) * amount + drive * 11, t, 0.1)
      rumble.frequency.setTargetAtTime(37 + Math.abs(s.speed) * 7.4, t, 0.045)
      filter.frequency.setTargetAtTime((outside ? 360 : 156) * (1 + amount), t, 0.12)
      gain.gain.setTargetAtTime(idle ? 0 : 0.065 + drive * 0.04, t, 0.08)
    },
    dispose() {
      gain.gain.setTargetAtTime(0, c.currentTime, 0.015)
      engine.stop(c.currentTime + 0.075)
      rumble.stop(c.currentTime + 0.075)
      engine.onended = () => gain.disconnect()
    },
  }
}
