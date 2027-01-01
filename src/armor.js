// Blindé de validation fictif VBC-04, axes locaux en mètres, avant vers -Z.
import { MeshLambertMaterial } from 'three'
import { commanderHatch, fittings, mantlet } from './cupola.js'
import { runningGear } from './undercarriage.js'
import { colors, quarter, group, paintSurface, loft, cut } from './forge.js'
export { colors, quarter, group, paintSurface, forge } from './forge.js'

const PI = Math.PI
const {
  armor,
  olive,
  light,
  dark,
  rubber,
  steel,
  steelLight,
  rim,
  cream,
  panel,
  black,
  yellow,
  red,
  edge,
  cloth,
  lens,
} = colors

// Jupes modulaires en trois épaisseurs, nervures et charnières des garde-boue.
function skirts(f, root, side) {
  const { box, round, bevel, nut, part, cable } = f
  const x = side * 1.752
  part(
    loft([
      // Même bord extérieur, retour intérieur raccourci hors du panier.
      [1.029, cut(side * 1.602, 0.122, 0.364, 6.341, 0.06)],
      [1.166, cut(side * 1.618, 0.106, 0.396, 6.531, 0.11)],
      [1.397, cut(side * 1.54, 0.148, 0.24, 6.231, 0.102)],
    ]),
    root,
    olive,
  )
  for (let i = 0; i < 7; i++) {
    const z = i * 0.878 - 2.58
    const base = i === 6 || !i ? 0.828 : 0.696
    const finish = i === 4 || i === 1 ? olive : armor
    part(
      loft([
        [base, cut(x, z, 0.101, 0.718, 0.021)],
        [base + 0.085, cut(x, z, 0.148, 0.857, 0.031)],
        [1.186, cut(x, z, 0.135, 0.851, 0.04)],
        [1.33, cut(x - side * 0.058, z, 0.15, 0.81, 0.02)],
      ]),
      root,
      finish,
    )
    bevel(root, dark, x + 0.076 * side, 1.04, z, 0.02, 0.148, 0.654)
    bevel(root, light, x + 0.083 * side, 1.04, z, 0.023, 0.074, 0.57)
    for (const dz of [-0.311, 0.311]) {
      bevel(root, olive, x + 0.04 * side, 1.213, z + dz, 0.087, 0.122, 0.104, 0, 0, side * 0.27)
      round(root, rim, x + 0.036 * side, 1.268, z + dz, 0.037, 0.145, 0.037, quarter)
      nut(root, steel, x + 0.092 * side, 1.198, z + dz, 0.025, 0.02, 0.025, 0, 0, quarter)
    }
    if (!f.low) {
      for (let n = -2; n <= 2; n++)
        nut(root, rim, x + 0.079 * side, base + 0.084, z + 0.144 * n, 0.017, 0.017, 0.017, 0, 0, quarter)
    }
  }
  // Câble de dépannage à demeure, deux cosses et attaches de pont.
  for (const h of [0, 0.057])
    cable(
      root,
      steel,
      [
        [side * 1.54, 1.465 + h, -2.501],
        [side * 1.598, 1.435 + h, -1.827],
        [side * 1.621, 1.427 + h, -0.12],
        [side * 1.628, 1.449 + h, 1.584],
        [side * 1.562, 1.504 + h, 2.105],
      ],
      0.032,
    )
  for (const z of [-1.89, -0.344, 0.823, 1.856])
    bevel(root, dark, side * 1.606, 1.434, z, 0.142, 0.212, 0.088)
  // Bavette caoutchouc et capot de phare avec cage rapportée.
  bevel(root, rubber, side * 1.47, 1.015, -3.147, 0.603, 0.488, 0.074, -0.277)
  bevel(root, dark, side * 1.47, 1.193, -3.222, 0.616, 0.176, 0.093, -0.14)
  box(root, light, side * 1.48, 1.193, -3.274, 0.43, 0.047, 0.013)
  const lx = side * 1.407
  bevel(root, dark, lx, 1.402, -2.92, 0.465, 0.296, 0.454)
  round(root, black, lx, 1.47, -3.109, 0.157, 0.163, 0.157, quarter)
  round(root, steelLight, lx, 1.47, -3.2, 0.137, 0.055, 0.137, quarter)
  round(root, cream, lx, 1.47, -3.239, 0.114, 0.044, 0.114, quarter)
  for (const k of [-1, 1]) {
    const x = lx + k * 0.182
    cable(
      root,
      steel,
      [
        [x, 1.29, -3.18],
        [x, 1.326, -3.285],
        [x, 1.58, -3.301],
        [x, 1.651, -3.23],
        [x, 1.658, -3.01],
        [x, 1.51, -2.97],
      ],
      0.015,
    )
  }
  for (let i = -1; i < 2; i++)
    round(root, rim, lx, 1.474 + i * 0.094, -3.297, 0.011, 0.36, 0.011, 0, 0, quarter)
  round(root, yellow, lx + side * 0.262, 1.381, -3.128, 0.06, 0.147, 0.06, quarter)
}

function deck(f, root, side) {
  const { bevel, box, cable, round, nut } = f
  const x = side * 1.45
  for (let i = 0; i < 2; i++) {
    const z = 2.35 + i * 0.59
    bevel(root, dark, x, 1.55, z, 0.547, 0.313, 0.554)
    bevel(root, olive, x, 1.606, z, 0.532, 0.282, 0.563)
    bevel(root, armor, x, 1.743, z, 0.561, 0.061, 0.585)
    for (const dz of [-0.168, 0.168]) {
      box(root, rim, x + side * 0.27, 1.663, z + dz, 0.023, 0.161, 0.043)
      nut(root, steel, x + side * 0.3, 1.631, z + dz, 0.023, 0.033, 0.023, 0, 0, quarter)
    }
    cable(
      root,
      steel,
      [
        [x, 1.76, z - 0.105],
        [x, 1.817, z - 0.084],
        [x, 1.817, z + 0.084],
        [x, 1.76, z + 0.105],
      ],
      0.014,
    )
  }
  const cap = side * 0.577
  bevel(root, dark, cap, 1.535, 2.773, 1.065, 0.077, 1.19)
  round(root, black, cap, 1.578, 2.788, 0.471, 0.05, 0.471)
  for (let i = 0; i < 17; i++) {
    const dx = (i - 8) * 0.052
    box(root, rim, cap + dx, 1.616, 2.788, 0.036, 0.038, 2 * Math.sqrt(0.467 ** 2 - dx ** 2), 0, 0, 0.36)
  }
  for (const dz of [-0.17, 0.17]) box(root, olive, cap, 1.644, 2.788 + dz, 0.966, 0.021, 0.034)
  round(root, black, side * 0.805, 1.064, 3.502, 0.136, 0.137, 0.136, quarter)
  round(root, steel, side * 0.805, 1.064, 3.466, 0.155, 0.177, 0.155, quarter)
  bevel(root, black, side * 1.46, 1.292, 3.435, 0.356, 0.181, 0.082)
  bevel(root, red, side * 1.46, 1.292, 3.48, 0.234, 0.101, 0.04)
}

// La couronne basse laisse 1,40 m de rayon aux genoux. L'ouverture se
// resserre au-dessus des cuisses et suit le même axe que le panier.
const well = (radius) =>
  Array.from({ length: 48 }, (_, i) => [radius * Math.cos((i * PI) / 24), radius * Math.sin((i * PI) / 24)])

// Les plaques et pochoirs sont peints sur le blindage. Ils reçoivent
// les ombres et la lumière ambiante, y compris sur le second véhicule.
function painted(mark) {
  const { map, transparent } = mark.material
  mark.material.dispose()
  mark.material = new MeshLambertMaterial({ map, transparent })
  mark.receiveShadow = true
  return mark
}

export function makeHull(root, f) {
  root.userData.armor = true
  const { box, nut, sign, bevel, part, round, cable } = f
  const roll = runningGear(root, f)
  // Le glacis et le puits conducteur se resserrent au sommet pour dégager les chenilles.
  part(
    loft(
      [
        [0.42, cut(0, -0.047, 2.142, 6.574, 0.225)],
        [0.79, cut(0, 0, 2.386, 6.913, 0.214)],
        [0.921, cut(0, -0.002, 2.45, 6.956, 0.081)],
        [1.008, cut(0, 0.046, 2.552, 6.781, 0.184)],
      ],
      cut(0, -2.672, 1.31, 1.26, 0.071),
    ),
    root,
    dark,
  )
  // Plancher fermé du conducteur et repose-pieds antidérapants sous les
  // semelles. La traverse supérieure ne coupe plus les genoux du pilote.
  box(root, panel, 0, 0.426, -2.672, 1.336, 0.012, 1.282)
  // Couronne de fond au-dessus des passages des chenilles. Elle ferme les
  // deux croissants où le panier est plus large que le bas de caisse.
  f.turn(
    root,
    rim,
    0,
    0,
    0,
    [
      [1.209, 0.995],
      [1.414, 0.995],
      [1.414, 1.022],
      [1.209, 1.022],
      [1.209, 0.995],
    ],
    0,
    0,
    64,
  )
  for (const k of [-1, 1]) {
    bevel(root, rubber, k * 0.139, 0.435, -3.123, 0.171, 0.006, 0.325)
    for (let i = 0; i < 9; i++) box(root, rim, k * 0.139, 0.439, -3.252 + i * 0.032, 0.142, 0.002, 0.013)
    bevel(root, rim, k * 0.139, 0.456, -2.96, 0.177, 0.045, 0.013)
  }
  part(
    loft(
      [
        [0.91, cut(0, 0.84, 2.854, 5.2, 0.133)],
        [1.285, cut(0, 0.74, 3.317, 5.406, 0.305)],
        [1.53, cut(0, 0.779, 2.924, 5.286, 0.236)],
      ],
      well(1.4),
    ),
    root,
    armor,
  )
  bevel(root, olive, 0, 0.855, -3.328, 2.336, 0.44, 0.146, -0.449)
  bevel(root, armor, 0, 1.069, -3.326, 2.673, 0.129, 0.506, -0.529)
  bevel(root, olive, 0, 1.414, 3.344, 3.316, 0.19, 0.23)
  for (const side of [-1, 1]) {
    skirts(f, root, side)
    deck(f, root, side)
    // Épaules inclinées du poste avant.
    part(
      loft([
        [1.076, cut(side * 1.117, -2.431, 0.851, 1.837, 0.093)],
        [1.419, cut(side * 1.103, -2.379, 0.733, 1.75, 0.166)],
        [1.754, cut(side * 0.893, -2.414, 0.345, 1.392, 0.115)],
        [1.807, cut(side * 0.831, -2.413, 0.198, 1.288, 0.055)],
      ]),
      root,
      olive,
    )
    for (let i = -2; i <= 2; i++)
      nut(root, rim, side * 1.24, 1.621, -2.335 + i * 0.248, 0.029, 0.05, 0.029, 0, 0, -side * 0.863)
    // Anneaux forgés et supports de remorquage.
    for (const k of [-1, 1]) {
      bevel(root, olive, side * 0.697 + k * 0.108, 0.753, -3.437, 0.081, 0.229, 0.196, -0.38)
      nut(root, steel, side * 0.697 + k * 0.108, 0.739, -3.534, 0.035, 0.031, 0.035, quarter - 0.38)
    }
    round(root, steel, side * 0.697, 0.726, -3.512, 0.047, 0.308, 0.047, 0, 0, quarter)
    cable(
      root,
      rim,
      [
        [side * 0.614, 0.726, -3.53],
        [side * 0.623, 0.625, -3.585],
        [side * 0.69, 0.58, -3.602],
        [side * 0.768, 0.623, -3.576],
        [side * 0.782, 0.726, -3.53],
      ],
      0.029,
    )
    for (const x of [0.472, 1.033]) nut(root, dark, x * side, 1.098, -3.418, 0.032, 0.046, 0.032, 0.977)
    box(root, rubber, side * 0.729, 1.497, -3.048, 0.11, 0.562, 0.173)
    box(root, panel, side * 0.709, 1.497, -2.987, 0.08, 0.58, 0.077)
    box(root, dark, side * 0.478, 1.476, -3.073, 0.045, 0.515, 0.074, 0, 0, -0.16 * side)
  }
  part(
    loft(
      [
        [1.712, cut(0, -2.536, 1.969, 1.436, 0.115)],
        [1.772, cut(0, -2.527, 1.891, 1.369, 0.083)],
        [1.831, cut(0, -2.531, 1.754, 1.197, 0.098)],
      ],
      cut(-0.45, -2.445, 0.737, 0.714, 0.1),
    ),
    root,
    armor,
  )
  const door = group(root, -0.45, 1.839, -2.84)
  door.name = 'Accès driver'
  door.userData.armor = true
  bevel(door, dark, 0, 0, 0.4, 0.825, 0.048, 0.8)
  bevel(door, armor, 0, 0.042, 0.4, 0.787, 0.076, 0.765)
  for (const k of [-1, 1]) {
    round(root, rim, -0.45 + k * 0.24, 1.854, -2.84, 0.041, 0.134, 0.041, 0, 0, quarter)
    cable(
      door,
      rim,
      [
        [k * 0.271, 0.069, 0.33],
        [k * 0.271, 0.138, 0.37],
        [k * 0.271, 0.138, 0.61],
        [k * 0.271, 0.069, 0.64],
      ],
      0.017,
    )
  }
  box(root, panel, 0, 1.702, -3.054, 1.46, 0.061, 0.167)
  box(root, rubber, 0, 1.204, -3.087, 1.56, 0.075, 0.132)
  box(root, dark, 0, 1.505, -1.96, 1.93, 0.67, 0.156)
  const serial = paintSurface(512, 96, (c) => {
    c.fillStyle = '#181a16'
    c.fillRect(0, 0, 512, 96)
    c.fillStyle = '#e6e5d4'
    c.fillRect(10, 10, 80, 76)
    c.fillStyle = '#304d6b'
    c.fillRect(10, 10, 26, 76)
    c.fillStyle = '#c85439'
    c.fillRect(64, 10, 26, 76)
    c.fillStyle = '#ecead5'
    c.font = 'bold 73px monospace'
    c.fillText('IC-004-BL', 107, 74)
  })
  painted(sign(root, serial, 0, 0.823, -3.498, 0.845, 0.154, -0.32, PI)).name = 'Plaque de caisse'
  painted(sign(root, serial, 0, 1.08, 3.481, 0.845, 0.154)).name = 'Plaque de caisse'
  return roll
}

export function makeTurret(turret, f) {
  turret.userData.armor = true
  const { box, bevel, round, nut, sign, part, cable, turn } = f
  const numbers = []
  const sideNumber = [false, true].map((auto) =>
    paintSurface(512, 214, (c) => {
      c.fillStyle = '#e0dbc1'
      c.font = '900 224px monospace'
      c.fillText(auto ? '04A' : '04', 16, 189)
      if (auto) {
        c.fillStyle = '#e49a33'
        c.fillRect(433, 18, 19, 171)
        c.fillRect(476, 18, 19, 171)
      } else {
        c.translate(349, 105)
        c.rotate(PI / 4)
        c.lineWidth = 13
        c.strokeStyle = '#e0dbc1'
        c.strokeRect(-56, -56, 112, 112)
        c.fillRect(-18, -18, 36, 36)
        c.resetTransform()
      }
      c.globalCompositeOperation = 'destination-out'
      for (let j = 0; j < 420; j++) c.fillRect((j * 171) % 512, (j * 53) % 214, j % 4, 1 + (j % 5))
    }),
  )
  turn(
    turret,
    black,
    0,
    0,
    0,
    [
      [1.395, 1.526],
      [1.444, 1.526],
      [1.444, 1.609],
      [1.403, 1.658],
      [1.357, 1.691],
      [1.298, 1.691],
      [1.298, 1.679],
      [1.351, 1.641],
      [1.395, 1.608],
      [1.395, 1.526],
    ],
    0,
    0,
    64,
  )
  part(
    loft(
      [
        [1.683, cut(0, 0.076, 2.674, 2.99, 0.42)],
        [1.713, cut(0, 0.047, 2.796, 3.218, 0.29)],
        [1.788, cut(0, 0.004, 2.687, 3.428, 0.301)],
      ],
      well(1.3),
    ),
    turret,
    olive,
  )
  bevel(turret, olive, 0, 2.164, 1.531, 2.454, 0.846, 0.319)
  bevel(turret, dark, 0, 2.212, -1.533, 0.794, 0.529, 0.335)
  part(
    loft(
      [
        [2.478, cut(0, -0.648, 2.723, 1.911, 0.213)],
        [2.551, cut(0, -0.635, 2.759, 1.897, 0.285)],
        [2.607, cut(0, -0.621, 2.57, 1.868, 0.262)],
      ],
      [-0.748, 0.748].map((x) => cut(x, -0.78, 0.74, 0.907, 0.095)),
    ),
    turret,
    olive,
  )
  box(turret, armor, 0, 2.544, 1.513, 2.655, 0.133, 0.501)
  box(turret, armor, -0.782, 2.544, 0.753, 1.076, 0.133, 1.069)
  box(turret, armor, 1.013, 2.544, 0.753, 0.638, 0.133, 1.069)
  for (const side of [-1, 1]) {
    const x = 0.748 * side
    mantlet(f, turret, side)
    fittings(f, turret, side)
    // Décalque éraflé sur la face inclinée du blindage.
    const stencil = sign(
      turret,
      sideNumber[0],
      side * 1.62,
      2.172,
      0.224,
      0.866,
      0.356,
      0,
      side * quarter,
      true,
    )
    painted(stencil).rotateX(-0.224)
    stencil.material.opacity = 0.78
    numbers.push(stencil.material)
    // Fabrication du toit visible depuis l'écoutille ouverte.
    const pivot = group(turret, x, 2.61, -1.384)
    pivot.name = 'Accès ' + (side > 0 ? 'gunner' : 'loader')
    const lid = group(pivot, -x, -2.61, 1.384)
    lid.userData.armor = true
    for (const k of [-1, 1])
      round(turret, steel, x + 0.235 * k, 2.627, -1.385, 0.045, 0.138, 0.045, 0, 0, quarter)
    bevel(lid, dark, x, 2.607, -0.819, 0.874, 0.085, 1.123)
    bevel(lid, armor, x, 2.634, -0.819, 0.782, 0.061, 1.027)
    bevel(lid, rim, x, 2.716, -1.116, 0.491, 0.159, 0.277, -0.112)
    bevel(lid, black, x, 2.716, -0.979, 0.423, 0.09, 0.052)
    bevel(lid, lens, x, 2.718, -0.946, 0.377, 0.059, 0.019)
    for (const k of [-1, 1]) {
      const px = x + k * 0.312
      cable(
        lid,
        rim,
        [
          [px, 2.649, -0.791],
          [px, 2.722, -0.741],
          [px, 2.722, -0.483],
          [px, 2.636, -0.437],
        ],
        0.019,
      )
      for (let i = 0; i < 4; i++) nut(lid, steel, px, 2.669, -0.397 - 0.28 * i, 0.019, 0.025, 0.019)
    }
    bevel(turret, olive, side * 0.24, 2.63, -0.726, 0.072, 0.077, 1.316)
  }
  const hatch = commanderHatch(f, turret)
  // Le tourillon est au niveau de la plaque frontale, loin du poste de conduite.
  const pitch = group(turret, 0, 2.23, -1.565)
  const gun = group(pitch)
  gun.userData.armor = true
  turn(
    gun,
    olive,
    0,
    0,
    0,
    [
      [0, -0.641],
      [0.234, -0.636],
      [0.294, -0.491],
      [0.303, -0.319],
      [0.373, -0.281],
      [0.393, -0.171],
      [0.375, 0.021],
      [0.338, 0.181],
      [0, 0.184],
    ],
    quarter,
    0,
    44,
  )
  turn(
    gun,
    armor,
    0,
    0,
    0,
    [
      [0, -3.933],
      [0.102, -3.933],
      [0.121, -3.261],
      [0.128, -1.45],
      [0.179, -1.362],
      [0.177, -0.735],
      [0.208, -0.662],
      [0.229, -0.58],
      [0, -0.491],
    ],
    quarter,
  )
  for (let i = 0; i < 5; i++)
    round(
      gun,
      i % 2 ? dark : rim,
      0,
      0,
      -0.68 - i * 0.131,
      0.211 - i * 0.005,
      0.044,
      0.211 - i * 0.005,
      quarter,
    )
  for (const z of [-1.46, -2.579, -2.956, -3.311]) round(gun, rim, 0, 0, z, 0.145, 0.055, 0.145, quarter)
  round(gun, olive, 0, 0, -2.764, 0.161, 0.306, 0.161, quarter)
  round(gun, light, 0, 0, -3.236, 0.125, 0.094, 0.125, quarter)
  turn(
    gun,
    steel,
    0,
    0,
    0,
    [
      [0.101, -3.871],
      [0.098, -4.015],
      [0.122, -4.03],
      [0.14, -4.015],
      [0.14, -3.821],
      [0.112, -3.73],
    ],
    quarter,
  )
  round(gun, black, 0, 0, -3.973, 0.108, 0.018, 0.108, quarter)
  bevel(gun, panel, 0, -0.026, 0.915, 0.585, 0.469, 1.337)
  bevel(gun, steel, 0, -0.026, 1.431, 0.617, 0.493, 0.274)
  round(gun, rubber, 0, -0.043, 1.579, 0.147, 0.046, 0.147, quarter)
  round(gun, black, 0, -0.043, 1.607, 0.098, 0.017, 0.098, quarter)
  for (const side of [-1, 1]) {
    round(gun, rim, side * 0.294, 0.064, 0.733, 0.072, 0.801, 0.072, quarter)
    round(gun, steelLight, side * 0.294, 0.064, 1.161, 0.036, 0.535, 0.036, quarter)
    box(gun, yellow, side * 0.313, -0.107, 1.233, 0.018, 0.075, 0.403)
    for (let i = 0; i < 6; i++)
      round(gun, steel, side * 0.294, 0.064, 1.098 - i * 0.039, 0.077, 0.018, 0.077, quarter)
  }
  function markings(auto) {
    for (const material of numbers) material.map = sideNumber[auto ? 1 : 0].map
  }
  return { hatch, gun, pitch, markings }
}
