import { roadLimit } from './mobility.js'
import { truckPose } from './convoy.js'
import { halfGauge, Suspension } from './suspension.js'
import { seats } from './seats.js'
import { skyBlend } from './sky-cycle.js'
import { terrainFor } from './terrain.js'

// Les sources fixes restent dans le repère horizontal de la caisse. Les postes
// du panier et le mécanisme de chargement tournent autour du même pivot que la vue.
const hull = {
  engine: { x: 0, z: 2.67 },
  left: { x: -halfGauge, z: 0 },
  right: { x: halfGauge, z: 0 },
  driver: seats.driver,
}
const turret = {
  loader: seats.loader,
  gunner: seats.gunner,
  commander: seats.commander,
  ring: { x: 0, z: 0 },
  breech: { x: 0, z: -0.53 },
}
export const channels = [...Object.keys(hull), ...Object.keys(turret)]

export function listeningFrame(s, role, walker, look = 0) {
  const outside = role === 'outside' && !!walker
  const turn = Math.sin(s.turret),
    rot = Math.cos(s.turret)
  function swivel({ x, z }) {
    return { x: x * rot - z * turn, z: x * turn + z * rot }
  }
  function local(world) {
    const dx = world.x - s.x,
      dz = world.z - s.z
    const sin = Math.sin(s.yaw),
      cos = Math.cos(s.yaw)
    return { x: dx * cos + dz * sin, z: dz * cos - dx * sin }
  }
  let eye, angle
  if (outside) {
    eye = local(walker)
    angle = look - s.yaw
  } else if (role === 'driver') {
    eye = seats.driver
    angle = look
  } else {
    eye = swivel(seats[role] ?? seats.commander)
    angle = look + s.turret
  }
  const sin = Math.sin(angle),
    cos = Math.cos(angle)
  function placement(point, exterior = outside) {
    const dx = point.x - eye.x,
      dz = point.z - eye.z
    const distance = Math.hypot(dx, dz)
    return {
      // À moins d’un mètre, limiter les inversions brusques de gauche à droite.
      pan: (0.86 * (dx * cos + dz * sin)) / Math.max(1, distance),
      level: exterior ? Math.min(1, 3 / Math.max(1, distance)) : 1,
    }
  }
  const exposure = outside ? 1 : s.hatch * (role === 'commander' ? 0.92 : role === 'driver' ? 0.12 : 0.31)
  const sources = {}
  for (const name of channels) sources[name] = placement(hull[name] ?? swivel(turret[name]))
  const truck = truckPose(s)
  return { sources, exposure, escort: truck && placement(local(truck), true) }
}

// Les deux chenilles et les bottes prennent la matière sous leurs propres
// coordonnées. Les précipitations dans les Cimes sont des chutes de neige.
const surfaces = {
  slab: { roll: 320, crunch: 1660, impact: 0.9 },
  gravel: { roll: 250, crunch: 2230, impact: 1 },
  grass: { roll: 150, crunch: 1230, impact: 0.64 },
  snow: { roll: 165, crunch: 2840, impact: 0.56 },
  mud: { roll: 126, crunch: 720, impact: 0.49 },
}
export function groundSound(s, x, z, precipitation = skyBlend(s).rain) {
  const terrain = terrainFor(s.mapId)
  const indoor = Math.abs(x) <= 9.7 && z >= 805.22 && z <= 833.65
  const road = indoor || terrain.onRoad(x, z)
  const snow = s.mapId === 'cimes' && !indoor
  const damp = !road && s.mapId === 'delta' && terrain.height(x, z) < terrain.waterLevel + 2.1
  const wet = indoor || snow ? 0 : damp ? 1 : precipitation
  const kind = indoor ? 'slab' : snow ? 'snow' : road ? 'gravel' : wet > 0.5 ? 'mud' : 'grass'
  return { kind, road, wet, ...surfaces[kind] }
}

export function servoMotion(previous, s, dt) {
  if (!previous) return 0
  // En réseau les images sont moins fréquentes que les pas du mixeur.
  const elapsed = s.time - previous.time
  if (elapsed === 0) return previous.servo ?? 0
  const turn = s.turret - previous.turret
  const travel =
    Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) + Math.abs(s.elevation - previous.elevation)
  return Math.min(1, travel / Math.max((elapsed || dt) * 0.29, 0.001))
}

// Un groupe de maillons par claquement. L’intervalle dépend de la distance
// parcourue par ce côté, même en marche arrière et en pivot sur place.
const spacing = 11 * new Suspension().pitch
export function trackMotion(previous, s, index) {
  const key = index ? 'trackRight' : 'trackLeft'
  const dt = previous && s.time - previous.time
  if (dt === 0) return { effort: previous.efforts[index], knock: false }
  if (!dt || dt < 0 || !Number.isFinite(s[key] - previous[key]))
    return { effort: Math.abs(s.speed) / roadLimit(s), knock: false }
  const bucket = (distance) => Math.floor(distance / spacing + (index ? 0.75 : 0.25))
  return {
    effort: Math.min(1, Math.abs(s[key] - previous[key]) / (17 * dt)),
    knock: bucket(s[key]) !== bucket(previous[key]),
  }
}
