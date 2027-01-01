import { onHull } from './hulls.js'
import { truckContact } from './convoy.js'
import { terrainFor } from './terrain.js'

// Véhicule de maintenance du pas de tir. Sa trajectoire traverse le
// couloir entre le Bélier et Aurore. Le freinage a priorité sur la marche.
const speed = 4.2
export function serviceCart(s, lead = 0) {
  if (s.cartZ == null) return null
  return { x: Math.min(23, -23 + speed * (s.cartTime + lead)), z: s.cartZ }
}

export function cartContact(cart, x, z, radius = 0.35) {
  return !!cart && Math.abs(x - cart.x) < 1.36 + radius && Math.abs(z - cart.z) < 0.74 + radius
}

const walkers = (s, inputs) => [
  ...Object.values(inputs)
    .map((input) => input?.walker)
    .filter(Boolean),
  ...Object.values(s.walkers || {}),
  ...Object.values(s.platoon?.other?.walkers || {}),
]
export function advanceCart(s, inputs, dt, inspector) {
  if (s.cartZ == null || s.cartTime >= 46 / speed || (!s.cartTime && !inspector)) return
  const p = serviceCart(s, dt)
  if (inspector && cartContact(p, inspector.x, inspector.z, 0.62)) return
  if (walkers(s, inputs).some((w) => cartContact(p, w.x, w.z, 0.58))) return
  const other = s.platoon?.other
  if (onHull(s, p.x, p.z, 1.7) || (other && onHull(other, p.x, p.z, 1.7))) return
  s.cartTime = Math.min(46 / speed, s.cartTime + dt)
}

// Les grands véhicules sont testés dans leur repère orienté. Recalculer
// le passage à chaque pas à partir de la position réelle, sans ramener
// l'équipier au précédent coin de la caisse.
export function avoidTraffic(s, inputs, dt, probes) {
  const cart = serviceCart(s),
    other = s.platoon?.other,
    people = walkers(s, inputs)
  const here = probes[0]
  const x = here.x + s.inspectorShift
  s.inspectorSidestep = 0
  if (cart && cart.x < 23 && Math.abs(here.z - cart.z) > 1.36) {
    const future = serviceCart(s, 1.65)
    const crossing = probes.some(
      (p) => Math.abs(p.z - cart.z) < 1.6 && p.x >= cart.x - 2.2 && p.x <= future.x + 2.2,
    )
    if (crossing) return 'wait'
  }
  if (!other && !people.length && !s.inspectorShift) return 'go'
  const terrain = terrainFor(s.mapId)
  const blocked = (x, z) =>
    onHull(s, x, z) ||
    (other && onHull(other, x, z, 0.5)) ||
    people.some((w) => Math.hypot(w.x - x, w.z - z) < 0.88) ||
    cartContact(cart, x, z, 0.46) ||
    truckContact(s, terrain, x, z, 0.35) ||
    terrain.blocked(x, z, 0.35)
  const clear = (offset) => probes.every((p) => !blocked(p.x + offset, p.z))
  const reachable = (offset) => {
    const distance = offset - s.inspectorShift
    const n = Math.ceil(Math.abs(distance) / 0.25)
    for (let i = 1; i <= n; i++) if (blocked(x + (distance * i) / n, here.z)) return false
    return true
  }
  let target = s.inspectorShift
  if (clear(0) && reachable(0)) target = 0
  else if (!clear(target)) {
    let candidate
    for (let i = 1; i <= 24 && candidate === undefined; i++) {
      for (const sign of [-1, 1]) {
        const offset = sign * i * 0.3
        if (clear(offset) && reachable(offset)) {
          candidate = offset
          break
        }
      }
    }
    if (candidate === undefined) return 'wait'
    target = candidate
  }
  if (target === s.inspectorShift) {
    // Le dernier appui et l'outil doivent arriver sur leur axe exact.
    if (target && Math.hypot(here.x - probes.at(-1).x, here.z - probes.at(-1).z) < 0.33) return 'wait'
    return 'go'
  }
  const step = Math.sign(target - s.inspectorShift) * Math.min(1.4 * dt, Math.abs(target - s.inspectorShift))
  s.inspectorShift += step
  s.inspectorExtra += Math.abs(step)
  s.inspectorSidestep = Math.sign(step)
  return 'bypass'
}
