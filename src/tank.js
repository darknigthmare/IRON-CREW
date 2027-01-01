import * as T from 'three'
import { colors, forge, group, makeHull, makeTurret, paintSurface, quarter } from './armor.js'
import { dashboard } from './dashboard.js'

const { cloth, dark, light, black, rubber, steel, steelLight, cream, panel, paint, red, yellow } = colors
const PI = Math.PI
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// Les vues et les corps utilisent la même origine, au niveau des yeux.
// Légers décalages latéraux pour dégager les mains et le mécanisme central.
const seats = {
  driver: { x: 0, y: 1.443, z: -2.356, width: 0.954, dash: [0, 1.178, -3.041] },
  gunner: { x: 0.728, y: 2.206, z: -0.856, width: 0.591, dash: [0.726, 1.975, -1.462] },
  loader: { x: -0.746, y: 2.209, z: -0.761, width: 0.494, dash: [-0.808, 1.977, -1.45] },
  commander: { x: 0.23, y: 2.975, z: 0.826, width: 0.462, dash: [0.23, 2.779, 0.341] },
}

function crew(f, role, parent) {
  const { ball, box, round } = f
  const { x, y, z } = seats[role]
  const person = group(parent, x, y, z)
  const head = group(person, 0, 0, 0.071)
  const helmet = 0x484e38
  ball(head, 0xac7559, 0, -0.024, -0.036, 0.107, 0.135, 0.111)
  ball(head, helmet, 0, 0.032, -0.003, 0.13, 0.149, 0.151)
  box(head, rubber, 0, 0.009, -0.143, 0.208, 0.068, 0.04)
  box(head, dark, 0, 0.053, -0.147, 0.232, 0.026, 0.089, -0.086)
  ball(head, cloth, 0, -0.101, -0.081, 0.099, 0.066, 0.076)
  round(person, dark, 0, -0.172, 0.066, 0.094, 0.109, 0.096)
  ball(person, cloth, 0, -0.441, 0.118, 0.213, 0.291, 0.136)
  box(person, dark, 0, -0.386, 0.084, 0.354, 0.311, 0.218)
  box(parent, rubber, x, y - 0.365, z + 0.279, 0.406, 0.584, 0.093)
  box(parent, rubber, x, y - 0.717, z + 0.095, 0.418, 0.097, 0.432)
  for (const side of [-1, 1]) {
    ball(head, 0x344344, side * 0.054, 0.009, -0.161, 0.044, 0.026, 0.013)
    round(head, rubber, side * 0.122, -0.013, 0.018, 0.075, 0.066, 0.075, 0, 0, quarter)
    round(head, dark, side * 0.148, -0.013, 0.018, 0.061, 0.043, 0.061, 0, 0, quarter)
    box(head, steel, side * 0.132, 0.068, 0.018, 0.017, 0.121, 0.035)
    box(person, helmet, side * 0.114, -0.383, -0.037, 0.058, 0.328, 0.041)
    box(person, steel, side * 0.114, -0.372, -0.061, 0.059, 0.037, 0.013)
    ball(person, cloth, side * 0.226, -0.373, 0.057, 0.092, 0.169, 0.101)
    box(person, light, side * 0.313, -0.337, 0.049, 0.006, 0.072, 0.084)
    ball(person, cloth, side * 0.128, -0.631, -0.115, 0.101, 0.112, 0.246)
    round(person, cloth, side * 0.146, -0.789, -0.318, 0.092, 0.376, 0.09, 0.178)
    ball(person, rubber, side * 0.146, -0.991, -0.391, 0.095, 0.076, 0.152)
  }
  round(head, black, 0.123, -0.052, -0.074, 0.008, 0.22, 0.008, 1.14)
  ball(head, black, 0.104, -0.097, -0.17, 0.023, 0.017, 0.026)
  return { person, head }
}

function glove(f, parent, side, x, y, z, lever = true) {
  const { box, ball, round, nut } = f
  const control = group(parent, x, y, z)
  if (lever) {
    round(control, steel, 0, -0.164, 0, 0.018, 0.311, 0.018)
    round(control, rubber, 0, 0, 0, 0.034, 0.181, 0.035)
    nut(control, steel, 0, 0.095, 0, 0.033, 0.014, 0.033)
    round(control, side > 0 ? red : black, 0, 0.108, 0, 0.022, 0.016, 0.022)
    round(control, rubber, 0, -0.214, 0, 0.062, 0.092, 0.062)
    for (let i = 0; i < 4; i++) {
      round(control, dark, 0, -0.187 - i * 0.017, 0, 0.071, 0.011, 0.071)
    }
  }
  const grip = group(control)
  const leather = 0x514839
  ball(grip, leather, 0.039 * side, -0.011, 0.036, 0.052, 0.071, 0.084)
  ball(grip, 0x6a6048, -0.029 * side, 0.013, 0.041, 0.023, 0.049, 0.036, 0.29, 0, -0.29 * side)
  for (let i = 0; i < 4; i++) {
    ball(
      grip,
      leather,
      0.026 * side,
      0.037 - i * 0.027,
      -0.04,
      0.055 - 0.004 * i,
      0.017,
      0.025,
      0,
      -0.326 * side,
    )
    ball(grip, 0x282821, 0.075 * side, 0.035 - i * 0.027, -0.002, 0.018, 0.014, 0.027)
  }
  box(grip, 0x625943, 0.078 * side, -0.024, 0.053, 0.022, 0.074, 0.065, -0.265, 0, -0.076 * side)
  round(grip, black, side * 0.044, -0.052, 0.116, 0.068, 0.056, 0.064, 1.909)
  round(grip, cloth, side * 0.053, -0.096, 0.219, 0.082, 0.226, 0.079, 1.945)
  round(grip, dark, side * 0.05, -0.062, 0.158, 0.086, 0.025, 0.078, 1.945)
  return { control, grip }
}

function shell(f, parent, x, y, z, ap) {
  const { round, cone } = f
  const body = group(parent, x, y, z)
  round(body, 0x988151, 0, -0.045, 0, 0.059, 0.278, 0.059)
  round(body, 0xb9a069, 0, -0.18, 0, 0.062, 0.022, 0.062)
  round(body, dark, 0, 0.117, 0, 0.056, 0.069, 0.056)
  cone(body, ap ? 0x494848 : 0xb35e45, 0, 0.201, 0, 0.055, 0.132, 0.055)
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
  const { control, grip } = glove(f, carriage, 1, 0.014, -0.06, 0.026, false)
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
    control.rotation.x = -carriage.rotation.x
    grip.visible = !vacant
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
  const { box, round, nut } = f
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
  const { box, nut, round, sign } = f
  const { x, y, z, width, dash } = seats[role]
  const { head, person } = crew(f, role, parent)
  const instruments = dashboard(f, parent, role, ...dash, width)
  const hands = []
  const short = role === 'commander'
  if (!short) {
    const center = { driver: 'PILOTAGE', gunner: 'POINTAGE', loader: 'MAGASIN' }[role]
    const notice = paintSurface(768, 72, (c) => {
      c.fillStyle = '#161d1c'
      c.fillRect(0, 0, 768, 72)
      c.fillStyle = '#d5d3c7'
      c.textAlign = 'center'
      c.font = 'bold 42px monospace'
      c.fillText('BL-04   /   ' + center, 384, 51)
    })
    const roof = role === 'driver' ? 1.71 : 2.447
    box(parent, black, x, roof, dash[2], width, 0.071, 0.121)
    trim(f, parent, role, x, roof, dash[2])
    sign(parent, notice, x, roof - 0.008, dash[2] + 0.115, 0.452, 0.045)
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
    const dx = short ? 0.258 : role === 'driver' ? 0.363 : 0.246
    const arm = glove(
      f,
      parent,
      side,
      x + dx * side,
      y - (short ? 0.239 : 0.264),
      z - (short ? 0.271 : 0.384),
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
    person.visible = !vacant
    head.visible = !active
    head.rotation.y = Math.sin(s.time * 0.8 + x * 7) * 0.112
    const lift = short ? 0.715 * clamp((s.hatch - 0.34) / 0.66, 0, 1) : 0
    person.position.y = y + lift
    hands.forEach(({ control, grip }, i) => {
      const angle = role === 'driver' ? 0.118 * clamp(s.speed / 7, -1, 1) + steer * (1 - 2 * i) : 0
      control.rotation.x = -angle
      control.position.z = z - (short ? 0.271 : 0.384) - angle * 0.234
      grip.visible = !vacant && !(role === 'loader' && i === 1 && (s.carried || s.loading))
    })
    instruments(s, dt, active, compact)
    return lift
  }
}

// Même châssis, mêmes axes et même trappe pour les transitions intérieur/extérieur.
// Seul le visage du joueur est caché depuis ses propres yeux.
export function createTank(scene) {
  const root = group(scene)
  root.name = 'VBC Bélier 04'
  const turret = group(root)
  const f = forge()
  const tracks = makeHull(root, f)
  const { gun, pitch, hatch } = makeTurret(turret, f)
  const load = loaderMechanism(f, turret)
  const cabins = Object.fromEntries(
    Object.keys(seats).map((role) => [role, cabin(f, role === 'driver' ? root : turret, role)]),
  )
  f.finish()
  const pivot = new T.Object3D()
  const q = new T.Quaternion()
  const relative = new T.Euler()
  let prevYaw
  let steer = 0

  function update(s, role, view, dt, camera) {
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
    tracks(dt, role === 'outside' ? s.speed : 0, role === 'outside' ? turn : 0)
    load(s, dt, view.vacant === 'loader')
    let lift = 0
    for (const seat in cabins) {
      lift += cabins[seat](s, dt, seat === role, steer, camera.aspect < 1, seat === view.vacant)
    }
    const seat = seats[role]
    if (!seat) return
    const optic = role === 'gunner' && view.optic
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
    const look = optic ? 0 : view.yaw
    const tilt = optic ? 0 : view.pitch
    relative.set(tilt + bob * 0.48, -look, Math.cos(s.time * 17) * jolt * 0.44, 'YXZ')
    camera.quaternion.copy(q).multiply(pivot.quaternion.setFromEuler(relative))
  }
  return { root, update }
}
