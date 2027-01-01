// Adaptation de la tourelle Bélier 04 A. Les deux ensembles sont construits
// une fois, le choix du véhicule peut ensuite changer entre deux sorties.
import { MathUtils } from 'three'
import { colors, group, paintSurface, quarter } from './forge.js'

const { armor, dark, black, lens, rim, rubber, steel, steelLight, yellow, panel } = colors
const PI = Math.PI
const step = MathUtils.smoothstep

export function sensor(f, turret) {
  const { bevel, cable, round, nut, sign, turn } = f
  const support = group(turret, -0.754, 2.657, -0.626)
  support.name = 'Bloc optique 04 A'
  support.userData.armor = true
  const eye = group(support)
  eye.userData.armor = true
  turn(support, dark, 0, 0, 0, [
    [0, 0],
    [0.294, 0],
    [0.274, 0.077],
    [0.223, 0.096],
    [0.209, 0.136],
    [0, 0.139],
  ])
  round(support, rim, 0, 0.108, 0, 0.224, 0.029, 0.224)
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4
    nut(support, steel, Math.sin(a) * 0.249, 0.075, Math.cos(a) * 0.249, 0.017, 0.036, 0.017)
  }
  bevel(eye, armor, 0, 0.214, 0.011, 0.429, 0.227, 0.332)
  bevel(eye, dark, 0, 0.322, -0.029, 0.454, 0.077, 0.423)
  bevel(eye, black, 0, 0.205, -0.169, 0.351, 0.149, 0.061)
  for (const k of [-1, 1]) {
    const x = k * 0.083
    round(eye, rim, x, 0.206, -0.202, 0.064, 0.043, 0.064, quarter)
    round(eye, lens, x, 0.206, -0.226, 0.054, 0.018, 0.054, quarter)
    round(eye, black, x, 0.206, -0.236, 0.029, 0.001, 0.029, quarter)
    round(eye, steelLight, x + 0.021, 0.228, -0.236, 0.011, 0.002, 0.011, quarter)
    bevel(eye, yellow, k * 0.21, 0.161, 0, 0.014, 0.025, 0.253)
    cable(
      eye,
      rim,
      [
        [k * 0.185, 0.243, -0.171],
        [k * 0.186, 0.388, -0.205],
        [k * 0.186, 0.397, 0.077],
        [k * 0.185, 0.319, 0.136],
      ],
      0.012,
    )
  }
  const id = paintSurface(512, 128, (c) => {
    c.fillStyle = '#252721'
    c.fillRect(0, 0, 512, 128)
    c.fillStyle = '#eee3c5'
    c.font = 'bold 92px monospace'
    c.fillText('04 A', 37, 99)
    c.fillStyle = '#e49a33'
    c.fillRect(381, 0, 26, 128)
    c.fillRect(448, 0, 26, 128)
  })
  sign(eye, id, 0, 0.211, 0.18, 0.334, 0.084)
  return (s) => {
    support.visible = s.vehicle === 'belierA'
    if (support.visible) eye.rotation.y = Math.sin(s.time * 0.49) * 0.53
  }
}

// Le barillet prend la place du siège gauche. Le berceau coulisse vers
// l'arrière puis jusqu'à l'axe de la culasse, à l'élévation du tube.
export function automaticLoader(f, parent, carriage, caution) {
  const { bevel, cable, round, nut, sign, turn } = f
  const robot = group(parent)
  robot.name = 'Chargeur automatique'
  const drum = group(robot, -0.809, 2.012, -0.798)
  drum.name = 'Barillet'
  for (const z of [-0.238, 0.193]) {
    round(drum, panel, 0, 0, z, 0.243, 0.059, 0.243, quarter)
    round(drum, rim, 0, 0, z, 0.118, 0.074, 0.118, quarter)
    nut(drum, steel, 0, 0, z, 0.079, 0.095, 0.079, quarter)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3
      round(drum, rubber, Math.sin(a) * 0.166, Math.cos(a) * 0.166, z, 0.068, 0.071, 0.068, quarter)
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3
    const x = Math.sin(a) * 0.166,
      y = Math.cos(a) * 0.166
    round(drum, 0x988151, x, y, 0.032, 0.055, 0.418, 0.055, quarter)
    round(drum, 0xb9a069, x, y, 0.23, 0.058, 0.022, 0.058, quarter)
    round(drum, steel, x, y, 0.242, 0.013, 0.008, 0.013, quarter)
    turn(
      drum,
      i % 2 ? 0xa35a3c : rim,
      x,
      y,
      -0.274,
      [
        [0.002, -0.142],
        [0.036, -0.1],
        [0.051, -0.063],
        [0.054, 0.02],
      ],
      quarter,
      0,
      14,
    )
  }
  bevel(robot, panel, -0.814, 1.874, -0.353, 0.429, 0.189, 1.415)
  bevel(robot, black, -0.813, 2.13, -1.364, 0.504, 0.524, 0.179)
  bevel(robot, panel, -0.813, 2.131, -1.299, 0.448, 0.443, 0.169)
  sign(robot, caution, -0.813, 2.31, -1.21, 0.406, 0.049)
  const name = paintSurface(512, 112, (c) => {
    c.fillStyle = '#1f221e'
    c.fillRect(0, 0, 512, 112)
    c.fillStyle = '#f0d7a2'
    c.font = 'bold 66px monospace'
    c.fillText('04 A  /  AUTO', 4, 80)
  })
  sign(robot, name, -0.813, 2.213, -1.211, 0.418, 0.092)
  // Portique de translation et rails du convoyeur.
  for (const k of [-1, 1]) {
    const x = -0.809 + k * 0.164
    round(robot, steel, x, 2.355, -0.241, 0.026, 1.55, 0.026, quarter)
    bevel(robot, rim, x, 2.394, -0.246, 0.077, 0.068, 1.632)
    nut(robot, steelLight, x, 2.364, 0.536, 0.027, 0.049, 0.027, quarter)
    cable(
      robot,
      rubber,
      [
        [x, 2.378, 0.383],
        [x + 0.062, 2.422, 0.354],
        [x + 0.098, 2.437, -0.826],
        [x + 0.076, 2.257, -1.185],
      ],
      0.017,
    )
  }
  bevel(robot, panel, -0.479, 2.416, 0.448, 1.236, 0.095, 0.135)
  sign(robot, caution, -0.479, 2.416, 0.518, 1.064, 0.052)
  const claw = group(robot)
  claw.name = 'Berceau de transfert'
  bevel(claw, steel, 0, 0.113, 0.051, 0.234, 0.071, 0.275)
  for (const k of [-1, 1]) {
    bevel(claw, yellow, k * 0.079, 0.023, 0.04, 0.031, 0.167, 0.189, 0, 0, k * 0.128)
    bevel(claw, black, k * 0.071, -0.03, 0.04, 0.035, 0.087, 0.134)
    nut(claw, rim, k * 0.102, 0.083, 0.012, 0.026, 0.024, 0.026, 0, 0, quarter)
  }
  const piston = group(robot)
  round(piston, steelLight, 0, 0.5, 0, 0.034, 1, 0.034)
  round(piston, rim, 0, 0.803, 0, 0.055, 0.449, 0.055)
  return (s) => {
    robot.visible = s.vehicle === 'belierA'
    if (!robot.visible) return
    const p = s.loading || 0
    const index = step(p, 0, 0.17)
    const feed = step(p, 0.13, 0.48)
    const traverse = step(p, 0.47, 0.77)
    const ram = step(p, 0.76, 0.949)
    const back = step(p, 0.949, 1)
    drum.rotation.z = (-PI / 3) * ((s.shots || 0) + (p ? index - 1 : 0))
    const pitch = traverse * (s.elevation || 0)
    const distance = 2.013 - 0.281 * ram
    const x = -0.809 * (1 - traverse)
    const y = 2.187 + 0.064 * (1 - traverse) - Math.sin(pitch) * distance
    const z = -0.778 + (distance * Math.cos(pitch) - 0.787) * feed
    carriage.position.set(x, y, z)
    carriage.rotation.x = -quarter + pitch
    claw.position.set(x - 0.809 * back, y + 0.032 * back, z + 0.278 * back)
    claw.rotation.x = pitch
    piston.position.copy(claw.position)
    piston.scale.y = Math.max(0.098, 2.416 - y)
  }
}
