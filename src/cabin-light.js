import * as T from 'three'
import { paintSurface, quarter } from './forge.js'

// One opal diffuser per station. The bars in front cast no animated shadows.
export function ceilingLight(f, parent, role, x, roof, z) {
  const lens = paintSurface(192, 64, (ctx, w, h) => {
    const glass = ctx.createLinearGradient(0, 0, 0, h)
    for (const [offset, color] of [
      [0, '#555'],
      [0.18, '#bdbdbd'],
      [0.55, '#fff'],
      [0.82, '#ddd'],
      [1, '#666'],
    ])
      glass.addColorStop(offset, color)
    ctx.fillStyle = glass
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#2224'
    for (let i = 0; i < w; i += 5) ctx.fillRect(i, 0, 1, h)
  })
  const pane = f.sign(parent, lens, x, roof - 0.022, z, 0.265, 0.098, quarter)
  pane.name = 'Plafonnier'
  pane.userData.ceiling = role
}

// Local colour, no flashing. Every station displays the same fault and the
// existing single light follows the occupied position, including turret yaw.
export function serviceLighting(root, lamp) {
  const panes = new Map()
  root.traverse((object) => {
    if (object.userData.ceiling) panes.set(object.userData.ceiling, object)
  })
  const shade = new T.Color()
  const repaired = new T.Color(0xffc475)
  return (s, role, active) => {
    const repair = s.incident ? T.MathUtils.clamp(s.repair || 0, 0, 1) : 0
    const base = s.incident ? 0xff6226 : s.weather === 'dusk' ? 0xffb779 : 0xffdda8
    shade.setHex(base).lerp(repaired, repair)
    const power = s.incident ? 2.9 : s.engine ? 1.95 : 1.1
    for (const pane of panes.values()) pane.material.color.copy(shade).multiplyScalar(power)
    if (!lamp) return
    lamp.intensity = active ? (s.incident ? 0.292 : s.engine ? 0.185 : 0.115) : 0
    if (!active) return
    lamp.color.copy(shade)
    const pane = panes.get(role)
    if (pane) pane.localToWorld(lamp.position.set(0, 0, 0.074))
  }
}
