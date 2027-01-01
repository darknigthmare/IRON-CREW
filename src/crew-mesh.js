import * as T from 'three'
import { colors, group, quarter } from './forge.js'

const { cloth, hide, rubber, steel, black, lens, rim, red, tire } = colors
const webbing = 0x6a7051

function casque(f, head) {
  const { turn, cable, ball, round, bevel, nut } = f
  // Cagoule, bourrelet sous la jugulaire et coque à rebord.
  ball(head, cloth, 0, -0.035, -0.009, 0.104, 0.134, 0.128)
  ball(head, rubber, 0, -0.078, -0.084, 0.089, 0.078, 0.079)
  turn(head, tire, 0, 0, 0, [
    [0.09, -0.074],
    [0.117, -0.056],
    [0.12, 0.038],
    [0.096, 0.112],
    [0, 0.132],
  ])
  ball(head, 0x555940, 0, 0.054, 0.007, 0.138, 0.109, 0.157)
  ball(head, rim, 0, 0.047, -0.075, 0.132, 0.018, 0.112, -0.071)
  ball(head, rubber, 0, 0.007, -0.108, 0.117, 0.045, 0.059)
  for (const k of [-1, 1]) {
    ball(head, lens, k * 0.049, 0.008, -0.149, 0.052, 0.032, 0.027, 0, -k * 0.22)
    cable(
      head,
      rubber,
      [
        [k * 0.097, 0.009, -0.13],
        [k * 0.131, 0.04, -0.067],
        [k * 0.133, 0.04, 0.053],
        [k * 0.081, 0.027, 0.118],
      ],
      0.013,
    )
    round(head, rubber, k * 0.126, -0.023, 0.009, 0.075, 0.055, 0.075, 0, 0, quarter)
    ball(head, 0x414735, k * 0.147, -0.021, 0.009, 0.031, 0.067, 0.056)
    ball(head, tire, k * 0.176, -0.023, 0.009, 0.009, 0.044, 0.035)
    for (const j of [-1, 1]) {
      cable(
        head,
        tire,
        [
          [k * 0.102, 0.119, 0.01],
          [k * 0.148, 0.065, j * 0.028],
          [k * 0.156, 0, j * 0.067],
        ],
        0.006,
      )
      nut(head, steel, k * 0.153, -0.003, j * 0.065, 0.009, 0.012, 0.009, 0, 0, quarter)
    }
    bevel(head, rubber, k * 0.121, 0.076, 0.012, 0.036, 0.067, 0.039, 0, 0, -k * 0.43)
  }
  cable(
    head,
    black,
    [
      [0.166, -0.05, -0.015],
      [0.152, -0.056, -0.09],
      [0.09, -0.076, -0.155],
      [0.02, -0.079, -0.166],
    ],
    0.005,
  )
  ball(head, rubber, 0.032, -0.079, -0.165, 0.029, 0.016, 0.017)
}

export function crew(f, parent, { x, y, z }) {
  const { ball, bevel, cable, round } = f
  const person = group(parent, x, y, z)
  const head = group(person, 0, 0, 0.071)
  casque(f, head)
  ball(person, cloth, 0, -0.167, 0.062, 0.103, 0.13, 0.094)
  ball(person, cloth, 0, -0.421, 0.115, 0.213, 0.291, 0.136)
  ball(person, cloth, 0, -0.285, 0.084, 0.238, 0.137, 0.127)
  ball(person, rubber, 0, -0.417, 0.085, 0.202, 0.212, 0.147)
  bevel(person, 0x464d3f, 0, -0.387, 0.045, 0.325, 0.281, 0.185)
  bevel(parent, rubber, x, y - 0.365, z + 0.279, 0.406, 0.584, 0.093)
  bevel(parent, rubber, x, y - 0.717, z + 0.095, 0.418, 0.097, 0.432)
  for (let j = 0; j < 5; j++) bevel(person, cloth, 0, -0.326 - j * 0.039, -0.051, 0.217, 0.024, 0.023)
  for (const k of [-1, 1]) {
    cable(
      person,
      cloth,
      [
        [k * 0.116, -0.493, -0.047],
        [k * 0.127, -0.254, -0.044],
        [k * 0.115, -0.175, 0.079],
        [k * 0.119, -0.24, 0.185],
      ],
      0.033,
    )
    bevel(person, webbing, k * 0.114, -0.382, -0.064, 0.052, 0.321, 0.021)
    bevel(person, rubber, k * 0.114, -0.348, -0.078, 0.062, 0.069, 0.017)
    bevel(person, steel, k * 0.114, -0.347, -0.087, 0.054, 0.018, 0.005)
    bevel(person, webbing, k * 0.144, -0.487, -0.073, 0.082, 0.124, 0.094)
    bevel(person, cloth, k * 0.144, -0.46, -0.123, 0.083, 0.057, 0.025)
    ball(person, cloth, k * 0.128, -0.631, -0.115, 0.107, 0.119, 0.249)
    round(person, cloth, k * 0.146, -0.789, -0.318, 0.093, 0.376, 0.09, 0.178)
    ball(person, cloth, k * 0.144, -0.657, -0.322, 0.101, 0.097, 0.101)
    ball(person, tire, k * 0.146, -0.672, -0.395, 0.081, 0.089, 0.046)
    ball(person, rubber, k * 0.146, -0.991, -0.391, 0.095, 0.076, 0.152)
  }
  return { person, head }
}

// Les deux manches s'orientent entre épaule, coude et poignet, y compris au braquage.
// Deux segments de 29 cm, avec un coude qui plie vers le bas et l'extérieur.
const up = new T.Vector3(0, 1, 0)
function sleeve(f, parent, k, seat) {
  const upper = group(parent),
    lower = group(parent)
  f.turn(
    upper,
    cloth,
    0,
    0,
    0,
    [
      [0, -0.21],
      [0.078, -0.14],
      [0.098, 0.013],
      [0.093, 0.27],
      [0.085, 0.64],
      [0.068, 0.69],
      [0.082, 0.77],
      [0.069, 0.88],
      [0.078, 0.95],
      [0.062, 1.08],
      [0, 1.19],
    ],
    0,
    0,
    14,
  )
  f.turn(
    lower,
    cloth,
    0,
    0,
    0,
    [
      [0, -0.16],
      [0.073, -0.03],
      [0.084, 0.18],
      [0.079, 0.35],
      [0.069, 0.41],
      [0.077, 0.55],
      [0.07, 0.83],
      [0.061, 0.95],
      [0, 0.99],
    ],
    0,
    0,
    14,
  )
  f.turn(
    lower,
    rubber,
    0,
    0,
    0,
    [
      [0.055, 0.79],
      [0.072, 0.8],
      [0.069, 0.99],
      [0.06, 1.013],
      [0, 1.014],
    ],
    0,
    0,
    14,
  )
  const elbow = new T.Vector3(),
    wrist = new T.Vector3()
  const axis = new T.Vector3(),
    bend = new T.Vector3()
  function segment(obj, a, b) {
    obj.position.copy(a)
    obj.scale.y = axis.subVectors(b, a).length()
    obj.quaternion.setFromUnitVectors(up, axis.normalize())
  }
  const shoulder = new T.Vector3(seat.x + k * 0.217, 0, seat.z + 0.069)
  return (grip, lift) => {
    lower.visible = upper.visible = grip.visible
    if (!grip.visible) return
    shoulder.y = seat.y - 0.268 + lift
    wrist
      .set(k * 0.053, -0.043, 0.115)
      .applyQuaternion(grip.quaternion)
      .add(grip.position)
      .applyQuaternion(grip.parent.quaternion)
      .add(grip.parent.position)
    const length = axis.subVectors(wrist, shoulder).length()
    axis.normalize()
    bend.set(k * 0.39, -1, -0.1)
    bend.addScaledVector(axis, -axis.dot(bend)).normalize()
    elbow.lerpVectors(shoulder, wrist, 0.5).addScaledVector(bend, Math.sqrt(Math.max(0, 0.0841 - length ** 2 / 4)))
    segment(upper, shoulder, elbow)
    segment(lower, elbow, wrist)
  }
}

function handle(f, control, k) {
  const { turn, round, nut, bevel } = f
  round(control, steel, 0, -0.17, 0, 0.015, 0.319, 0.015)
  turn(
    control,
    tire,
    0,
    0,
    0,
    [
      [0.018, -0.095],
      [0.039, -0.093],
      [0.042, -0.078],
      [0.028, -0.059],
      [0.031, 0.041],
      [0.043, 0.061],
      [0.041, 0.083],
      [0.028, 0.09],
      [0, 0.09],
    ],
    0,
    0,
    22,
  )
  for (const y of [-0.082, 0.072]) round(control, rim, 0, y, 0, 0.044, 0.007, 0.044)
  nut(control, steel, 0, 0.09, 0, 0.026, 0.011, 0.026)
  round(control, k > 0 ? red : black, 0, 0.098, 0, 0.019, 0.016, 0.019)
  bevel(control, rubber, 0, 0.066, 0.037, 0.039, 0.037, 0.023, -0.113)
  round(control, k > 0 ? black : red, 0, 0.068, 0.05, 0.011, 0.009, 0.011, quarter - 0.113)
  const boot = [[0.063, -0.268]]
  for (let i = 0; i < 5; i++) {
    boot.push([0.073 - i * 0.009, -0.26 + i * 0.017], [0.054 - i * 0.009, -0.25 + i * 0.017])
  }
  turn(control, rubber, 0, 0, 0, boot, 0, 0, 16)
}

export function glove(f, parent, k, x, y, z, seat) {
  const { ball, cable, round, bevel } = f
  const control = group(parent, x, y, z)
  const lever = !!seat
  if (lever) handle(f, control, k)
  const grip = group(control)
  const reach = lever ? 0 : 0.021
  ball(grip, hide, (0.044 + reach) * k, -0.008, 0.032, 0.039, 0.064, 0.071, 0.18)
  ball(grip, hide, (0.043 + reach) * k, -0.037, 0.09, 0.055, 0.05, 0.053, 0.31)
  ball(grip, tire, (0.075 + reach) * k, -0.009, 0.035, 0.012, 0.044, 0.048, 0.21)
  // Phalanges enroulées autour de la poignée ou du corps d'un obus.
  for (let i = 0; i < 4; i++) {
    const h = 0.037 - i * 0.026
    const radius = 0.014 - i * 0.0005
    const tip = [-(0.042 + reach * 0.44 - i * 0.003) * k, h - 0.007, 0.014 + reach * 1.54 - i * 0.004]
    cable(
      grip,
      hide,
      [
        [(0.062 + reach) * k, h - 0.009, 0.024],
        [(0.058 + reach) * k, h, -0.024],
        [0.022 * k, h + 0.003, -0.052 - reach],
        [(-0.029 - reach) * k, h, -0.042 - reach],
        [(-0.045 - reach) * k, h - 0.004, -0.009],
        tip,
      ],
      radius,
      10,
    )
    ball(grip, hide, ...tip, radius, radius, radius)
    ball(grip, tire, tip[0], tip[1], tip[2] + radius * 0.61, radius * 0.91, radius * 0.81, radius * 0.52)
    ball(grip, rubber, (0.067 + reach) * k, h, -0.006, 0.014, 0.013, 0.024, 0, -0.26 * k)
    if (!f.low) {
      cable(
        grip,
        tire,
        [
          [(0.068 + reach) * k, h - 0.011, 0.021],
          [0.029 * k, h - 0.009, -0.056 - reach],
          [-0.025 * k, h - 0.01, -0.047 - reach],
        ],
        0.0018,
        9,
      )
    }
  }
  cable(
    grip,
    hide,
    [
      [(0.057 + reach) * k, -0.019, 0.089],
      [0.003 * k, 0.006, 0.071 + reach],
      [-0.025 * k, 0.028, 0.051 + reach],
      [-0.033 * k, 0.044, 0.024 + reach],
    ],
    0.019,
    10,
  )
  ball(grip, hide, -0.033 * k, 0.044, 0.024 + reach, 0.019, 0.019, 0.022)
  ball(grip, tire, -0.017 * k, 0.029, 0.064 + reach, 0.013, 0.022, 0.009, -0.47, 0, 0.61 * k)
  if (!f.low) {
    for (let i = 0; i < 5; i++)
      ball(
        grip,
        tire,
        k * (0.001 + 0.006 * i),
        0.014 - 0.005 * i,
        0.087 + 0.004 * i + reach * 0.45,
        0.004,
        0.002,
        0.001,
        0,
        0,
        0.3 * k,
      )
  }
  round(grip, rubber, k * 0.051, -0.045, 0.111, 0.063, 0.042, 0.061, 1.909)
  bevel(grip, tire, k * 0.062, -0.002, 0.127, 0.072, 0.022, 0.041, 0.33, 0, -0.157 * k)
  if (lever) return { control, grip, pose: sleeve(f, parent, k, seat) }
  round(grip, cloth, k * 0.055, -0.099, 0.213, 0.068, 0.186, 0.064, 1.945)
  return { control, grip }
}
