import { roomWalls, roomZ, furniture } from './base-layout.js'
import { warningPulse } from './base-warning.js'
import { paint, sign, grain } from './world-art.js'

const halfPi = Math.PI / 2
const black = 0x202827,
  steel = 0x42534e,
  trim = 0x8c9389,
  cream = 0xc9c3aa,
  brass = 0xbd873d

function tuningDial() {
  return paint(768, 220, (c, w, h) => {
    c.fillStyle = '#16211f'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#abdca3'
    c.font = 'bold 34px monospace'
    c.fillText('RX   04   ACADEMIE', 37, 54)
    c.fillText('LOCAL', 604, 54)
    c.font = 'bold 24px monospace'
    for (let i = 0; i < 101; i++) {
      const x = 34 + i * 7
      c.fillRect(x, 88, 2, i % 5 === 0 ? 37 : 16)
      if (i % 10 === 0) c.fillText(40 + i / 5, x - 12, 156)
    }
    c.fillStyle = '#fbac62'
    c.fillRect(341, 65, 5, 106)
    c.fillRect(34, 184, 701, 5)
    grain(c, w, h, 18)
  })
}
function radio({ box, detail, drum, light, plaque }) {
  const z = roomZ
  box(7.68, 1.31, z, 0.73, 0.68, 1.97, steel)
  box(7.29, 1.31, z, 0.073, 0.629, 1.914, black)
  box(7.24, 1.31, z, 0.047, 0.55, 1.821, trim)
  plaque(7.209, 1.425, z - 0.116, 0.695, 0.188, tuningDial(), -halfPi, 0, 0x939393)
  for (const dz of [-0.778, -0.42, -0.238, -0.04, 0.214, 0.687, 0.788]) {
    const size = dz === 0.214 ? 0.091 : 0.051
    drum(7.174, 1.195, z + dz, size * 2, 0.111, size * 2, black, 0, 0, halfPi)
    drum(7.11, 1.195, z + dz, size * 1.72, 0.026, size * 1.72, steel, 0, 0, halfPi)
    detail(7.094, 1.195 + size * 0.39, z + dz, 0.012, size * 0.63, 0.006, cream)
  }
  for (let i = 0; i < 9; i++) {
    detail(7.208, 1.306 + i * 0.022, z + 0.63, 0.019, 0.012, 0.421, black)
    detail(7.526 + i * 0.046, 1.657, z, 0.019, 0.013, 1.41, black)
  }
  for (let i = 0; i < 4; i++)
    light(7.204, 1.452, z - 0.791 + i * 0.061, 0.031, 0.034, 0.033, i < 2 ? 0xa9d890 : 0xf4bf5b)
  // Combiné, fourche et cordon spiralé rejoignant la façade.
  box(7.161, 1.427, z - 1.024, 0.092, 0.33, 0.079, black)
  for (const side of [-1, 1]) {
    drum(7.118, 1.427 + side * 0.151, z - 1.024, 0.134, 0.109, 0.134, black, 0, 0, halfPi)
    detail(7.106, 1.427 + side * 0.092, z - 0.976, 0.137, 0.025, 0.196, steel)
  }
  for (let i = 0; i < 22; i++) {
    const t = i / 21
    drum(
      7.173,
      1.336 - 0.506 * Math.sin(Math.PI * t),
      z - 1.024 + t * 0.359,
      0.026,
      0.057,
      0.057,
      black,
      halfPi,
    )
  }
  // Sacs de documentation et antenne télescopique.
  for (let i = 0; i < 3; i++)
    drum(7.91, 1.9 + i * 0.49, z + 0.91, 0.026 - i * 0.005, 0.5, 0.026 - i * 0.005, black)
  for (const side of [-1, 1]) box(7.57, 1.018, z + side * 1.188, 0.532, 0.079, 0.251, cream)
}

function workbench({ box, detail, plaque }) {
  box(8.99, 1.518, 812.84, 0.438, 0.625, 1.87, steel)
  box(8.746, 1.515, 812.84, 0.062, 0.559, 1.8, black)
  plaque(
    8.703,
    1.692,
    812.84,
    1.58,
    0.176,
    sign('CASIER   /   DIAGNOSTIC', { font: 58, bg: '#202824', border: false }),
    -halfPi,
  )
  const lcd = paint(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128)
    c.fillStyle = '#ffae73'
    c.beginPath()
    c.arc(64, 64, 55, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffdaa3'
    c.fillRect(46, 27, 24, 10)
  })
  const lights = []
  for (const [i, label] of ['MOTEUR', 'CHENILLES', 'RADIO'].entries()) {
    const z = 812.84 + (i - 1) * 0.54
    plaque(8.703, 1.335, z, 0.498, 0.102, sign(label, { font: 64, fg: '#dfddbc', bg: '#252d2c' }), -halfPi)
    detail(8.693, 1.49, z, 0.043, 0.157, 0.157, trim)
    const lens = plaque(8.667, 1.49, z, 0.15, 0.15, lcd, -halfPi)
    lens.material.color.setHex(0x282828)
    lens.material.transparent = true
    lights.push(lens.material.emissive)
  }
  return (state) => {
    const pulse = warningPulse(state)
    const active = ['engine', 'tracks', 'radio'].indexOf(state.fault)
    for (const [i, lamp] of lights.entries())
      lamp.setHex(
        !state.incident || i !== active
          ? 0x080808
          : state.repair
            ? 0x985e45
            : pulse >= 0
              ? 0xffdd9b
              : 0x552b28,
      )
  }
}

function partitions({ box, detail, light, plaque }, map) {
  for (const [x, z, w, d] of roomWalls) {
    const front = w < d
    const side = Math.sign(x)
    box(x, 0.49, z, w, 0.98, d, side < 0 ? 0x31564f : 0x375261)
    for (const [y, h] of [
      [0.11, 0.164],
      [1, 0.09],
      [2.67, 0.128],
    ])
      box(x, y, z, w + 0.023, h, d + 0.023, steel)
    const n = front ? 3 : 6
    for (let j = 0; j <= n; j++) {
      const u = j / n - 0.5
      const post = j === 0 || j === n
      detail(
        x + (front ? 0 : w * u),
        post ? 1.34 : 1.817,
        z + (front ? d * u : 0),
        post ? 0.112 : 0.042,
        post ? 2.68 : 1.614,
        post ? 0.112 : 0.042,
        steel,
      )
      if (!post)
        detail(
          x + (front ? 0 : w * u),
          0.49,
          z + (front ? d * u : 0),
          front ? 0.14 : 0.024,
          0.872,
          front ? 0.024 : 0.14,
          trim,
        )
    }
    detail(x, 2.184, z, w, 0.046, d, steel)
  }
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'BRIEFING' : 'RADIO'
    const panel = sign(name, { bg: side < 0 ? '#19443b' : '#214056', font: 78 })
    box(side * 4.92, 2.546, roomZ, 0.176, 0.424, 2.235, black)
    plaque(side * 4.821, 2.547, roomZ, 1.994, 0.368, panel, -side * halfPi, 0, 0x727272)
    box(side * 7.11, 2.51, roomZ - 2.99, 2.703, 0.473, 0.163, black)
    plaque(side * 7.11, 2.51, roomZ - 3.082, 2.572, 0.417, panel, Math.PI, 0, 0x545454)
    box(side * 7.23, 2.764, roomZ, 0.262, 0.074, 5.972, black)
    light(side * 7.23, 2.71, roomZ, 0.173, 0.04, 2.355, 0xffe6b3)
    for (const direction of [-1, 1]) {
      detail(side * 4.9, 1.4, roomZ + direction * 1.08, 0.121, 2.72, 0.083, brass)
      detail(side * 4.9, 1.4, roomZ + direction * 1.08, 0.131, 0.36, 0.094, black)
    }
  }
  for (const [x, z, w, d] of furniture.slice(0, 2)) {
    box(x, 0.911, z, w, 0.121, d, 0x796142)
    box(x, 0.984, z, w - 0.058, 0.031, d - 0.052, 0xb39365)
    for (const side of [-1, 1]) {
      for (const direction of [-1, 1]) {
        const a = x + side * 0.523,
          b = z + direction * 1.197
        box(a, 0.43, b, 0.083, 0.86, 0.083, steel)
        detail(a, 0.055, b, 0.135, 0.11, 0.135, black)
      }
      detail(x + side * 0.523, 0.277, z, 0.048, 0.062, 2.43, steel)
    }
  }
  // Carte à plat, nord à gauche depuis le bord intérieur du bureau.
  plaque(-7.627, 1.004, roomZ, 1.777, 1.104, map, halfPi, -halfPi)
  for (let i = 0; i < 3; i++) {
    detail(
      -7.395,
      1.01 + i * 0.011,
      roomZ - 1.134,
      0.431,
      0.01,
      0.284,
      i === 1 ? cream : 0x566954,
      0,
      i * 0.104,
    )
    detail(
      -7.463 + i * 0.062,
      1.014,
      roomZ + 1.116,
      0.016,
      0.018,
      0.197,
      i === 1 ? 0x9f4d2e : brass,
      0,
      0.137,
    )
  }
}
export function baseRooms(kit, map) {
  partitions(kit, map)
  radio(kit)
  return workbench(kit)
}
