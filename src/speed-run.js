import { mobility } from './historical-mobility.js'

// Piste droite en mètres. L'origine est le plan de chronométrage au départ.
// Le dégagement après la ligne du kilomètre laisse le temps de freiner.
export const strip = { start: 55, end: 1210, shoulder: 6, boundary: 26, splits: [100, 400, 1000] }

export function powerPerTonne(item) {
  const spec = mobility[item.id]
  return (spec.hp * (spec.unit === 'ch' ? 0.735499 : 0.7457)) / item.massTonnes
}

export function startRun(item, gauge) {
  const spec = mobility[item.id]
  const d = item.dimensions
  return {
    spec,
    gauge,
    kwPerTonne: powerPerTonne(item),
    width: d.widthWithSkirts || d.width,
    length: d.lengthHull,
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    turret: 0,
    left: 0,
    right: 0,
    surface: 0,
    distance: 0,
    station: 'driver',
    time: 0,
    started: false,
    stage: 0,
    peak: 0,
    times: {},
    velocity: {},
    braking: null,
    stop: null,
    bumped: false,
    contacts: 0,
    pitch: 0,
    roll: 0,
  }
}

const limit = (v, min, max) => Math.min(max, Math.max(min, v))
const approach = (a, b, step) => a + limit(b - a, -step, step)

// Modèle de jeu, sans prétendre reproduire une boîte ou des freins réels.
// Les fiches ne fournissent pas toujours la marche arrière ni une piste de terre
// comparable. Dans ce cas les deux limites réduites restent explicitement estimées.
export const crossLimit = (spec) => spec.cross ?? spec.road * 0.56
export const reverseLimit = (spec) => spec.reverse ?? Math.min(7, spec.road * 0.32)

export function advanceRun(s, input, dt) {
  if (!(dt > 0) || s.stage === 4) return
  const steer = limit(input.steer || 0, -1, 1)
  const throttle = limit(input.drive || 0, -1, 1)
  if (throttle && !input.brake) s.started = true
  if (!s.started) return
  const speed = Math.abs(s.speed)
  const curvature = Math.min(1.6 / s.length, 2.45 / Math.max(1, speed ** 2))
  const rotation = steer * curvature
  const rough = limit((Math.abs(s.x) - strip.shoulder) / s.gauge + 0.5, 0, 1)
  s.surface = rough
  const spec = s.spec
  const top = spec.road + (crossLimit(spec) - spec.road) * rough
  const target =
    (throttle * (throttle < 0 ? Math.min(top, reverseLimit(spec)) : top) * (1 - 0.21 * Math.abs(steer))) / 3.6
  const brake = input.brake || s.speed * target < 0
  // P/m (W/kg) divisé par la vitesse donne une accélération. Le patinage
  // limite le départ. On réserve une marge pour le roulement et la transmission.
  const available = (s.kwPerTonne * (0.65 - 0.17 * rough)) / Math.max(3, speed)
  const traction = limit(available - 0.12 - 0.09 * rough, 0.14, 2.15 - rough * 0.7)
  const coast = 0.42 + rough * 0.48 + speed * 0.037
  const acceleration = brake ? 3.35 - rough * 1.31 : Math.abs(target) < speed ? coast : traction
  const v = approach(s.speed, brake ? 0 : target, dt * acceleration)
  const travel = (s.speed + v) * 0.5 * dt
  const turn = rotation * travel
  const yaw = s.yaw + turn
  const x = s.x + Math.sin(s.yaw + turn / 2) * travel
  const z = s.z - Math.cos(s.yaw + turn / 2) * travel
  const sin = Math.abs(Math.sin(yaw)),
    cos = Math.abs(Math.cos(yaw))
  const extentX = 0.5 * (s.length * sin + s.width * cos)
  const extentZ = 0.5 * (s.length * cos + s.width * sin)
  s.time += dt
  s.pitch += (((v - s.speed) / dt) * 0.006 - s.pitch) * Math.min(1, dt * 7)
  s.roll += ((turn / dt) * speed * 0.006 - s.roll) * Math.min(1, dt * 6)
  if (Math.abs(x) + extentX > strip.boundary || z + extentZ > strip.start || extentZ - z > strip.end) {
    if (!s.bumped) s.contacts++
    s.bumped = true
    s.braking = null
    s.speed = 0
    return
  }
  if (travel) s.bumped = false
  if (input.brake && speed && !s.braking) s.braking = { from: speed * 3.6, distance: s.distance }
  if (!input.brake) s.braking = null
  for (const mark of strip.splits) {
    if (-s.z < mark && -z >= mark && !s.times[mark]) {
      const t = (s.z + mark) / (s.z - z)
      s.times[mark] = s.time - (1 - t) * dt
      s.velocity[mark] = (s.speed + (v - s.speed) * t) * 3.6
      s.stage++
    }
  }
  Object.assign(s, { speed: v, x, z, yaw })
  s.distance += Math.abs(travel)
  s.left += travel + (turn * s.gauge) / 2
  s.right += travel - (turn * s.gauge) / 2
  s.peak = Math.max(s.peak, v * 3.6)
  if (!v && s.braking) {
    s.stop = { from: s.braking.from, metres: s.distance - s.braking.distance }
    s.braking = null
  }
  if (!v && s.stage === 3 && -z >= strip.splits.at(-1)) s.stage = 4
}
