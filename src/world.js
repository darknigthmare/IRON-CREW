import * as THREE from 'three'
import { height, roadX, route, trainingGoal } from './terrain.js'
import { landscape } from './world-land.js'
import { paint, sign, grain, rng } from './world-art.js'
import { props, hamlets, vegetation } from './world-props.js'
import { hangar } from './world-garage.js'
import { irisCrew } from './world-iris.js'
import { weather } from './world-weather.js'
import { contactPatch } from './world-shadow.js'

function range(scene) {
  const stand = new THREE.MeshLambertMaterial({ color: 0x443d32 })
  const map = paint(256, 256, (c, w, h) => {
    for (const [r, color] of [
      [128, '#441e15'],
      [122, '#d7391b'],
      [93, '#fff2bf'],
      [65, '#d7391b'],
      [40, '#fff2bf'],
      [21, '#c4220e'],
    ]) {
      c.fillStyle = color
      c.beginPath()
      c.arc(128, 128, r, 0, Math.PI * 2)
      c.fill()
    }
    grain(c, w, h, 34)
  })
  const painted = new THREE.MeshLambertMaterial({
    map,
    side: THREE.DoubleSide,
    emissive: 0x696969,
    emissiveMap: map,
  })
  const orange = new THREE.MeshBasicMaterial({ color: 0xffb222 })
  const disc = new THREE.CircleGeometry(1.94, 48)
  const base = new THREE.BoxGeometry(2.5, 0.4, 0.7)
  const bulb = new THREE.SphereGeometry(0.28, 10, 7)
  const pivots = []
  function addTarget() {
    const foot = new THREE.Mesh(base, stand)
    const panel = new THREE.Mesh(disc, painted)
    const beacon = new THREE.Mesh(bulb, orange)
    const joint = new THREE.Group()
    foot.position.y = 0.12
    panel.position.y = 2
    panel.castShadow = true
    beacon.position.y = 4.23
    joint.add(panel, beacon)
    const target = new THREE.Group()
    target.add(foot, joint)
    scene.add(target)
    pivots.push({ target, joint, beacon })
  }
  return (s, dt) => {
    while (s.targets.length > pivots.length) addTarget()
    for (let i = 0; i < pivots.length; i++) {
      const { target, joint, beacon } = pivots[i],
        t = s.targets[i]
      target.visible = !!t
      if (!t) continue
      const origin = s.mode === 'training' ? trainingGoal : route[t.stage]
      target.position.set(t.x, t.y, t.z)
      target.rotation.y = Math.atan2(origin.x - t.x, origin.z - t.z)
      joint.rotation.x += ((t.down ? -1.53 : 0) - joint.rotation.x) * (1 - Math.exp(-dt * 11))
      beacon.visible = !t.down && i === s.marked && Math.sin(s.time * 11) > -0.25
    }
  }
}

function routeMarkers(scene, { box, light, plaque }) {
  const rand = rng(3643)
  // Reflectors and drainage edge stakes.
  for (let z = -963; z < 940; z += 26) {
    if (z > 788) continue
    for (const side of [-1, 1]) {
      const x = roadX(z) + side * 6.66
      const y = height(x, z)
      box(x, y + 0.48, z, 0.18, 1.08, 0.16, 0xdedbc8)
      box(x, y + 0.86, z, 0.19, 0.16, 0.17, 0x29302a)
      light(x, y + 0.86, z + 0.09, 0.12, 0.08, 0.019, 0xf5bd49)
    }
  }
  // Pole line and spans stay outside the firing lanes.
  const cables = []
  let previous
  for (let z = -932; z < 810; z += 42) {
    const x = roadX(z) - 12.3,
      y = height(x, z)
    if ([route[1], route[2], trainingGoal].some((p) => z > p.z - 180 && z < p.z + 40)) {
      previous = null
      continue
    }
    box(x, y + 4.4, z, 0.22, 9, 0.22, 0x6a4930)
    box(x, y + 8.23, z, 3.55, 0.18, 0.23, 0x53432f)
    for (const dir of [-1, 1]) {
      box(x + dir * 1.52, y + 8.44, z, 0.18, 0.31, 0.16, 0x2d3536)
      if (!previous) continue
      const p = previous
      for (let k = 0; k < 8; k++) {
        for (const t of [k / 8, (k + 1) / 8]) {
          cables.push(
            p.x + (x - p.x) * t + dir * 1.52,
            p.y + (y - p.y) * t + 8.5 - Math.sin(t * Math.PI) * 1.3,
            p.z + (z - p.z) * t,
          )
        }
      }
    }
    previous = { x, y, z }
  }
  const spans = new THREE.BufferGeometry()
  spans.setAttribute('position', new THREE.Float32BufferAttribute(cables, 3))
  scene.add(new THREE.LineSegments(spans, new THREE.LineBasicMaterial({ color: 0x2c271f })))

  // Rails en bois et seuil de la piste au sortir du hangar.
  for (const s of [-1, 1]) {
    for (let k = 0; k <= 10; k++) {
      const x = s * 8.6,
        z = 795 - k * 3.1
      box(x, 0.66, z, 0.18, 1.4, 0.18, 0x69543e)
      if (k < 10) for (const y of [0.53, 1.09]) box(x, y, z - 1.55, 0.13, 0.17, 3.15, 0x958369)
    }
    for (let j = 0; j < 20; j++) {
      const x = 10 * s,
        z = 735 + rand() * 55
      box(x, 0.1, z, 0.1 + rand() * 0.63, 0.19, 0.2 + rand() * 0.53, 0x91815e, rand(), rand(), rand())
    }
  }
  const haltSigns = []
  const canvas = new THREE.PlaneGeometry(3.2, 1.96, 9, 3).translate(1.6, 0, 0)
  const check = paint(256, 128, (c) => {
    c.fillStyle = '#ed6d21'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#ffedbe'
    c.fillRect(0, 48, 256, 32)
  })
  const tricolor = paint(256, 128, (c) => {
    for (const [i, t] of ['#1e3665', '#fff5dc', '#d44132'].entries()) {
      c.fillStyle = t
      c.fillRect(i * 85.34, 0, 86, 128)
    }
  })
  function flag(x, z, national = false) {
    const y = height(x, z)
    const h = national ? 11.2 : 7
    box(x, y + h / 2, z, 0.135, h, 0.135, 0x807d72)
    const cloth = new THREE.Mesh(
      canvas,
      new THREE.MeshLambertMaterial({
        map: national ? tricolor : check,
        side: THREE.DoubleSide,
        emissive: 0x282522,
        emissiveMap: national ? tricolor : check,
      }),
    )
    cloth.position.set(x, y + h - 1.13, z)
    cloth.rotation.y = 0.1
    scene.add(cloth)
  }
  flag(10, 792, true)
  const stop = sign('HALTE', { bg: '#b12e14', fg: '#ffefca', font: 98 })
  for (const [index, p] of [...route, trainingGoal].entries()) {
    const training = index === 4
    const panel = sign(p.label.toUpperCase(), { bg: '#26372e', fg: '#fff4c8' })
    const x = p.x + 8.7,
      z = p.z
    const y = height(x, z)
    for (const side of [-1, 1]) box(x + side * 1.7, y + 1.53, z, 0.13, 3.4, 0.14, 0x494943)
    box(x, y + 2.85, z, 5.1, 1.4, 0.1, 0x353931)
    plaque(x, y + 2.85, z + 0.065, 5.1, 1.35, panel)
    const halt = plaque(x, y + 1.45, z + 0.064, 3.42, 0.96, stop)
    halt.userData.training = training
    haltSigns.push(halt)
    flag(x + 2.67, z)
    if (!training) {
      const zz = z + 58,
        xx = roadX(zz) + 8.7,
        yy = height(xx, zz)
      box(xx, yy + 1.15, zz, 0.19, 2.4, 0.18, 0x4c4940)
      plaque(xx, yy + 2.37, zz + 0.1, 4.7, 1.05, sign(p.label.toUpperCase() + '   •   60 m'))
    }
  }
  return (s) => {
    const p = canvas.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      p.setZ(i, x * 0.093 * Math.sin(s.time * 4 - x * 3 - p.getY(i) * 0.45))
    }
    p.needsUpdate = true
    for (const sign of haltSigns) sign.visible &&= sign.userData.training === (s.mode === 'training')
  }
}

function stations(scene, { box, drum, light, plaque }) {
  const military = 0x5c6545,
    dark = 0x32362d
  const p = route[0]
  const x = p.x - 18,
    z = p.z - 13,
    y = height(x, z)
  // Timber observation platform and radio aerial at the Belvédère.
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      box(x + a * 2, y + 5.25, z + b * 2, 0.24, 10.66, 0.24, 0x69533a)
      box(x + a * 2, y + 3.3, z, 0.18, 0.18, 7.63, 0x57452e, b * 1.01)
      box(x, y + 3.3, z + b * 2, 0.18, 0.18, 7.63, 0x57452e, 0, 0, a * 1.01)
    }
  for (const s of [-1, 1]) {
    box(x + s * 2, y + 7.86, z, 0.21, 2.12, 4.12, military)
    box(x, y + 7.86, z + s * 2, 4.13, 2.12, 0.21, military)
  }
  box(x, y + 10.62, z, 5, 0.23, 5, military)
  box(x, y + 6.85, z, 4.68, 0.29, 4.68, dark)
  box(x, y + 14.1, z, 0.13, 7.07, 0.13, 0x4a4741)
  for (const h of [13, 15, 16]) box(x, y + h, z, 3.31, 0.1, 0.1, 0xb6b0a1)
  light(x, y + 17.75, z, 0.24, 0.25, 0.24, 0xf33d0f)
  for (let j = 0; j < 13; j++) box(x, y + 0.31 + j * 0.55, z + 2.42, 0.86, 0.077, 0.14, 0x6d5542)
  for (const s of [-1, 1]) box(x + s * 0.43, y + 3.55, z + 2.42, 0.09, 7.31, 0.14, 0x6d5542)

  function truck(x, z) {
    const y = height(x, z)
    const body = 0x5b6449
    contactPatch(scene, 4.2, 8.5, 0.87)(x, z)
    box(x, y + 0.99, z, 2.46, 0.54, 6.45, dark)
    box(x, y + 1.93, z - 0.97, 2.61, 1.62, 4.52, body)
    box(x, y + 1.92, z + 2.28, 2.53, 1.85, 1.74, body)
    box(x, y + 2.26, z + 2.29, 2.57, 0.79, 1.78, 0x233d44)
    box(x, y + 2.25, z + 3.19, 0.084, 0.84, 0.075, dark)
    box(x, y + 1.52, z + 3.16, 2.26, 0.54, 0.12, dark)
    box(x, y + 1.08, z + 3.26, 2.76, 0.18, 0.22, 0x494841)
    for (let i = 0; i < 6; i++) box(x, y + 1.34 + i * 0.074, z + 3.26, 1.28, 0.031, 0.072, 0x7d7b69)
    for (let k = 0; k < 6; k++) box(x, y + 1.95, z - 3.1 + k * 0.82, 2.68, 1.65, 0.094, 0x474e35)
    for (const a of [-1, 1]) {
      light(x + a * 0.89, y + 1.55, z + 3.23, 0.29, 0.26, 0.07, 0xffd480)
      for (const row of [-2.31, -0.97, 2.37]) {
        const wheelY = height(x + a * 1.14, z + row) + 0.55
        drum(x + a * 1.14, wheelY, z + row, 1.16, 0.45, 1.16, 0x24241f, 0, 0, Math.PI / 2)
        drum(x + a * 1.14, wheelY, z + row, 0.65, 0.51, 0.65, 0x4d483e, 0, 0, Math.PI / 2)
      }
    }
    plaque(x, y + 1.51, z + 3.309, 1.08, 0.27, sign('IRIS', { font: 102 }))
  }
  const convoy = route[2]
  truck(convoy.x - 9.6, convoy.z + 1)
  truck(convoy.x + 10.1, convoy.z + 16)
  const evac = route[3]
  truck(evac.x + 14.5, evac.z + 12)
  for (let k = 0; k < 3; k++) {
    const x = evac.x - 17 - k * 11,
      z = evac.z - 6,
      y = height(x, z)
    box(x, y + 1.29, z, 8, 2.72, 13, military)
    box(x, y + 1.15, z + 6.6, 2.26, 2.3, 0.24, 0x242a1e)
    for (const s of [-1, 1]) {
      box(x + s * 2, y + 3.48, z, 4.83, 0.21, 13.43, military, 0, 0, -s * 0.43)
      box(x + s * 2.7, y + 1.45, z + 6.5, 1.36, 0.98, 0.12, 0x383d2d)
    }
    plaque(x, y + 2.81, z + 6.79, 3.51, 0.92, sign('SECOURS', { bg: '#f3edc8', fg: '#296455' }))
  }

  // The disabled truck vents a windblown plume until Iris is evacuated.
  const cloud = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 31)
    g.addColorStop(0, '#ffffffe5')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const smoke = []
  for (let i = 0; i < 15; i++) {
    const puff = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: cloud, color: 0x343432, depthWrite: false }),
    )
    scene.add(puff)
    smoke.push(puff)
  }
  return (s) => {
    for (let i = 0; i < smoke.length; i++) {
      const t = (s.time * 0.084 + i / smoke.length) % 1
      const puff = smoke[i]
      puff.visible = !s.rescued && Math.abs(s.z - convoy.z) < 560
      puff.position.set(
        convoy.x - 9.6 + t * t * 16,
        height(convoy.x - 9.6, convoy.z + 3) + 2.42 + t * 21,
        convoy.z + 4 + Math.sin(7 * t) * t * 2,
      )
      puff.scale.setScalar(1.93 + t * 11.74)
      puff.material.opacity = (1 - t) * 0.58
    }
  }
}

export function createWorld(scene, { low = false } = {}) {
  const updateSky = landscape(scene, low)
  const kit = props(scene, low)
  const updateHangar = hangar(scene, kit)
  hamlets(kit)
  const updateFlags = routeMarkers(scene, kit)
  const updateStations = stations(scene, kit)
  kit.bake()
  const updateGrass = vegetation(scene, low)
  const updateTargets = range(scene)
  const shadow = contactPatch(scene, 5.3, 9.3, 0.91)
  const updateCrew = irisCrew(scene)
  const updateWeather = weather(scene, low)
  return {
    update(s, camera, dt) {
      kit.cull(camera)
      updateSky(camera, dt, s.weather)
      updateWeather(s)
      updateHangar(camera, dt)
      updateGrass(camera)
      updateTargets(s, dt)
      updateFlags(s)
      updateStations(s)
      updateCrew(s)
      shadow(s.x, s.z, s.yaw)
    },
  }
}
