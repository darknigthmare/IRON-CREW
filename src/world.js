import { fieldScenery } from './world-interventions.js'
import { platoonCrossings } from './world-traffic.js'
import { groundMist } from './ground-mist.js'
import { placesScenery } from './world-places.js'
import { worldLife } from './world-life.js'
import { roadEvents } from './world-road.js'
import { signalMist } from './interventions.js'
import { convoyVehicle } from './world-convoy.js'
import * as THREE from 'three'
import { terrainFor } from './terrain.js'
import { approachNotice, azimuth, bends, forkNotices, milestones, nearBranch } from './world-placement.js'
import { landmarks } from './world-landmarks.js'
import { outposts, subsidence } from './world-outposts.js'
import { landscape } from './world-land.js'
import { paint, sign, grain } from './world-art.js'
import { props, hamlets } from './world-props.js'
import { vegetation } from './world-vegetation.js'
import { surfaces } from './world-materials.js'
import { hangar } from './world-garage.js'
import { veilleScene } from './world-veille.js'
import { irisCrew } from './world-iris.js'
import { weather } from './world-weather.js'
import { transport } from './world-logistics.js'
import { tracks } from './world-traces.js'
import { contactPatch, sunProjection } from './world-shadow.js'

function range(scene, { route, trainingGoal }) {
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
  return (s, dt, indoors) => {
    while (s.targets.length > pivots.length) addTarget()
    for (let i = 0; i < pivots.length; i++) {
      const { target, joint, beacon } = pivots[i],
        t = s.targets[i]
      target.visible = !indoors && !!t && t.active !== false
      if (!target.visible) continue
      const origin =
        s.mode === 'training' ? trainingGoal : s.route?.[t.stage] || route[t.stage] || trainingGoal
      target.position.set(t.x, t.y, t.z)
      target.rotation.y = t.facing ?? Math.atan2(origin.x - t.x, origin.z - t.z)
      joint.rotation.x += ((t.down ? -1.53 : 0) - joint.rotation.x) * (1 - Math.exp(-dt * 11))
      beacon.visible = !t.down && i === s.marked && Math.sin(s.time * 11) > -0.25
    }
  }
}

function routeMarkers(scene, { box, light, plaque }, terrain) {
  const { height, roadX, route, trainingGoal } = terrain
  const alpine = terrain.id === 'cimes'
  const color = alpine ? '#963820' : terrain.id === 'delta' ? '#125261' : '#26372e'
  const { branches, roadScale } = terrain
  const forks = forkNotices(terrain)
  for (const { x: forkX, y: forkY, z: approach, yaw: sway, split, name } of forks) {
    const fork = paint(768, 320, (c, w, h) => {
      c.fillStyle = color
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ffefc6'
      c.fillRect(0, 0, w, 104)
      c.fillStyle = color
      c.font = 'bold 54px sans-serif'
      c.fillText('PISTE PRINCIPALE', 200, 72, 540)
      c.fillStyle = '#ffefc6'
      c.fillText(name.toUpperCase(), 200, 194, 540)
      c.font = 'bold 42px sans-serif'
      c.fillStyle = '#ffce62'
      c.fillText('ITINÉRAIRE BIS', 200, 268)
      c.translate(104, 0)
      c.scale(split, 1)
      c.strokeStyle = color
      c.lineWidth = 15
      c.beginPath()
      c.moveTo(-26, 103)
      c.lineTo(-26, 21)
      c.moveTo(-60, 56)
      c.lineTo(-26, 21)
      c.lineTo(9, 56)
      c.stroke()
      c.strokeStyle = '#ffefc6'
      c.beginPath()
      c.moveTo(-26, 290)
      c.lineTo(-26, 103)
      c.moveTo(-26, 240)
      c.lineTo(58, 165)
      c.lineTo(58, 220)
      c.moveTo(58, 165)
      c.lineTo(0, 165)
      c.stroke()
      grain(c, w, h, 34)
    })
    for (const s of [-1, 1])
      box(
        forkX + s * 1.94 * Math.cos(sway),
        forkY + 1.6,
        approach - s * 1.94 * Math.sin(sway),
        0.15,
        3.8,
        0.15,
        0x535147,
      )
    box(forkX, forkY + 3.03, approach, 6.12, 2.54, 0.18, 0x434342, 0, sway)
    plaque(forkX + 0.1 * Math.sin(sway), forkY + 3.03, approach + 0.1 * Math.cos(sway), 6, 2.5, fork, sway)
  }
  // Espacement quasi constant en lacet. Le déport sur X est corrigé
  // selon la pente du tracé pour ne jamais empiéter sur la chaussée.
  for (const branch of branches) {
    const alternate = { roadX: branch.xAt }
    for (let z = branch.end + 12; z < branch.start; z += 23 / roadScale(z, true)) {
      for (const dir of [-1, 1]) {
        const x = branch.xAt(z) + dir * 6.77 * roadScale(z, true)
        if (Math.abs(x - roadX(z)) < 8.5 * roadScale(z) || terrain.blocked(x, z, 0.1)) continue
        const y = height(x, z),
          angle = azimuth(alternate, z)
        box(x, y + 0.58, z, 0.16, 1.37, 0.16, 0x4d5650, 0, angle)
        light(x, y + 1.11, z, 0.17, 0.23, 0.17, 0x6ad0ff, 0, angle)
      }
    }
  }
  // Les perches hautes restent lisibles au-dessus des congères.
  for (let z = 779; z > route.at(-1).z - 100; z -= 26 / roadScale(z)) {
    const yaw = azimuth(terrain, z)
    for (const side of [-1, 1]) {
      const x = roadX(z) + side * 6.77 * roadScale(z)
      if (nearBranch(terrain, x, z) || terrain.blocked(x, z, 0.1)) continue
      const y = height(x, z)
      const h = alpine ? 1.88 : 1
      box(x, y + h * 0.46, z, 0.15, h * 1.12, 0.15, 0xdedbc8, 0, yaw)
      box(x, y + h - 0.16, z, 0.16, 0.21, 0.16, alpine ? 0xae361b : 0x29302a, 0, yaw)
      if (alpine) box(x, y + 0.91, z, 0.16, 0.41, 0.16, 0xae361b, 0, yaw)
      light(x, y + h - 0.16, z, 0.115, 0.085, 0.17, 0xffc149, 0, yaw)
    }
  }
  const chevrons = [-1, 1].map((side) =>
    paint(256, 128, (c) => {
      c.fillStyle = '#ffdc7f'
      c.fillRect(0, 0, 256, 128)
      c.translate(128, 64)
      c.scale(side, 1)
      c.strokeStyle = '#191d1b'
      c.lineWidth = 28
      for (const base of [-83, -9, 65]) {
        c.beginPath()
        c.moveTo(base - 23, -65)
        c.lineTo(base + 16, 0)
        c.lineTo(base - 23, 65)
        c.stroke()
      }
    }),
  )
  const turns = bends(terrain, forks)
  for (const { x, z, yaw, km } of milestones(terrain, [...turns, ...forks])) {
    const y = height(x, z)
    box(x, y + 0.61, z, 0.17, 1.58, 0.17, 0x596253, 0, yaw)
    box(x, y + 1.81, z, 1.76, 0.86, 0.13, 0x3a3933, 0, yaw)
    box(x, y + 2.26, z, 1.76, 0.16, 0.13, 0xb32912, 0, yaw)
    const board = sign(km + ' km', { bg: '#f5edde', fg: '#242923', font: 98 })
    for (const side of [-1, 1]) {
      plaque(
        x + side * Math.sin(yaw) * 0.07,
        y + 1.81,
        z + side * Math.cos(yaw) * 0.07,
        1.68,
        0.79,
        board,
        side < 0 ? yaw + Math.PI : yaw,
      )
    }
  }
  for (const { x, z, yaw, direction } of turns) {
    const y = height(x, z)
    box(x, y + 0.53, z, 0.14, 1.33, 0.14, 0x535244, 0, yaw)
    box(x, y + 1.66, z, 1.98, 0.96, 0.08, 0x373d31, 0, yaw)
    for (const side of [-1, 1]) {
      const map = chevrons[side * direction > 0 ? 1 : 0]
      plaque(
        x + 0.048 * side * Math.sin(yaw),
        y + 1.66,
        z + 0.048 * side * Math.cos(yaw),
        1.92,
        0.91,
        map,
        yaw + (side < 0 ? Math.PI : 0),
      )
    }
  }
  // Pole line and spans stay outside the firing lanes.
  const cables = []
  const poles = []
  const stops = [...route, trainingGoal]
  let previous
  for (let z = 790; z > route.at(-1).z; z -= 42 / roadScale(z)) {
    const x = roadX(z) - 12.3 * roadScale(z),
      y = height(x, z)
    if (
      nearBranch(terrain, x, z, 10) ||
      terrain.blocked(x, z, 0.55) ||
      stops.some((p) => z > p.z - 180 && z < p.z + 40)
    ) {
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
    if (previous) poles.push({ z, end: cables.length / 3 })
    previous = { x, y, z }
  }
  const spans = new THREE.BufferGeometry()
  spans.setAttribute('position', new THREE.Float32BufferAttribute(cables, 3))
  const powerLines = new THREE.LineSegments(spans, new THREE.LineBasicMaterial({ color: 0x2c271f }))
  scene.add(powerLines)

  // Rails en bois et seuil de la piste au sortir du hangar.
  for (const s of [-1, 1]) {
    for (let k = 0; k <= 10; k++) {
      const x = s * 8.6,
        z = 795 - k * 3.1
      box(x, 0.66, z, 0.18, 1.4, 0.18, 0x69543e)
      if (k < 10) for (const y of [0.53, 1.09]) box(x, y, z - 1.55, 0.13, 0.17, 3.15, 0x958369)
    }
  }
  const haltSigns = []
  const flags = []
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
    flags.push(cloth)
  }
  flag(10, 792, true)
  const stop = sign('HALTE', { bg: '#b12e14', fg: '#ffefca', font: 98 })
  for (const [index, p] of [...route, trainingGoal].entries()) {
    const training = index === route.length
    const panel = sign(p.label.toUpperCase(), { bg: color, fg: '#fff4c8' })
    const x = p.x + 9.24,
      z = p.z
    const y = height(x, z)
    for (const side of [-1, 1]) box(x + side * 1.69, y + 1.04, z, 0.13, 2.27, 0.12, 0x494943)
    box(x, y + 2.85, z, 5.1, 1.4, 0.1, 0x353931)
    plaque(x, y + 2.85, z + 0.065, 5.1, 1.35, panel)
    plaque(x, y + 2.85, z - 0.065, 5.1, 1.35, training ? sign('RETOUR À LA BASE') : panel, Math.PI)
    for (const dir of [-1, 1]) {
      const halt = plaque(x, y + 1.45, z + 0.064 * dir, 3.42, 0.96, stop, dir < 0 ? Math.PI : 0)
      halt.userData.site = z
      haltSigns.push(halt)
    }
    flag(x + 2.67, z)
    const label = training ? 'RETOUR À LA BASE' : p.label.toUpperCase()
    const notice = sign(label + '   •   60 m', { bg: color })
    for (const step of training ? [-1] : [1, -1]) {
      const { x: xx, y: yy, z: zz, yaw } = approachNotice(terrain, p, step)
      box(xx, yy + 0.83, zz, 0.19, 1.97, 0.18, 0x4c4940)
      box(xx, yy + 2.37, zz, 4.76, 1.14, 0.12, 0x424e41, 0, yaw)
      plaque(xx + 0.069 * Math.sin(yaw), yy + 2.37, zz + 0.069 * Math.cos(yaw), 4.7, 1.05, notice, yaw)
    }
  }
  return (s, indoors, camera) => {
    // Les portées sont déjà triées du sud au nord dans un seul tampon.
    const z = camera.position.z
    let start = 0,
      end = 0
    for (const pole of poles) {
      if (pole.z < z - 630) break
      if (pole.z > z + 630) start = pole.end
      end = pole.end
    }
    spans.setDrawRange(start, end - start)
    powerLines.visible = !indoors && end > start
    for (const cloth of flags)
      cloth.visible = !indoors && camera.position.distanceToSquared(cloth.position) < 430 ** 2
    if (indoors) return
    const p = canvas.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      p.setZ(i, x * 0.093 * Math.sin(s.time * 4 - x * 3 - p.getY(i) * 0.45))
    }
    p.needsUpdate = true
    for (const sign of haltSigns) sign.visible &&= sign.userData.site === s.goal.z
  }
}

function stations(scene, kit, terrain) {
  const { height, route } = terrain
  const { box, detail, light, plaque, cover, pane } = kit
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
  for (const dir of [-1, 1]) {
    for (const n of [-1, 0, 1]) {
      detail(x + dir * 2.03, y + 9.692, z + n, 0.19, 1.74, 0.116, dark)
      detail(x + n, y + 9.692, z + dir * 2.03, 0.116, 1.74, 0.19, dark)
    }
    pane(x + dir * 2.015, y + 9.692, z, 0.076, 1.74, 4.11, 0x526266)
    pane(x, y + 9.692, z + dir * 2.015, 4.11, 1.74, 0.076, 0x526266)
    for (let i = 0; i < 6; i++) {
      const row = y + 6.97 + i * 0.361
      detail(x + dir * 2.112, row, z, 0.045, 0.045, 4.24, dark)
      detail(x, row, z + dir * 2.112, 4.24, 0.045, 0.045, dark)
    }
  }
  plaque(x, y + 7.86, z + 2.157, 3.54, 0.82, sign('PC   •   RADIO'))
  box(x, y + 10.62, z, 5, 0.23, 5, military)
  box(x, y + 6.85, z, 4.68, 0.29, 4.68, dark)
  box(x, y + 14.1, z, 0.13, 7.07, 0.13, 0x4a4741)
  for (const h of [13, 15, 16]) box(x, y + h, z, 3.31, 0.1, 0.1, 0xb6b0a1)
  light(x, y + 17.75, z, 0.24, 0.25, 0.24, 0xf33d0f)
  for (let j = 0; j < 13; j++) box(x, y + 0.31 + j * 0.55, z + 2.42, 0.86, 0.077, 0.14, 0x6d5542)
  for (const s of [-1, 1]) box(x + s * 0.43, y + 3.55, z + 2.42, 0.09, 7.31, 0.14, 0x6d5542)

  const convoy = route[2]
  transport(scene, kit, convoy.x - 9.6, convoy.z + 1, terrain)
  transport(scene, kit, convoy.x + 10.1, convoy.z + 16, terrain)
  // L'atelier mobile d'Endurance reste un repère physique sur les autres
  // itinéraires. L'enseigne est visible sur les deux approches.
  const supply = route[5]
  const sx = supply.x + 15,
    sz = supply.z + 14
  const sy = height(sx, sz)
  transport(scene, kit, sx, sz, terrain)
  const service = sign('ATELIER MOBILE', { bg: '#f5cb59', fg: '#39281b' })
  for (const dir of [-1, 1]) {
    const xx = sx + dir * 0.96
    box(xx, sy + 3.14, sz - 0.35, 0.11, 0.82, 0.13, dark)
    light(xx, sy + 3.98, sz - 0.35, 0.22, 0.22, 0.22, 0xff9524)
    plaque(sx, sy + 3.51, sz - 0.35 + dir * 0.08, 2.56, 0.64, service, dir < 0 ? Math.PI : 0)
  }
  box(sx, sy + 3.51, sz - 0.35, 2.68, 0.73, 0.15, dark)
  const evac = route[3]
  transport(scene, kit, evac.x + 14.5, evac.z + 12, terrain)
  for (let k = 0; k < 3; k++) {
    const x = evac.x - 17 - k * 11,
      z = evac.z - 6,
      y = height(x, z)
    box(x, y + 1.15, z, 8, 2.5, 13, military)
    cover(x, y + 2.399, z, 8.07, 4.12, 13.21, 0x7d8059, -Math.PI / 2)
    for (let j = 0; j < 6; j++) {
      const dz = z - 6.46 + j * 2.578
      cover(x, y + 2.397, dz, 8.152, 4.24, 0.112, 0x52503c, -Math.PI / 2)
      for (const dir of [-1, 1]) {
        detail(x + dir * 4.036, y + 1.15, dz, 0.107, 2.52, 0.111, 0x474f38)
        detail(x + dir * 4.5, y + 1.18, dz, 0.046, 2.67, 0.054, 0x706949, 0, 0, dir * 0.382)
      }
    }
    box(x, y + 1.15, z + 6.6, 2.26, 2.3, 0.24, 0x242a1e)
    for (const s of [-1, 1]) {
      detail(x + s * 1.12, y + 1.23, z + 6.76, 0.11, 2.46, 0.125, 0x464936)
      detail(x + s * 2.7, y + 1.45, z + 6.63, 0.081, 1.1, 0.114, 0x69714d)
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
  const exhaust = smoke.slice(0, 7).map((puff) => {
    const fume = new THREE.Sprite(puff.material.clone())
    scene.add(fume)
    return fume
  })
  return (s) => {
    for (let i = 0; i < exhaust.length; i++) {
      const puff = exhaust[i]
      puff.visible = (s.fault === 'engine' || s.fault === 'tracks') && s.engine
      if (!puff.visible) continue
      const u = (s.time * 0.48 + i / exhaust.length) % 1
      const motor = s.fault === 'engine'
      const x = motor ? 0.73 : -1.59,
        z = (motor ? 3.12 : 1.75) + s.speed * u * 0.75
      const sin = Math.sin(s.yaw),
        cos = Math.cos(s.yaw)
      puff.position.set(
        s.x + x * cos - z * sin + u * u * 1.87,
        s.y + (motor ? 1.32 : 0.74) + u * (motor ? 4.7 : 1.27),
        s.z + x * sin + z * cos,
      )
      puff.scale.setScalar(0.3 + u * (motor ? 2.45 : 1.18))
      puff.material.opacity = (1 - u) * (motor ? 0.63 : 0.32)
    }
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

export function createWorld(scene, { low = false, mapId = 'orne', upload, prefs } = {}) {
  const terrain = terrainFor(mapId)
  const maps = surfaces(low, terrain)
  const grove = vegetation(scene, low, terrain)
  const updateSky = landscape(scene, low, maps, grove.ao, terrain, prefs)
  const updateMist = groundMist(scene, terrain, prefs)
  const kit = props(scene, low, maps)
  const fixtures = []
  const updateHangar = hangar(scene, kit, terrain, fixtures)
  const updateVeille = veilleScene(scene, terrain, low, fixtures)
  kit.bake(true)
  hamlets(kit, terrain)
  placesScenery(kit, terrain)
  const updateFlags = routeMarkers(scene, kit, terrain)
  const updateStations = stations(scene, kit, terrain)
  subsidence(kit, terrain)
  kit.bake()
  const updateLandmarks = landmarks(scene, kit, terrain)
  const updateOutposts = outposts(scene, kit, terrain)
  kit.bake(false, low ? 540 : 780)
  const updateTargets = range(scene, terrain)
  const printTracks = tracks(scene, low, terrain)
  const fallbackSun = low ? sunProjection(scene, terrain) : null
  const shadow = contactPatch(scene, 5.3, 9.3, 0.91, terrain)
  const updateCrew = irisCrew(scene, terrain)
  const updateConvoy = convoyVehicle(scene, terrain, maps)
  const updateField = fieldScenery(scene, terrain, maps)
  const updateTraffic = platoonCrossings(scene, terrain)
  const updateRoadside = roadEvents(scene, terrain, maps, low)
  const updateLife = worldLife(scene, terrain)
  let originalFog
  const updateWeather = weather(scene, low, terrain)
  // Cull the landscape when the floor and walls fully mask the doorway.
  // High windows are frosted. They still pass sunlight and show the sky.
  const gate = new THREE.Box3(new THREE.Vector3(-10.2, -0.1, 804.81), new THREE.Vector3(10.2, 9.58, 805.2))
  const view = new THREE.Frustum()
  const vp = new THREE.Matrix4()
  function sheltered(camera) {
    const { x, y, z } = camera.position
    camera.updateMatrixWorld()
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    view.setFromProjectionMatrix(vp)
    return Math.abs(x) <= 9.7 && y <= 4.5 && z >= 805.22 && z <= 833.65 && !view.intersectsBox(gate)
  }
  return {
    update(s, camera, dt) {
      const indoors = sheltered(camera)
      if (originalFog !== undefined) scene.fog.density = originalFog
      updateSky(camera, dt, s.weather, indoors, s)
      const mist = signalMist(s)
      const glass = !!camera.userData.fieldGlass
      originalFog = mist || glass ? scene.fog.density : undefined
      // Les jumelles ne doivent pas hériter du brouillard de réduction
      // de détail du mode Économie. La nappe locale reste opaque.
      if (glass) scene.fog.density = s.weather === 'rain' ? 0.0059 : s.weather === 'dusk' ? 0.0039 : 0.00245
      if (mist) scene.fog.density = Math.hypot(scene.fog.density, mist)
      updateMist(s, dt, indoors)
      kit.stream(camera, dt, upload)
      kit.cull(camera, indoors, view)
      updateWeather(s, camera)
      updateHangar(camera, dt, s)
      updateVeille(s, camera)
      grove.update(camera, dt, indoors)
      updateTargets(s, dt, indoors)
      updateFlags(s, indoors, camera)
      updateStations(s)
      updateLandmarks(s, camera, indoors)
      updateOutposts(s, camera, indoors)
      updateCrew(s)
      updateConvoy(s, camera)
      updateField(s, camera)
      updateTraffic(s, camera)
      updateRoadside(s, camera, indoors)
      updateLife(s, camera, dt, indoors)
      printTracks(s)
      shadow(s.x, s.z, s.yaw)
      fallbackSun?.(s)
    },
  }
}
