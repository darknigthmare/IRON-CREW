import { sign } from './world-art.js'
import { contactPatch } from './world-shadow.js'

// Six-wheel field transport. Parts are placed into the same spatial batches as
// the hangar, so three trucks share geometry, material and distance culling.
export function transport(scene, kit, x, z, terrain, mobile) {
  const { height } = terrain
  const { box, detail, cover, drum, pane, light, plaque } = kit
  const y = height(x, z)
  const dark = 0x34362f,
    body = 0x667257,
    trim = 0x414836,
    canvas = 0x827d60,
    steel = 0x696657
  const glass = 0x4d6265,
    belt = 0x554d35,
    tire = 0x282925
  const horizontal = Math.PI / 2
  if (!mobile) contactPatch(scene, 4.2, 8.5, 0.87, terrain)(x, z)
  box(x, y + 0.91, z, 1.92, 0.37, 6.45, dark)
  // Load bed and hooped canvas with tie-downs.
  box(x, y + 1.24, z - 0.97, 2.68, 0.22, 4.61, trim)
  if (mobile?.flatbed) {
    // Palan d’atelier, plateau débarrassé de sa bâche et des banquettes.
    for (let i = -5; i <= 5; i++) detail(x + i * 0.21, y + 1.351, z - 0.97, 0.19, 0.006, 4.55, 0x554f41)
    box(x, y + 1.82, z + 1.22, 2.48, 0.96, 0.095, body)
    for (const dir of [-1, 1]) {
      box(x + dir * 1.24, y + 1.435, z - 0.97, 0.067, 0.16, 4.54, steel)
      detail(x + dir * 1.29, y + 1.46, z - 0.97, 0.023, 0.041, 4.54, 0xe9a61f)
    }
  } else if (mobile) {
    // L'espace sous la bâche reste creux. Les arceaux n'obturent pas le
    // hayon et les deux dossiers sont orientés vers l'arrière.
    const rib = (a) => [1.23 * Math.cos(a), 2.41 + 0.75 * Math.sin(a)]
    for (let i = 0; i < 12; i++) {
      const [u, v] = rib((i * Math.PI) / 12),
        [w, h] = rib(((i + 1) * Math.PI) / 12)
      const width = Math.hypot(w - u, h - v) + 0.016,
        roll = Math.atan2(h - v, w - u)
      box(x + (u + w) / 2, y + (v + h) / 2, z - 0.97, width, 0.06, 4.49, canvas, 0, 0, roll)
      for (let k = 0; k < 6; k++)
        detail(x + (u + w) / 2, y + (v + h) / 2, z - 3.16 + 0.876 * k, width, 0.095, 0.064, belt, 0, 0, roll)
    }
    for (const dir of [-1, 1]) {
      box(x + dir * 1.23, y + 1.6, z - 0.97, 0.09, 0.61, 4.51, body)
      box(x + dir * 1.23, y + 2.01, z - 0.97, 0.063, 0.81, 4.49, canvas)
      const seat = x + dir * 0.68
      box(seat, y + 1.545, z - 1.94, 0.5, 0.39, 0.45, trim)
      box(seat, y + 1.754, z - 1.94, 0.63, 0.1, 0.51, 0x504539)
      box(seat, y + 2.02, z - 1.646, 0.61, 0.62, 0.11, 0x504539, -0.12)
      detail(seat, y + 2.17, z - 1.751, 0.55, 0.054, 0.03, steel)
      drum(x + dir * 0.94, y + 2.09, z - 3.255, 0.047, 0.55, 0.047, 0xe7a025)
      for (const h of [1.84, 2.34]) box(x + dir * 1.09, y + h, z - 3.255, 0.33, 0.045, 0.045, steel)
    }
    for (let i = -5; i <= 5; i++) detail(x + i * 0.21, y + 1.351, z - 0.97, 0.19, 0.006, 4.55, 0x554f41)
    box(x, y + 2.01, z + 1.265, 2.49, 1.41, 0.054, canvas)
  } else {
    box(x, y + 1.61, z - 0.97, 2.55, 0.62, 4.51, body)
    box(x, y + 2.01, z - 0.97, 2.53, 0.81, 4.49, canvas)
    cover(x, y + 2.41, z - 0.97, 2.54, 1.29, 4.49, canvas, -horizontal)
  }
  if (!mobile?.flatbed)
    for (let k = 0; k < 6; k++) {
      const zz = z - 3.16 + 0.876 * k
      if (!mobile) cover(x, y + 2.41, zz, 2.574, 1.327, 0.064, belt, -horizontal)
      for (const dir of [-1, 1]) {
        detail(x + dir * 1.282, y + 1.97, zz, 0.059, 0.88, 0.067, belt)
        detail(x + dir * 1.303, y + 1.56, zz, 0.084, 0.55, 0.13, trim)
        detail(x + dir * 1.34, y + 1.44, zz, 0.04, 0.087, 0.17, steel)
      }
    }
  if (!mobile?.flatbed)
    for (const yy of [1.47, 1.67, 1.86]) {
      if (!mobile) detail(x, y + yy, z - 3.245, 2.56, 0.04, 0.07, trim)
      for (const s of [-1, 1]) detail(x + s * 1.285, y + yy, z - 0.97, 0.08, 0.04, 4.57, trim)
    }
  for (const s of [-1, 1]) {
    if (!mobile) detail(x + s * 0.58, y + 2.14, z - 3.246, 0.05, 1.15, 0.064, belt, 0, 0, s * 0.27)
    detail(x + s * 0.93, y + 0.89, z - 3.267, 0.45, 0.27, 0.15, dark)
    light(x + s * 0.93, y + 0.93, z - 3.35, 0.31, 0.098, 0.041, 0xe74013)
    if (!mobile?.flatbed)
      for (let i = 0; i < 5; i++) {
        detail(x + s * 1.291, y + 1.99, z - 2.72 + i * 0.876, 0.074, 0.38, 0.057, belt, s * 0.34)
      }
  }
  // Faceted cab, separate sloped windscreen, paired visors and side windows.
  box(x, y + 1.48, z + 2.27, 2.47, 0.76, 1.72, body)
  box(x, y + 2.24, z + 1.52, 2.47, 0.94, 0.18, body)
  box(x, y + 2.738, z + 2.19, 2.58, 0.16, 1.66, body)
  box(x, y + 2.71, z + 3.035, 2.54, 0.088, 0.34, trim, 0.17)
  pane(x, y + 2.26, z + 3.011, 2.37, 0.86, 0.086, glass, -0.196)
  for (const col of [-1, 0, 1]) {
    box(x + col * 1.182, y + 2.26, z + 3.035, 0.089, 0.905, 0.124, trim, -0.196)
  }
  box(x, y + 1.498, z + 3.152, 2.26, 0.558, 0.087, dark)
  box(x, y + 0.911, z + 3.236, 2.73, 0.218, 0.268, steel)
  box(x, y + 1.82, z + 3.148, 2.37, 0.084, 0.125, trim)
  box(x, y + 1.201, z + 3.151, 2.43, 0.125, 0.11, body)
  for (let i = 0; i < 8; i++) detail(x, y + 1.31 + i * 0.062, z + 3.211, 1.34, 0.026, 0.057, steel)
  drum(x - 1.11, y + 2.32, z + 1.321, 0.122, 2.26, 0.122, dark)
  drum(x - 1.11, y + 3.488, z + 1.321, 0.154, 0.124, 0.154, steel)
  for (const a of [-1, 1]) {
    pane(x + a * 1.201, y + 2.25, z + 2.26, 0.064, 0.87, 1.379, glass)
    detail(x + a * 1.235, y + 2.24, z + 2.54, 0.056, 0.88, 0.058, trim)
    detail(x + a * 1.249, y + 1.837, z + 2.24, 0.088, 0.086, 1.59, trim)
    detail(x + a * 1.252, y + 1.699, z + 1.812, 0.082, 0.062, 0.27, steel)
    detail(x + a * 1.395, y + 2.317, z + 2.77, 0.441, 0.047, 0.044, dark)
    detail(x + a * 1.588, y + 2.309, z + 2.782, 0.22, 0.415, 0.094, dark)
    pane(x + a * 1.588, y + 2.309, z + 2.707, 0.178, 0.378, 0.062, glass)
    detail(x + a * 0.471, y + 2.022, z + 3.124, 0.773, 0.049, 0.043, dark, 0, 0, a * 0.136)
    detail(x + a * 0.518, y + 2.028, z + 3.129, 0.032, 0.454, 0.041, dark, 0, 0, 0.81 * a)
    drum(x + a * 0.941, y + 1.503, z + 3.227, 0.393, 0.138, 0.393, trim, horizontal)
    drum(x + a * 0.941, y + 1.503, z + 3.256, 0.309, 0.115, 0.309, 0xffdca2, horizontal)
    light(x + a * 0.941, y + 1.503, z + 3.313, 0.192, 0.192, 0.024, 0xffedc1)
    light(x + a * 1.145, y + 1.732, z + 3.18, 0.106, 0.08, 0.043, 0xf7881a)
    light(x + a * 0.895, y + 2.842, z + 2.941, 0.167, 0.063, 0.12, 0xffb930)
    drum(x + a * 1.021, y + 0.813, z + 0.395, 0.51, 1.29, 0.51, steel, horizontal)
    for (const dz of [0, 0.83]) drum(x + a * 1.021, y + 0.813, z + dz, 0.539, 0.082, 0.539, dark, horizontal)
    for (const row of [-2.31, -0.97, 2.37]) {
      const { drum, detail } = mobile?.axle(row) ?? kit
      const wheelY = height(x + a * 1.14, z + row) + 0.553
      drum(x + a * 1.14, wheelY, z + row, 1.16, 0.45, 1.16, tire, 0, 0, horizontal)
      drum(x + a * 1.14, wheelY, z + row, 0.982, 0.487, 0.982, 0x35342f, 0, 0, horizontal)
      drum(x + a * 1.14, wheelY, z + row, 0.659, 0.51, 0.659, steel, 0, 0, horizontal)
      drum(x + a * 1.14, wheelY, z + row, 0.493, 0.528, 0.493, trim, 0, 0, horizontal)
      drum(x + a * 1.14, wheelY, z + row, 0.273, 0.602, 0.273, body, 0, 0, horizontal)
      for (let j = 0; j < 20; j++) {
        const angle = (j * Math.PI) / 10
        detail(
          x + a * 1.153,
          wheelY + 0.572 * Math.cos(angle),
          z + row + 0.572 * Math.sin(angle),
          0.389,
          0.038,
          0.089,
          0x232521,
          angle,
        )
        if (j % 2 === 0)
          detail(
            x + a * 1.422,
            wheelY + 0.203 * Math.cos(angle),
            z + row + 0.203 * Math.sin(angle),
            0.046,
            0.044,
            0.044,
            steel,
            angle,
          )
      }
    }
    for (const row of [-3.02, 1.671]) {
      detail(x + a * 1.144, y + 0.799, z + row, 0.499, 0.713, 0.082, dark)
    }
  }
  plaque(x, y + 1.084, z + 3.368, 0.78, 0.197, sign(mobile ? 'AURORE' : 'IRIS   •   06', { font: 102 }))
  plaque(
    x,
    y + (mobile ? 1.148 : 1.54),
    z - 3.293,
    0.94,
    0.239,
    sign(mobile ? 'AURORE' : 'IRIS   •   06', { font: 102 }),
    Math.PI,
  )
}
