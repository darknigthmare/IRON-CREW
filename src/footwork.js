// Distances exprimées en mètres. L'avant du personnage pointe vers −Z.
// Pendant l'appui, le décalage local compense exactement le trajet du bassin.
const clamp = (x) => Math.min(1, Math.max(0, x))
function ease(t) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
function foot(offset, air, length) {
  const lift = Math.sin(Math.PI * air) ** 2
  return { offset, height: length * 0.17 * lift, roll: -0.22 * lift * Math.cos(Math.PI * air) }
}
// En course, la foulée s'allonge grâce à la phase de suspension. La
// distance parcourue pendant le contact reste limitée par la jambe.
export function walkingFeet(distance, count = distance / 0.62, stepLength = 0.62) {
  const length = 0.62
  const support = length / Math.max(length, stepLength)
  return [0, 1].map((side) => {
    const phase = (count + side) % 2
    const air = clamp((phase - support) / (2 - support))
    const offset =
      phase <= support
        ? length * (phase / support - 0.5)
        : length * (0.5 - ease(air) + air * (1 - air) * (1 - 2 * air))
    return foot(offset, air, length + (1 - support) * 0.45)
  })
}

export const approachLength = 2.15
export const approachSteps = 5
// Deux demi-pas en début et en fin de marche. Les pieds partent au repos et
// se rejoignent au pied de l'échelle, sans changer de pose sur une coupe.
export function approachPose(seconds) {
  const phase = clamp(seconds / 3) * approachSteps
  const step = Math.floor(phase)
  const length = approachLength / (approachSteps - 1)
  const stride =
    length *
    (phase < 1
      ? 0.5 * phase ** 2
      : phase > approachSteps - 1
        ? approachSteps - 1 - 0.5 * (approachSteps - phase) ** 2
        : phase - 0.5)
  const contact = (n) => Math.max(0, Math.min(approachLength, n * length))
  const feet = [0, 1].map((side) => {
    const n = step - ((step + side) % 2)
    const air = n === step ? 0 : clamp(phase - step)
    const from = contact(n)
    return foot(stride - (from + (contact(n + 2) - from) * ease(air)), air, length)
  })
  return { stride, feet, step }
}
