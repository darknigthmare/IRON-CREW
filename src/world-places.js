import { foundation } from './world-placement.js'
import { rng, sign } from './world-art.js'

const timber = 0x7b5a3c,
  dark = 0x4a382a,
  stone = 0xa79f8c,
  iron = 0x3d4543,
  slate = 0x8b8078,
  straw = 0xc9a552

// Repère local : `u` s'éloigne de la route, `w` la longe. Une pièce garde
// l'orientation de la chaussée, même dans un lacet.
function frame(kit, p, y) {
  const cos = Math.cos(p.yaw),
    sin = Math.sin(p.yaw)
  return (shape, u, v, w, sx, sy, sz, color, rx = 0, rz = 0, turn = 0) => {
    const a = u * p.side
    kit[shape](
      p.x + a * cos + w * sin,
      y + v,
      p.z - a * sin + w * cos,
      sx,
      sy,
      sz,
      color,
      rx,
      p.yaw + turn,
      rz,
    )
  }
}

const draw = {
  lavoir(put, rand, side) {
    put('wall', 0, -0.1, 0, 6.2, 0.7, 6.6, stone)
    for (const u of [-1.5, 1.5]) put('wall', u, 0.55, 0, 0.35, 0.7, 4.4, 0x9b927e)
    for (const w of [-2.2, 2.2]) put('wall', 0, 0.55, w, 3.35, 0.7, 0.35, 0x9b927e)
    put('pane', 0, 0.62, 0, 2.7, 0.06, 4.1, 0x3d5a5c)
    for (const u of [-2.7, 2.7])
      for (const w of [-2.8, 0, 2.8]) put('box', u, 1.6, w, 0.22, 2.9, 0.22, timber)
    for (const u of [-1, 1]) {
      put('box', u * 2.7, 3.05, 0, 0.24, 0.24, 6.6, dark)
      put('roof', u * 1.65, 3.85, 0, 3.9, 0.16, 7.4, slate, 0, -u * side * 0.5)
    }
    put('box', 0, 4.72, 0, 0.3, 0.18, 7.5, dark)
  },
  foin(put, rand) {
    for (const [u, w, r] of [
      [0.5, -1.6, 3.6],
      [1, 2.3, 2.9],
    ]) {
      put('tapered', u, r * 0.36, w, r, r * 0.8, r, straw)
      put('spire', u, r * 1.04, w, r * 0.84, r * 0.66, r * 0.84, 0xb8913f)
      put('box', u, r * 1.2, w, 0.09, r * 0.8, 0.09, timber)
    }
    // Charrette dételée, brancards au sol.
    put('box', -2.4, 0.95, 0.8, 1.5, 0.12, 2.8, timber)
    for (const u of [-3.15, -1.65]) {
      put('box', u, 1.3, 0.8, 0.07, 0.55, 2.8, dark)
      put('drum', u, 0.62, 1.1, 1.24, 0.1, 1.24, dark, 0, Math.PI / 2)
      put('box', u, 0.55, -1.6, 0.09, 0.09, 2.3, timber, 0.33)
    }
    for (let i = 0; i < 14; i++)
      put(
        'box',
        -2.4 + rand() - 0.5,
        1.1 + rand() * 0.35,
        0.8 + rand() * 2 - 1,
        0.5,
        0.16,
        0.7,
        straw,
        rand(),
        rand(),
        rand() * 6,
      )
  },
  eolienne(put) {
    for (const u of [-1, 1])
      for (const w of [-1, 1])
        put('box', u * 0.85, 4.4, w * 0.85, 0.11, 9.4, 0.11, iron, -w * 0.085, u * 0.085)
    for (const h of [1.4, 3.6, 5.8]) {
      const r = 1.5 - h * 0.17
      for (const a of [-1, 1]) {
        put('detail', a * r, h, 0, 0.07, 0.07, 2 * r, iron)
        put('detail', 0, h, a * r, 2 * r, 0.07, 0.07, iron)
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      put('box', -Math.cos(a) * 0.95, 9.1 + Math.sin(a) * 0.95, -0.5, 1.15, 0.34, 0.04, 0xc8c3b4, 0.35, -a)
    }
    put('drum', 0, 9.1, -0.3, 0.34, 0.6, 0.34, iron, Math.PI / 2)
    put('box', 0, 9.1, 1.25, 0.05, 0.9, 1.5, 0xa4472c)
    put('wall', 2.6, 0.35, 0, 1.3, 0.9, 3, stone)
    put('pane', 2.6, 0.78, 0, 1, 0.06, 2.7, 0x3d5a5c)
  },
  croix(put, rand) {
    for (let i = 0; i < 3; i++) put('wall', 0, 0.1 + i * 0.28, 0, 2.9 - i * 0.7, 0.3, 2.9 - i * 0.7, stone)
    put('wall', 0, 2.5, 0, 0.36, 3.5, 0.36, 0xb7ae99)
    put('wall', 0, 3.35, 0, 0.34, 0.34, 1.7, 0xb7ae99)
    for (const w of [-2.9, 2.9]) put('box', -0.6, 0.42, w, 0.5, 0.1, 1.9, timber)
    for (const w of [-3.6, -2.2, 2.2, 3.6]) put('wall', -0.6, 0.15, w, 0.42, 0.5, 0.22, stone)
    for (let i = 0; i < 9; i++)
      put('rock', 2.9 + rand() * 0.5, 0.2, i - 4, 0.8, 0.7, 1, stone, rand(), rand(), rand() * 6)
  },
  four(put) {
    put('tapered', 0.6, 2.9, 0, 6.6, 6.6, 6.6, 0xb0a48c)
    put('drum', 0.6, 6.15, 0, 4.7, 0.3, 4.7, 0x7d705d)
    put('box', -2.2, 1.1, 0, 0.9, 2.2, 1.9, 0x201a16)
    put('wall', -2.35, 2.4, 0, 1, 0.45, 2.7, 0x8c8068)
    for (const w of [-1.2, 1.2]) put('wall', -2.35, 1.1, w, 1, 2.3, 0.42, 0x8c8068)
    for (let i = 0; i < 5; i++)
      put('rock', -2.9 + (i % 2) * 0.6, 0.25, 2.4 + i * 0.42, 0.8, 0.6, 0.8, 0xd9d4c6, i, i, i)
  },
  abri(put, rand, side) {
    put('wall', 0, 0, 0, 2.9, 0.3, 5.2, 0x8d8a80)
    put('wall', 1.3, 1.35, 0, 0.2, 2.5, 5, 0xc9bd9f)
    for (const w of [-2.4, 2.4]) put('wall', 0.3, 1.35, w, 2, 2.5, 0.2, 0xc9bd9f)
    put('box', -0.1, 2.72, 0, 3.3, 0.16, 5.7, 0x4d5c4a, 0, side * 0.09)
    put('box', 0.75, 0.62, 0, 0.5, 0.08, 3.8, timber)
    for (const w of [-1.6, 1.6]) put('box', 0.75, 0.38, w, 0.4, 0.44, 0.1, dark)
    put('light', 0, 2.5, 0, 0.22, 0.12, 0.5, 0xffd79a)
    put('box', -1.5, 1.35, 3.5, 0.09, 2.7, 0.09, iron)
    put('box', -1.5, 2.4, 3.5, 0.06, 0.62, 0.62, 0xe0b53a)
  },
  coupe(put, rand) {
    for (const [u, n] of [
      [0.2, 4],
      [3, 3],
    ])
      for (let row = 0; row < n; row++)
        for (let i = 0; i < n - row; i++)
          put(
            'drum',
            u + (i - (n - row - 1) / 2) * 0.64,
            0.34 + row * 0.55,
            0,
            0.6,
            5.6 + rand() * 0.7,
            0.6,
            0x8a6a48,
            Math.PI / 2,
          )
    for (let i = 0; i < 5; i++) put('drum', -2.7 - (i % 2), 0.22, i * 1.7 - 3.6, 0.7, 0.5, 0.7, 0xb08a5c)
    put('box', -2.9, 0.72, 3.7, 1.5, 0.1, 0.1, timber)
    for (const u of [-3.4, -2.4])
      for (const a of [-1, 1]) put('box', u, 0.45, 3.7, 0.08, 1.15, 0.08, timber, a * 0.6)
  },
  ruine(put, rand) {
    for (let i = 0; i < 7; i++)
      put('wall', 2.9, 0.9 + 0.2 * (i % 3), i * 0.95 - 2.9, 0.5, 2.4 + 1.5 * rand(), 0.97, stone)
    for (let i = 0; i < 6; i++) put('wall', 2.4 - i * 0.9, 0.5, -3.1, 0.92, 3.1 - i * 0.42, 0.5, 0x9a917e)
    put('wall', -2.6, 0.4, 2.9, 1.3, 1.5, 0.5, stone)
    put('box', 0.3, 1.2, 0.5, 0.24, 0.24, 6, dark, 0.34, 0, 0.7)
    for (let i = 0; i < 16; i++)
      put(
        'rock',
        rand() * 5 - 2.6,
        0.15,
        rand() * 5.4 - 2.7,
        0.5 + rand() * 0.6,
        0.5,
        0.6 + rand() * 0.5,
        0x8d8574,
        rand(),
        rand(),
        rand() * 6,
      )
  },
  barque(put) {
    for (const w of [-1.6, 1.6]) {
      put('box', 0, 0.35, w, 2.6, 0.18, 0.18, timber)
      for (const u of [-0.9, 0.9]) put('box', u, 0.1, w, 0.16, 0.7, 0.16, timber)
    }
    put('box', 0, 0.62, 0, 0.85, 0.12, 5.2, 0x3c5a66)
    for (const a of [-1, 1]) {
      put('box', a * 0.72, 0.95, 0.3, 0.09, 0.78, 4.6, 0x46707e, 0, -a * 0.42)
      put('box', a * 0.45, 1.02, -2.6, 0.09, 0.78, 1.7, 0x46707e, 0, -a * 0.3, a * 0.5)
    }
    put('box', 0, 0.98, 2.6, 1.55, 0.78, 0.09, 0x46707e)
    for (const w of [-0.9, 0.9]) put('box', 0, 1.1, w, 1.7, 0.07, 0.3, timber)
    for (let i = 0; i < 4; i++) put('box', 3.2, 1.2, i * 1.9 - 2.9, 0.12, 2.5, 0.12, dark)
    for (const h of [1.3, 2.3]) put('box', 3.2, h, 0, 0.06, 0.06, 5.9, dark)
    for (let i = 0; i < 9; i++) put('detail', 3.2, 1.55, i * 0.66 - 2.64, 0.03, 1.5, 0.03, 0x9fa48d)
  },
}

export function placesScenery(kit, terrain) {
  for (const p of terrain.places) {
    const { y } = foundation({ ...p, w: 3, d: 3 }, terrain.height)
    const put = frame(kit, p, y - 0.1)
    draw[p.kind](put, rng(300 + p.id), p.side)
    // Pancarte basse, lisible dans les deux sens de circulation.
    const out = p.offset - 8.4
    const cos = Math.cos(p.yaw),
      sin = Math.sin(p.yaw)
    const x = p.x - p.side * out * cos,
      z = p.z + p.side * out * sin
    const ground = terrain.height(x, z)
    const map = sign(p.label.toUpperCase(), { bg: '#e9e2cc', fg: '#2b3328', font: 62 })
    kit.box(x, ground + 0.75, z, 0.11, 1.7, 0.11, dark, 0, p.yaw)
    kit.box(x, ground + 1.62, z, 2.9, 0.72, 0.07, dark, 0, p.yaw)
    for (const dir of [0, Math.PI]) {
      const face = p.yaw + dir
      kit.plaque(
        x + 0.045 * Math.sin(face),
        ground + 1.62,
        z + 0.045 * Math.cos(face),
        2.8,
        0.64,
        map,
        face,
        0,
        0x565656,
      )
    }
  }
}
