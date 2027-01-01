import { colors, cut, loft, group, paintSurface, quarter } from './forge.js'

const { armor, olive, light, dark, rubber, steel, black, rim, yellow, panel, cloth } = colors
const PI = Math.PI

// Joues moulées à trois courbures et logement des optiques protégées.
// Les ouvertures correspondent aux sièges de part et d'autre du mécanisme.
export function mantlet(f, turret, side) {
  const { part, box, bevel, nut, round, cable } = f
  const mirror = (points) => points.map(([x, z]) => [x * side, z])
  const cheek = (w, front, tip, dx) =>
    mirror([
      [0.998, front],
      [tip + 0.044, front],
      [w, -0.862 + dx],
      [w, 0.815],
      [1.341, 1.259],
      [1.192, 1.54],
      [1.242, -0.654],
      [1.113, -1.387],
    ])
  part(
    loft([
      [1.684, cheek(1.285, -1.571, 1.018, 0.146)],
      [1.856, cheek(1.539, -1.934, 1.034, -0.007)],
      [2.068, cheek(1.608, -2.014, 1.051, -0.187)],
      [2.131, cheek(1.618, -1.99, 1.076, -0.17)],
      [2.471, cheek(1.445, -1.714, 1.022, 0.006)],
      [2.566, cheek(1.339, -1.585, 0.99, 0.079)],
    ]),
    turret,
    armor,
  )
  // Les bords de trappe ne sont pas des faces opaques de décor.
  const ledge = (front, outer) =>
    mirror([
      [0.296, front],
      [0.584, front + 0.035],
      [outer, front + 0.229],
      [1.159, -1.438],
      [0.4, -1.421],
    ])
  part(
    loft([
      [1.779, ledge(-1.811, 1.095)],
      [1.932, ledge(-2.218, 1.081)],
      [2.007, ledge(-2.216, 1.083)],
      [2.051, ledge(-1.757, 1.043)],
    ]),
    turret,
    olive,
  )
  part(
    loft([
      [2.39, ledge(-1.838, 1.068)],
      [2.428, ledge(-1.873, 1.051)],
      [2.553, ledge(-1.619, 1.049)],
    ]),
    turret,
    light,
  )
  const x = 0.696 * side
  for (const y of [2.047, 2.382]) {
    bevel(turret, rubber, x, y, -1.628, 0.691, 0.047, 0.179)
    box(turret, rim, x, y, -1.742, 0.56, 0.023, 0.044)
  }
  for (const k of [-1, 1]) {
    bevel(turret, black, x + k * 0.322, 2.212, -1.581, 0.068, 0.336, 0.17)
    for (const y of [1.951, 2.449])
      nut(
        turret,
        rim,
        x + k * 0.193,
        y,
        y < 2 ? -2.173 + k * side * 0.107 : -1.781 + k * side * 0.069,
        0.021,
        0.034,
        0.021,
        quarter,
      )
  }
  // Rangée de tubes et brides sur le flanc incliné.
  for (let i = 0; i < 5; i++) {
    // Les tubes sont en avant du dégagement de l’échelle latérale.
    const z = -1.245 - i * 0.14
    const x = side * (1.515 - i * 0.07)
    for (const [t, r, h, color] of [
      [-0.054, 0.091, 0.218, dark],
      [0.029, 0.081, 0.431, olive],
      [0.184, 0.089, 0.029, light],
      [0.261, 0.086, 0.022, steel],
      [0.279, 0.069, 0.019, black],
    ]) {
      round(
        turret,
        color,
        x + side * 0.596 * t,
        2.236 + 0.72 * t,
        z - 0.36 * t,
        r,
        h,
        r,
        -0.461,
        0,
        -0.643 * side,
      )
    }
  }
  // Plaque d'identification, angles rabattus et rainure du panneau.
  bevel(turret, dark, side * 1.542, 2.159, 0.218, 0.103, 0.623, 1.127, 0, 0, 0.224 * side)
  bevel(turret, olive, side * 1.577, 2.168, 0.221, 0.079, 0.573, 1.078, 0, 0, 0.224 * side)
  for (const dz of [-0.434, 0.432]) {
    for (const y of [1.961, 2.371])
      nut(
        turret,
        steel,
        side * (1.629 - (y - 2.159) * 0.214),
        y,
        dz + 0.219,
        0.023,
        0.024,
        0.023,
        0,
        0,
        quarter,
      )
  }
  cable(
    turret,
    steel,
    [
      [side * 1.335, 2.495, -0.309],
      [side * 1.553, 2.504, -0.27],
      [side * 1.565, 2.504, 0.023],
      [side * 1.559, 2.504, 0.659],
      [side * 1.333, 2.47, 0.713],
    ],
    0.018,
  )
}

export function fittings(f, turret, side) {
  const { bevel, box, round, cable, nut, turn } = f
  // Bâche enroulée dans ses deux sangles sur le panier arrière.
  turn(
    turret,
    cloth,
    side * 1.471,
    2.19,
    1.288,
    [
      [0.001, -0.5],
      [0.226, -0.499],
      [0.239, -0.47],
      [0.226, -0.391],
      [0.217, -0.365],
      [0.226, -0.335],
      [0.198, -0.274],
      [0.23, -0.112],
      [0.25, -0.082],
      [0.244, 0.15],
      [0.2, 0.252],
      [0.236, 0.348],
      [0.235, 0.496],
      [0.208, 0.516],
      [0.001, 0.517],
    ],
    quarter,
  )
  for (const radius of [0.04, 0.081, 0.123, 0.172, 0.207])
    round(
      turret,
      radius === 0.04 || radius === 0.123 || radius === 0.207 ? dark : cloth,
      side * 1.471,
      2.19,
      0.788 + 0.085 * (radius - 0.21),
      radius,
      0.022,
      radius,
      quarter,
    )
  for (const z of [1.013, 1.536]) {
    round(turret, rubber, side * 1.471, 2.19, z, 0.227, 0.065, 0.227, quarter)
    bevel(turret, rim, side * 1.683, 2.213, z, 0.061, 0.12, 0.09)
    box(turret, steel, side * 1.714, 2.212, z, 0.01, 0.066, 0.059)
    cable(
      turret,
      rim,
      [
        [side * 1.348, 2.02, z],
        [side * 1.472, 1.906, z],
        [side * 1.279, 1.854, z],
      ],
      0.024,
    )
  }
  // Coffres à décrochements, fermoirs et mât souple de radio.
  bevel(turret, dark, side * 0.703, 2.214, 1.821, 1.399, 0.691, 0.655)
  bevel(turret, armor, side * 0.703, 2.457, 1.871, 1.415, 0.229, 0.627)
  for (let i = 0; i < 3; i++) {
    const x = side * (0.207 + i * 0.503)
    bevel(turret, rim, x, 2.211, 2.161, 0.089, 0.587, 0.066)
    bevel(turret, panel, x, 2.296, 2.194, 0.118, 0.097, 0.04)
    nut(turret, steel, x, 2.279, 2.228, 0.021, 0.043, 0.021, quarter)
  }
  // Banquette textile sur son berceau, sangles et poches à rabat.
  const bag = side * 0.68
  const drab = side > 0 ? 0x726446 : 0x52543e
  const z = 2.273
  bevel(turret, rim, bag, 1.967, z, 0.926, 0.061, 0.31)
  f.ball(turret, cloth, bag, 2.169, z, 0.467, 0.211, 0.157)
  bevel(turret, drab, bag, 2.166, z, 0.805, 0.329, 0.279)
  for (const u of [-1, 1]) {
    const x = bag + u * 0.195
    bevel(turret, cloth, x, 2.121, z + 0.136, 0.346, 0.216, 0.072)
    bevel(turret, drab, x, 2.186, z + 0.179, 0.362, 0.109, 0.024, -0.081)
    cable(
      turret,
      rubber,
      [
        [x, 2.035, z - 0.111],
        [x, 2.335, z - 0.091],
        [x, 2.353, z + 0.036],
        [x, 2.296, z + 0.178],
        [x, 2.127, z + 0.196],
        [x, 1.966, z + 0.169],
        [x, 1.924, z - 0.025],
      ],
      0.016,
    )
    bevel(turret, rim, x, 2.134, z + 0.202, 0.065, 0.044, 0.023)
    box(turret, steel, x, 2.132, z + 0.215, 0.04, 0.019, 0.012)
  }
  cable(
    turret,
    rim,
    [
      [bag - 0.396, 1.954, 2.156],
      [bag - 0.469, 1.954, 2.412],
      [bag - 0.38, 1.954, 2.457],
      [bag + 0.401, 1.954, 2.457],
      [bag + 0.464, 1.954, 2.421],
      [bag + 0.441, 1.954, 2.16],
    ],
    0.021,
  )
  round(turret, black, side * 0.975, 2.642, 1.544, 0.134, 0.072, 0.134)
  round(turret, rim, side * 0.975, 2.72, 1.544, 0.078, 0.141, 0.078)
  for (let j = 0; j < 5; j++)
    round(turret, steel, side * 0.975, 2.823 + j * 0.035, 1.544, 0.041, 0.021, 0.041)
  const mast = side > 0 ? 4.528 : 4.01
  cable(
    turret,
    black,
    [
      [side * 0.975, 2.769, 1.544],
      [side * 0.966, 3.2, 1.551],
      [side * 0.928, mast - 0.436, 1.682],
      [side * 0.903, mast, 1.784],
    ],
    0.012,
  )
  round(turret, light, side * 0.903, mast, 1.784, 0.019, 0.064, 0.019, 0.19)
}

export function commanderHatch(f, turret) {
  const { turn, round, box, bevel, nut, cable, sign, rim: hoop } = f
  const socket = group(turret, 0.23, 0, 0.767)
  socket.userData.armor = true
  turn(
    socket,
    olive,
    0,
    0,
    0,
    [
      [0.432, 2.517],
      [0.637, 2.548],
      [0.646, 2.629],
      [0.602, 2.662],
      [0.581, 2.7],
      [0.534, 2.776],
      [0.534, 2.81],
      [0.412, 2.81],
      [0.412, 2.55],
    ],
    0,
    0,
    56,
  )
  turn(
    socket,
    dark,
    0,
    0,
    0,
    [
      [0.419, 3.165],
      [0.577, 3.165],
      [0.611, 3.192],
      [0.611, 3.255],
      [0.552, 3.309],
      [0.421, 3.31],
      [0.419, 3.165],
    ],
    0,
    0,
    56,
  )
  hoop(socket, rubber, 0, 3.175, 0, 0.42, 0.42, 0.326, quarter)
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4 + PI / 8
    const x = Math.sin(a),
      z = Math.cos(a)
    bevel(socket, dark, x * 0.49, 2.981, z * 0.49, 0.049, 0.437, 0.13, 0, a)
    box(socket, panel, x * 0.422, 2.982, z * 0.422, 0.025, 0.387, 0.025, 0, a)
    nut(socket, steel, x * 0.408, 3.125, z * 0.408, 0.009, 0.021, 0.009, quarter)
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * PI) / 10
    nut(socket, steel, Math.sin(a) * 0.595, 2.661, Math.cos(a) * 0.595, 0.023, 0.041, 0.023)
    nut(socket, rim, Math.sin(a) * 0.494, 3.163, Math.cos(a) * 0.494, 0.016, 0.027, 0.016)
  }
  // Bord gradué fixé sur la lunette annulaire.
  const strip = paintSurface(768, 48, (c) => {
    c.fillStyle = '#181a16'
    c.fillRect(0, 0, 768, 48)
    c.fillStyle = '#c9bea0'
    for (let i = 0; i < 51; i++) c.fillRect(9 + i * 15, 2, i % 5 ? 2 : 4, i % 5 ? 12 : 27)
    c.fillStyle = '#fd9d4c'
    c.fillRect(380, 0, 11, 45)
  })
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    sign(socket, strip, 0.375 * Math.sin(a), 3.159, 0.375 * Math.cos(a), 0.304, 0.021, 0, a + PI)
  }
  const hatch = group(turret, 0.23, 3.36, 1.275)
  hatch.name = 'Écoutille'
  hatch.userData.armor = true
  turn(
    hatch,
    armor,
    0,
    0,
    -0.507,
    [
      [0, -0.063],
      [0.46, -0.063],
      [0.547, -0.052],
      [0.567, -0.024],
      [0.565, 0.015],
      [0.513, 0.079],
      [0.326, 0.1],
      [0.026, 0.111],
      [0, 0.111],
    ],
    0,
    0,
    56,
  )
  round(hatch, panel, 0, -0.061, -0.507, 0.414, 0.045, 0.414)
  hoop(hatch, rubber, 0, -0.074, -0.507, 0.422, 0.422, 0.25, quarter)
  round(hatch, rim, 0, -0.083, -0.507, 0.249, 0.033, 0.249)
  round(hatch, black, 0, -0.124, -0.507, 0.091, 0.077, 0.091)
  bevel(hatch, yellow, 0, -0.172, -0.507, 0.39, 0.041, 0.047)
  for (const side of [-1, 1]) {
    round(hatch, steel, side * 0.191, 0, 0, 0.072, 0.251, 0.072, 0, 0, quarter)
    cable(
      hatch,
      rim,
      [
        [side * 0.313, 0.04, -0.657],
        [side * 0.313, 0.16, -0.641],
        [side * 0.313, 0.16, -0.374],
        [side * 0.313, 0.04, -0.358],
      ],
      0.021,
    )
  }
  return hatch
}
