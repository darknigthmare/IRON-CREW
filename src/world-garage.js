import * as THREE from 'three'
import { workshop, slab } from './world-workshop.js'
import { paint, sign, rng, grain } from './world-art.js'

function floor() {
  return paint(1024, 1536, (c, w, h) => {
    const rand = rng(93)
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 12; j++) {
        c.fillStyle = ['#7b7971', '#75756e', '#777771', '#7a7975'][Math.floor(rand() * 4)]
        c.fillRect(i * 128, j * 128, 128, 128)
        c.strokeStyle = '#343129'
        c.strokeRect(i * 128, j * 128, 128, 128)
      }
    const margin = 372
    c.fillStyle = '#ceab56'
    for (const dir of [-1, 1]) {
      c.fillRect(w / 2 + dir * margin, 0, 9, h)
      c.fillRect(w / 2 + dir * 113, 0, 5, h)
      for (let j = 0; j < h; j += 80) c.fillRect(w / 2 + dir * 113, j, dir * 22, 5)
      for (let k = 0; k < 4; k++) {
        c.beginPath()
        c.moveTo(w / 2, 125 + k * 40)
        c.lineTo(w / 2 + dir * 52, 153 + k * 40)
        c.lineTo(w / 2 + dir * 52, 168 + k * 40)
        c.lineTo(w / 2, 140 + k * 40)
        c.fill()
      }
    }
    c.fillStyle = '#d5ccab'
    c.textAlign = 'center'
    c.font = '900 83px monospace'
    c.fillText('04', 512, 406)
    for (const x of [442, 582]) {
      for (let y = 0; y < 1250; y += 9) {
        c.fillStyle = '#29262155'
        c.fillRect(x - 18, y, 34, 4)
        c.fillStyle = '#2c281d33'
        c.fillRect(x - 11, y + 3, 22, 6)
      }
    }
    // Hairline cracks, splashes, motor oil and contact shading.
    c.strokeStyle = '#211f1a55'
    for (let i = 0; i < 130; i++) {
      let x = rand() * w,
        y = rand() * h
      c.beginPath()
      c.moveTo(x, y)
      const dx = rand() * 20 - 10
      const dy = rand() * 20 - 10
      for (let k = 0; k < 11; k++) {
        x += dx + rand() * 12 - 6
        y += dy + rand() * 12 - 6
        c.lineTo(x, y)
      }
      c.stroke()
    }
    for (let i = 0; i < 900; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = rand() ** 8 * 60 + 2
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, '#1b160d52')
      g.addColorStop(1, '#1b160d00')
      c.fillStyle = g
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    const v = c.createLinearGradient(0, 0, w, 0)
    v.addColorStop(0, '#070907db')
    v.addColorStop(0.21, '#07090700')
    v.addColorStop(0.79, '#07090700')
    v.addColorStop(1, '#070907db')
    c.fillStyle = v
    c.fillRect(0, 0, w, h)
    grain(c, w, h, 52)
  })
}

function bayNumber() {
  return paint(512, 512, (c, w, h) => {
    c.fillStyle = '#344644'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#ffe2a1'
    c.font = '900 395px sans-serif'
    c.textAlign = 'center'
    c.fillText('04', 256, 390, 450)
    c.fillStyle = '#cea746'
    for (let i = -50; i < w; i += 58) {
      c.beginPath()
      c.moveTo(i, 500)
      c.lineTo(i + 30, 500)
      c.lineTo(i + 60, 449)
      c.lineTo(i + 30, 449)
      c.fill()
    }
    grain(c, w, h, 47)
  })
}
function hazardTape() {
  return paint(256, 64, (c, w, h) => {
    c.fillStyle = '#d6a53c'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#292826'
    for (let i = -64; i < w; i += 64) {
      c.beginPath()
      c.moveTo(i, 64)
      c.lineTo(i + 31, 64)
      c.lineTo(i + 75, 0)
      c.lineTo(i + 44, 0)
      c.fill()
    }
    grain(c, w, h, 48)
  })
}

export function hangar(scene, kit, terrain, fixtures = []) {
  const { box, wall, drum, light, plaque, textures } = kit
  const rand = rng(5999)
  const steel = 0x455353,
    concrete = 0x9b9d91,
    paint = 0x516664
  const tape = hazardTape(),
    number = bayNumber()
  const z0 = 819.5
  slab(plaque(0, 0.019, z0, 20, 29, floor(), 0, -Math.PI / 2, 0), textures)
  const updateWorkshop = workshop(scene, kit, tape, terrain)
  wall(0, 3.8, 834, 20.4, 7.6, 0.24, concrete)
  wall(0, 1.3, 833.86, 20, 2.6, 0.06, paint)
  box(0, 2.63, 833.83, 20, 0.14, 0.08, 0xe6b048)
  wall(0, 8.35, 834, 13, 1.5, 0.32, concrete)
  wall(0, 9.23, 834, 5, 0.62, 0.32, concrete)
  for (const s of [-1, 1]) {
    const x = s * 10
    const a = (-s * Math.PI) / 2
    wall(x, 2.43, z0, 0.25, 4.86, 29, concrete)
    wall(x - s * 0.14, 1.3, z0, 0.05, 2.6, 29, paint)
    box(x - s * 0.14, 2.63, z0, 0.07, 0.14, 29, 0xe6b048)
    box(x, 7.06, z0, 0.25, 1.04, 29, steel)
    box(x, 6.54, z0, 0.48, 0.12, 29, steel)
    box(x, 4.86, z0, 0.48, 0.12, 29, steel)
    box(x * 0.5, 8.57, z0, 10.92, 0.17, 30, 0x535e5b, 0, 0, -s * 0.2)
    if (terrain.id === 'cimes') wall(x * 0.5, 8.74, z0, 10.94, 0.19, 30.07, 0xf2f7ff, 0, 0, -s * 0.2)
    box(x - s * 0.27, 4.23, z0, 0.13, 0.09, 29, 0x913e28)
    box(x - s * 0.27, 4.4, z0, 0.13, 0.13, 29, steel)
    for (let i = 0; i <= 31; i++) {
      const z = 805 + (i * 29) / 31
      box(x, 5.7, z, 0.14, 1.68, 0.11, steel)
      box(x, 7.1, z, 0.35, 0.9, 0.13, 0x68706e)
      box(x, 3.73, z, 0.28, 2.11, 0.085, 0x91968f)
    }
    for (let j = 0; j < 7; j++) {
      const z = 805 + (j * 29) / 6
      box(x - s * 0.27, 3.75, z, 0.39, 7.5, 0.36, steel)
      box(x - s * 0.27, 1.4, z, 0.43, 2.8, 0.4, 0xe8a936)
      box(x - s * 0.27, 0.21, z, 0.69, 0.42, 0.67, 0x65655b)
      box(x * 0.5, 8.32, z, 10.32, 0.37, 0.31, steel, 0, 0, -s * 0.2)
      box(x * 0.83, 6.69, z, 3.52, 0.23, 0.25, steel, 0, 0, -s * 0.65)
      box(x * 0.48, 7.22, z, 9.68, 0.28, 0.25, steel)
      for (let k = 0; k < 4; k++) {
        const d = (k + 0.5) * 2
        const rise = 2.23 - d * 0.2
        box(
          s * d,
          7.22 + rise / 2,
          z,
          0.17,
          Math.hypot(2, rise),
          0.16,
          steel,
          0,
          0,
          (k % 2 ? 1 : -1) * s * Math.atan2(2, rise),
        )
      }
      if (j < 6) {
        box(s * 4.8, 7.13, z + 2.35, 0.44, 0.17, 2.51, 0x292f2f)
        light(s * 4.8, 7.03, z + 2.35, 0.35, 0.065, 2.37, 0xffefc6)
      }
    }
    plaque(s * 9.8, 2.66, 817.1, 3.7, 3.7, number, a)
    plaque(s * 9.8, 3.3, 812.25, 3.7, 0.91, sign(s === 1 ? 'OUTILLAGE' : 'ZONE TECHNIQUE'), a)
    for (const z of [805.26, 832.4]) plaque(s * 9.67, 1.71, z, 2.1, 0.52, tape, a)
    // Steel shelving and stencilled cases along the walls.
    for (const z of [827, 830.5]) {
      for (const y of [0.23, 1.25, 2.24, 3.22]) {
        box(s * 9.2, y, z, 1.09, 0.1, 3.45, 0x746e55)
        if (y > 3) continue
        for (let k = -1; k <= 1; k++) {
          const color = [0x646e50, 0x997d54, 0x634f38][Math.floor(rand() * 3)]
          const size = 0.47 + rand() * 0.28
          box(s * 9.2, y + 0.05 + size * 0.5, z + k, 0.77, size, 0.86, color)
          box(s * 9.2, y + size, z + k, 0.81, 0.09, 0.9, 0x4c4a34)
          box(s * 8.81, y + 0.32, z + k, 0.028, 0.12, 0.28, 0xbfb69e)
        }
      }
      for (const p of [-1, 1]) box(s * 8.72, 1.74, z + p * 1.7, 0.09, 3.48, 0.1, steel)
    }
    // Tiroirs à cartes ou baies d'alimentation, en retrait des bureaux.
    for (let i = 0; i < 4; i++) {
      const z = 820 + i * 0.92
      box(s * 9.31, 0.584, z, 0.872, 1.14, 0.91, 0x35423b)
      box(s * 9.29, 1.177, z, 0.96, 0.074, 0.92, 0x786040)
      for (let j = 0; j < 4; j++) {
        const y = 0.18 + 0.269 * j
        box(s * 8.859, y, z, 0.048, 0.238, 0.859, s > 0 ? 0x495855 : 0x596853)
        box(s * 8.82, y, z, 0.037, 0.047, 0.21, 0x262b29)
        box(s * 8.79, y, z, 0.034, 0.022, 0.207, 0xb6b8a7)
        box(s * 8.824, y, z - 0.285, 0.023, 0.081, 0.18, 0xcac3a8)
      }
    }
    box(s * 9.31, 0.55, 812.35, 0.88, 1.06, 3.39, 0x983925)
    box(s * 9.31, 1.14, 812.35, 0.99, 0.14, 3.44, 0x444642)
    for (let i = 0; i < 5; i++) {
      box(s * 8.86, 0.23 + i * 0.18, 812.35, 0.04, 0.04, 3.25, 0x2d2726)
      for (const z of [811.5, 813.2]) box(s * 8.81, 0.28 + i * 0.18, z, 0.09, 0.04, 0.45, 0x9c9b8e)
    }
    for (let j = 0; j < 3; j++) {
      drum(s * 9.18, 1.37, 811.35 + j * 0.25, 0.18, 0.36, 0.18, j === 1 ? 0x233d47 : 0xf0b745)
      drum(s * 9.18, 1.58, 811.35 + j * 0.25, 0.13, 0.07, 0.13, 0x343737)
    }
  }
  // Back sliding doors and overhead travelling crane.
  for (const s of [-1, 1]) {
    box(s * 2.83, 2.93, 833.65, 5.64, 5.86, 0.23, 0x59645f)
    for (let i = 0; i < 11; i++) box(s * (0.19 + 0.52 * i), 2.93, 833.51, 0.068, 5.86, 0.09, 0x404c4d)
    plaque(s * 7.61, 3.73, 833.73, 3.1, 3.1, number, Math.PI)
  }
  box(0, 5.73, 825, 19.5, 0.77, 0.52, 0xc38932)
  for (const y of [5.36, 6.11]) box(0, y, 825, 19.5, 0.1, 0.76, 0x4a4741)
  box(-4, 5.41, 825, 1.72, 0.96, 1.04, 0x343635)
  for (const x of [-4.3, -3.7]) box(x, 4.69, 825, 0.046, 1.43, 0.046, 0x393834)
  box(-4, 3.9, 825, 1.08, 0.38, 0.42, 0xc68a29)
  plaque(0, 5.71, 824.73, 3.12, 0.52, sign('C H A R G E   8 T', { border: false }), Math.PI)
  plaque(0, 6.76, 833.68, 6.94, 1.31, sign('ATELIER  •  04'), Math.PI)
  plaque(0, 7.4, 804.81, 6.3, 1.41, sign('HANGAR     04'), Math.PI)
  plaque(
    0,
    7.4,
    805.19,
    6.3,
    1.41,
    sign(terrain.name.toUpperCase() + '   ↑', {
      bg: terrain.id === 'delta' ? '#305863' : terrain.id === 'cimes' ? '#77382a' : '#314534',
    }),
  )
  // Deux groupes équivalents, sous les rampes réellement installées.
  for (const z of [807.35 + 29 / 6, 807.35 + (4 * 29) / 6]) {
    const lamp = new THREE.PointLight(0xffefd0, 104, 16, 2)
    lamp.position.set(z > 820 ? -4.8 : 4.8, 6.87, z)
    scene.add(lamp)
    fixtures.push(lamp)
  }

  // Flecks of dust suspended in the light from the upper windows.
  const particles = new THREE.BufferGeometry()
  const specks = new Float32Array(420 * 3)
  for (let i = 0; i < specks.length; i += 3) {
    specks[i] = rand() * 16 - 8
    specks[i + 1] = rand() * 4.88 + 0.72
    specks[i + 2] = rand() * 26 + 806.8
  }
  particles.setAttribute('position', new THREE.BufferAttribute(specks, 3))
  const dust = new THREE.Points(
    particles,
    new THREE.PointsMaterial({
      size: 0.019,
      color: 0xffe6ac,
      opacity: 0.22,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  scene.add(dust)
  let t = 0
  return (camera, dt, state) => {
    updateWorkshop(camera, state)
    dust.visible = Math.abs(camera.position.x) < 13 && camera.position.z > 800 && camera.position.z < 835
    t = Number.isFinite(state?.time) ? state.time : t + dt
    dust.position.x = Math.sin(t * 0.16) * 0.82
    dust.position.y = Math.sin(t * 0.19) * 0.36
  }
}
