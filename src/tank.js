import * as T from 'three'
import { colors, forge, group, makeHull, makeTurret, paintSurface, quarter } from './armor.js'
import { sensor, automaticLoader } from './autoloader.js'
import { crew, glove } from './crew-mesh.js'
import { dashboard } from './dashboard.js'

const { rim, dark, black, rubber, steel, steelLight, cream, panel, paint, red, yellow } = colors
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// Les vues et les corps utilisent la même origine, au niveau des yeux.
// Légers décalages latéraux pour dégager les mains et le mécanisme central.
const seats = {
  driver: { x: 0, y: 1.443, z: -2.356, width: 0.954, dash: [0, 1.178, -3.041] },
  gunner: { x: 0.728, y: 2.206, z: -0.856, width: 0.591, dash: [0.726, 1.975, -1.462] },
  loader: { x: -0.746, y: 2.209, z: -0.761, width: 0.494, dash: [-0.808, 1.977, -1.45] },
  commander: { x: 0.23, y: 2.975, z: 0.826, width: 0.403, dash: [0.23, 2.797, 0.391] },
}

function shell(f, parent, x, y, z, ap) {
  const { round, turn } = f
  const body = group(parent, x, y, z)
  turn(body, 0x988151, 0, 0, 0, [
    [0, -0.183],
    [0.059, -0.181],
    [0.059, -0.157],
    [0.058, 0.061],
    [0.055, 0.073],
    [0.055, 0.084],
    [0.048, 0.088],
    [0, 0.089],
  ])
  for (const y of [-0.154, 0.066, 0.081]) round(body, 0xb9a069, 0, y, 0, 0.059, 0.006, 0.059)
  round(body, steel, 0, -0.191, 0, 0.015, 0.006, 0.015)
  round(body, 0xb9a069, 0, -0.18, 0, 0.062, 0.022, 0.062)
  round(body, dark, 0, 0.117, 0, 0.056, 0.069, 0.056)
  turn(body, ap ? 0x494848 : 0xb35e45, 0, 0, 0, [
    [0.055, 0.132],
    [0.054, 0.17],
    [0.049, 0.198],
    [0.041, 0.221],
    [0.028, 0.244],
    [0.011, 0.263],
    [0, 0.267],
  ])
  round(body, ap ? yellow : cream, 0, 0.12, 0, 0.059, 0.026, 0.059)
  return body
}

function loaderMechanism(f, turret) {
  const { box, round, sign } = f
  const rack = group(turret, -1.09, 2.085, -0.504)
  const reserve = []
  for (let i = 0; i < 9; i++) {
    const z = i * 0.148
    reserve.push(shell(f, rack, 0, 0.055, z, i % 2 === 0))
    round(rack, panel, 0, -0.026, z, 0.068, 0.062, 0.068)
  }
  box(rack, steel, 0.075, -0.026, 0.59, 0.023, 0.053, 1.398)
  box(rack, rubber, 0.094, 0.19, 0.59, 0.032, 0.046, 1.362)
  const caution = paintSurface(512, 96, (c) => {
    c.fillStyle = '#dca23d'
    c.fillRect(0, 0, 512, 96)
    c.translate(-40, 0)
    c.transform(1, 0, -0.6, 1, 0, 0)
    c.fillStyle = '#272c29'
    for (let i = 0; i < 12; i++) c.fillRect(i * 59, 0, 31, 96)
  })
  sign(rack, caution, 0.09, -0.026, 0.59, 1.31, 0.038, 0, quarter)
  const carriage = group(turret)
  const ap = shell(f, carriage, 0, 0, 0, true)
  const he = shell(f, carriage, 0, 0, 0, false)
  const { control, grip } = glove(f, carriage, 1, 0.001, -0.059, 0.002)
  const automatic = automaticLoader(f, turret, carriage, caution)
  let raised = 0
  return (s, dt, vacant) => {
    reserve.forEach((v, i) => {
      v.visible = i < s.ammo
    })
    const type = s.carried
    const loading = s.loading || 0
    raised = type ? Math.min(1, raised + dt * 3.64) : 0
    carriage.visible = Boolean(type || loading)
    ap.visible = type !== 'HE'
    he.visible = !ap.visible
    const a = raised
    const b = T.MathUtils.smoothstep(loading, 0.18, 0.81)
    const c = T.MathUtils.smoothstep(loading, 0.81, 1)
    carriage.position.set(
      -1.029 + 0.468 * a + 0.554 * b,
      2.105 + 0.11 * a - 0.042 * b,
      -1.168 + 0.021 * a + 1.425 * b - 0.231 * c,
    )
    carriage.rotation.x = -0.35 * a - 1.221 * b
    control.rotation.x = b * 0.27
    automatic(s)
    grip.visible = !vacant && s.vehicle !== 'belierA'
  }
}

// Le verre et ses marques sont dans le monde, derrière les montants.
function windshield(f, parent, x, y, z, width) {
  const glass = paintSurface(512, 256, (c, w, h) => {
    const gradient = c.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, '#111e29ca')
    gradient.addColorStop(0.21, '#172e411c')
    gradient.addColorStop(0.61, '#5276760b')
    gradient.addColorStop(1, '#a2784969')
    c.fillStyle = gradient
    c.fillRect(0, 0, w, h)
    c.lineWidth = 1.1
    for (let i = 0; i < 870; i++) {
      const u = (i * 331) % w
      const v = ((i * 71) % (h - 1)) / h
      const dirt = v ** 4
      c.fillStyle = i % 2 ? '#f5ead12d' : '#2e2f2755'
      c.fillRect(u, h * (i % 5 === 0 ? 1 - dirt : dirt), 1.6, 1.6)
      if (i % 59 === 0) {
        c.strokeStyle = '#d9d3be22'
        c.beginPath()
        c.moveTo(u, v * h)
        c.lineTo(u + 10, v * h + 13)
        c.stroke()
      }
    }
  })
  const pane = f.sign(parent, glass, x, y, z, width, 0.433, 0, 0, true)
  pane.material.depthWrite = false
  pane.material.side = T.DoubleSide
}

function trim(f, parent, role, x, roof, z) {
  const { bevel: box, round, nut, cable } = f
  const driver = role === 'driver'
  const width = driver ? 0.69 : 0.334
  windshield(f, parent, x, roof - 0.233, z - 0.039, width * 2)
  // Trappe d'accès, durites et colliers de serrage.
  box(parent, panel, x, roof - 0.008, z + 0.099, 0.493, 0.073, 0.027)
  for (const k of [-1, 1]) {
    const end = x + k * (width - 0.057)
    nut(parent, paint, x + k * 0.233, roof - 0.008, z + 0.116, 0.008, 0.016, 0.008, quarter)
    round(parent, rubber, end, roof - 0.021, z + 0.296, 0.017, 0.645, 0.017, quarter)
    round(
      parent,
      k === 1 ? 0x805038 : steel,
      end - k * 0.031,
      roof - 0.019,
      z + 0.296,
      0.009,
      0.643,
      0.009,
      quarter,
    )
    for (let i = 0; i < 4; i++) {
      box(parent, dark, end - k * 0.011, roof - 0.004, z + 0.12 + i * 0.12, 0.077, 0.081, 0.023)
      box(parent, steel, end - k * 0.011, roof - 0.046, z + 0.12 + i * 0.12, 0.051, 0.009, 0.019)
    }
    // Deux faisceaux de part et d'autre du volet supérieur.
    const inset = x + k * (driver ? 0.481 : 0.296)
    for (let i = 0; i < 2; i++) {
      const px = inset - k * i * 0.017
      cable(
        parent,
        i ? steel : rubber,
        [
          [px, roof + 0.043, z + 0.592],
          [px, roof - 0.021, z + 0.431],
          [px, roof - 0.024, z + 0.182],
          [px, roof - 0.037, z + 0.093],
          [px, roof - 0.095, z + 0.072],
          [end + k * 0.058, roof - 0.123, z + 0.058],
        ],
        0.008,
      )
    }
    for (const nz of [0.158, 0.348]) {
      box(parent, panel, inset - k * 0.008, roof - 0.004, z + nz, 0.069, 0.089, 0.028)
      nut(parent, steel, inset - k * 0.026, roof - 0.053, z + nz, 0.009, 0.014, 0.009)
    }
    if (driver) {
      const dx = x + k * 0.369
      box(parent, dark, dx, roof - 0.008, z + 0.088, 0.211, 0.063, 0.045)
      for (let i = -3; i <= 3; i++) {
        box(parent, black, dx + i * 0.024, roof - 0.008, z + 0.116, 0.011, 0.041, 0.013, 0, 0, -0.33)
      }
    } else {
      const side = role === 'loader' ? -1 : 1
      if (k !== side) continue
      const dx = x + k * 0.376
      box(parent, panel, dx, roof - 0.223, z + 0.176, 0.077, 0.362, 0.31)
      for (let i = 0; i < 8; i++) {
        box(parent, black, dx - k * 0.041, roof - 0.117 - i * 0.018, z + 0.162, 0.007, 0.01, 0.183)
      }
      for (let i = 0; i < 3; i++) {
        round(
          parent,
          rubber,
          dx - k * 0.041,
          roof - 0.319,
          z + 0.11 + i * 0.072,
          0.029,
          0.047,
          0.029,
          0,
          0,
          quarter,
        )
        round(
          parent,
          i === 1 ? red : paint,
          dx - k * 0.068,
          roof - 0.319,
          z + 0.11 + i * 0.072,
          0.017,
          0.036,
          0.017,
          0,
          0,
          quarter,
        )
      }
    }
  }
}

function cabin(f, parent, role) {
  const { bevel: box, nut, round, sign } = f
  const { x, y, z, width, dash } = seats[role]
  const { head, person } = crew(f, parent, seats[role])
  const instruments = dashboard(f, parent, role, ...dash, width)
  const hands = []
  const plaques = []
  const short = role === 'commander'
  if (!short) {
    const center = { driver: 'PILOTAGE', gunner: 'POINTAGE', loader: 'MAGASIN' }[role]
    const notices = ['BL-04', 'BL-04 A'].map((id) =>
      paintSurface(768, 72, (c) => {
        c.fillStyle = '#161d1c'
        c.fillRect(0, 0, 768, 72)
        c.fillStyle = '#d5d3c7'
        c.textAlign = 'center'
        c.font = 'bold 42px monospace'
        c.fillText(id + '   /   ' + center, 384, 51)
      }),
    )
    const roof = role === 'driver' ? 1.71 : 2.447
    box(parent, black, x, roof, dash[2], width, 0.071, 0.121)
    trim(f, parent, role, x, roof, dash[2])
    // Plafonnier encastré et carter au-dessus du viseur.
    box(parent, panel, x, roof + 0.013, dash[2] + 0.281, 0.45, 0.046, 0.179)
    box(parent, black, x, roof - 0.011, dash[2] + 0.275, 0.301, 0.02, 0.121)
    for (let i = -3; i <= 3; i++)
      box(parent, i === 0 ? yellow : steel, x + i * 0.038, roof - 0.022, dash[2] + 0.275, 0.027, 0.009, 0.107)
    for (const k of [-1, 1]) {
      nut(parent, steel, x + k * 0.204, roof - 0.012, dash[2] + 0.271, 0.011, 0.029, 0.011)
      box(parent, panel, x + k * (width / 2 + 0.033), dash[1] - 0.12, dash[2], 0.067, 0.32, 0.115)
    }
    for (const notice of notices)
      plaques.push(sign(parent, notice, x, roof - 0.008, dash[2] + 0.115, 0.452, 0.045))
    for (const side of [-1, 1]) {
      const wall = x + side * (role === 'driver' ? 0.69 : 0.334)
      box(parent, rubber, wall, y, dash[2], 0.064, 0.502, 0.156)
      box(parent, panel, wall + 0.009, y, dash[2] + 0.058, 0.059, 0.502, 0.061)
      for (let i = -2; i < 3; i++) {
        nut(parent, steelLight, wall + 0.01, y + 0.09 * i, dash[2] + 0.094, 0.009, 0.008, 0.009, quarter)
      }
    }
  }
  for (const side of [-1, 1]) {
    const dx = short ? 0.258 : role === 'driver' ? 0.385 : 0.284
    const arm = glove(
      f,
      parent,
      side,
      x + dx * side,
      y - (short ? 0.238 : 0.225),
      z - (short ? 0.271 : 0.384),
      seats[role],
    )
    hands.push(arm)
    if (!short) {
      const ax = x + side * (role === 'driver' ? 0.64 : 0.399)
      const depth = z - 0.213
      box(parent, panel, ax, y - 0.259, depth, 0.12, 0.176, 0.487)
      round(parent, rubber, ax, y - 0.164, depth, 0.023, 0.343, 0.023, quarter)
      for (const off of [-0.168, 0.168]) {
        round(parent, steel, ax, y - 0.183, depth + off, 0.021, 0.056, 0.021)
      }
    }
  }
  return (s, dt, active, steer, compact, vacant) => {
    if (plaques.length) {
      plaques[1].visible = s.vehicle === 'belierA'
      plaques[0].visible = !plaques[1].visible
    }
    person.visible = !vacant
    head.visible = !active
    head.rotation.y = Math.sin(s.time * 0.8 + x * 7) * 0.112
    const lift = short ? 0.715 * clamp((s.hatch - 0.34) / 0.66, 0, 1) : 0
    person.position.y = y + lift
    hands.forEach(({ control, grip, pose }, i) => {
      const angle = role === 'driver' ? 0.118 * clamp(s.speed / 7, -1, 1) + steer * (1 - 2 * i) : 0
      control.rotation.x = -angle
      grip.position.y = lift * 0.72
      grip.rotation.x = -s.recoil * 0.19
      grip.position.z = s.recoil * 0.033
      control.position.z = z - (short ? 0.271 : 0.384) - angle * 0.234
      grip.visible = !vacant && !(role === 'loader' && i === 1 && (s.carried || s.loading))
      pose(grip, lift)
    })
    instruments(s, dt, active, compact)
    return lift
  }
}

// Même châssis, mêmes axes et même trappe pour les transitions intérieur/extérieur.
// Seul le visage du joueur est caché depuis ses propres yeux.
export function createTank(scene, options = {}) {
  const root = group(scene)
  root.name = 'VBC Bélier 04'
  const turret = group(root)
  const f = forge(options)
  const tracks = makeHull(root, f)
  const { gun, pitch, hatch, markings } = makeTurret(turret, f)
  const optics = sensor(f, turret)
  const mechanism = group(turret)
  // Caillebotis de la couronne et arrêts de course sous la culasse.
  f.round(mechanism, panel, 0, 1.786, 0, 1.237, 0.025, 1.237)
  f.rim(mechanism, rubber, 0, 1.791, 0, 0.998, 0.998, 0.244, quarter)
  for (const k of [-1, 1]) {
    f.bevel(mechanism, rim, k * 0.46, 1.81, 0, 0.778, 0.024, 1.325)
    for (let i = 0; i < 15; i++) f.box(mechanism, steel, k * 0.46, 1.827, -0.612 + i * 0.087, 0.623, 0.012, 0.021)
    for (const u of [-1, 1]) {
      f.bevel(mechanism, rubber, k * 0.435, 1.825, u * 0.686, 0.727, 0.04, 0.049)
      for (let i = 0; i < 4; i++)
        f.nut(mechanism, steel, k * (0.177 + i * 0.168), 1.843, u * 0.686, 0.019, 0.016, 0.019)
    }
  }
  const load = loaderMechanism(f, mechanism)
  const cabins = Object.keys(seats).map((role) => {
    const station = group(role === 'driver' ? root : turret)
    station.name = role
    return { role, station, update: cabin(f, station, role) }
  })
  f.finish()
  const lamp = options.low ? null : new T.PointLight(0xffcc88, 0.18, 1.28)
  if (lamp) {
    lamp.name = 'Éclairage de bord'
    scene.add(lamp)
  }
  const pivot = new T.Object3D()
  const q = new T.Quaternion()
  const relative = new T.Euler()
  let prevYaw
  let steer = 0

  function update(s, role, view, dt, camera) {
    f.coating(s.livery)
    optics(s)
    markings(s.vehicle === 'belierA')
    root.position.set(s.x, s.y, s.z)
    root.rotation.set(s.pitch, -s.yaw, s.roll, 'YXZ')
    turret.rotation.y = -s.turret
    pitch.rotation.x = s.elevation
    gun.position.z = 0.254 * s.recoil
    hatch.rotation.x = s.hatch * 1.965
    const delta = s.yaw - (prevYaw ?? s.yaw)
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    prevYaw = s.yaw
    steer = T.MathUtils.damp(steer, clamp(turn / Math.max(dt, 0.005), -0.32, 0.32), 12, dt)
    const outside = role === 'outside'
    const optic = role === 'gunner' && view.optic
    tracks(dt, s.speed, turn, outside)
    // Les cloisons isolent le conducteur et les postes de tourelle. Leur
    // intérieur reste visible à pied à travers les sabords et l'écoutille.
    const crewBay =
      !optic &&
      (role === 'gunner' ||
        role === 'loader' ||
        (role === 'commander' && view.pitch < -0.55) ||
        (outside && camera.position.distanceToSquared(root.position) < 70))
    mechanism.visible = crewBay
    load(s, dt, view.vacant === 'loader')
    let lift = 0
    for (const cabin of cabins) {
      const active = cabin.role === role
      cabin.station.visible =
        cabin.role === 'driver'
          ? active || outside
          : cabin.role === 'commander'
            ? role !== 'driver' && !optic
            : crewBay
      if (cabin.role === 'loader' && s.vehicle === 'belierA') cabin.station.visible = false
      if (cabin.station.visible) {
        lift += cabin.update(s, dt, active, steer, camera.aspect < 1, cabin.role === view.vacant)
      }
    }
    const seat = seats[role]
    if (lamp) lamp.intensity = seat && !view.optic && lift < 0.05 ? 0.192 : 0
    if (!seat) return
    const shake = view.shake || 0
    const jolt = view.stable ? 0 : (s.engine ? 0.0008 : 0) + Math.abs(s.speed) * 0.00029 + 0.012 * shake
    const bob = Math.sin(68 * s.time) * jolt
    const mount = optic ? pitch : role === 'driver' ? root : turret
    mount.updateWorldMatrix(true, false)
    q.setFromRotationMatrix(mount.matrixWorld)
    if (optic) {
      // La simulation garde le pivot optique sur la verticale de la caisse.
      pivot.position.set(0, 0, -5.65).applyQuaternion(q)
      camera.position.set(s.x, s.y + 2.23, s.z).add(pivot.position)
    } else {
      camera.position.set(seat.x, seat.y + bob + (role === 'commander' ? lift : 0), seat.z)
      camera.position.applyMatrix4(mount.matrixWorld)
    }
    if (lamp && lamp.intensity)
      lamp.position.set(seat.x, seat.y + 0.134, seat.z - 0.183).applyMatrix4(mount.matrixWorld)
    const look = optic ? 0 : view.yaw
    const tilt = optic ? 0 : view.pitch
    relative.set(tilt + bob * 0.48, -look, Math.cos(s.time * 17) * jolt * 0.44, 'YXZ')
    camera.quaternion.copy(q).multiply(pivot.quaternion.setFromEuler(relative))
  }
  return { root, update }
}
