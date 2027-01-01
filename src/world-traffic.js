import * as T from 'three'
import { bridgeSite, vergePair } from './relief.js'

// Les deux bandes suivent le relief réel de la chaussée. Un seul lot
// statique et un lot de six lentilles par franchissement, créés à l'approche.
function markCrossing(scene, terrain, site, alternate) {
  const at = alternate ? terrain.alternateX : terrain.roadX
  const height = terrain.height
  const root = new T.Group()
  root.name = alternate ? 'Pont • voie bis' : 'Pont • voie principale'
  scene.add(root)
  const markings = [],
    lamps = []
  const pivot = new T.Object3D()
  function box(along, side, up, width, tall, depth, color) {
    const axis = site.z + along * Math.cos(site.yaw)
    const yaw = Math.atan2(at(axis - 1) - at(axis + 1), 2)
    const a = Math.sin(yaw),
      b = Math.cos(yaw)
    const x = at(axis) + side * b,
      z = axis + side * a
    const pitch =
      up < 0.1 ? Math.atan2(height(x + a * 0.5, z - b * 0.5) - height(x - a * 0.5, z + b * 0.5), 1) : 0
    pivot.position.set(x, height(x, z) + up, z)
    pivot.scale.set(width, tall, depth)
    pivot.rotation.set(pitch, -yaw, 0, 'YXZ')
    pivot.updateMatrix()
    const parts = color ? markings : lamps
    parts.push({ matrix: pivot.matrix.clone(), color })
  }
  for (const dir of [-1, 1]) {
    for (let i = -14; i <= 14; i++) {
      box(i, dir * 3.1, 0.023, 0.2, 0.036, 1.12, i % 3 ? 0xf1ba45 : 0xf5ebca)
    }
    for (let i = -5; i <= 5; i++) box(16 * dir, i * 0.52, 0.023, 0.5, 0.035, 0.37, 0xf5ebca)
    const side = 4.2 * dir
    box(15 * dir, side, 1.36, 0.16, 2.95, 0.16, 0x535f68)
    box(15 * dir, side, 2.59, 0.68, 1.73, 0.34, 0x222d31)
    for (let i = 0; i < 3; i++) {
      box(15 * dir, side, 3.31 - i * 0.51, 0.7, 0.064, 0.8, 0x303338)
      box(15.27 * dir, side, 3.08 - i * 0.51, 0.38, 0.34, 0.19)
    }
  }
  function batch(parts, material) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, parts.length)
    for (const [i, p] of parts.entries()) {
      mesh.setMatrixAt(i, p.matrix)
      if (p.color) mesh.setColorAt(i, new T.Color(p.color))
    }
    root.add(mesh)
    return mesh
  }
  batch(markings, new T.MeshLambertMaterial()).receiveShadow = true
  const signal = batch(lamps, new T.MeshBasicMaterial({ toneMapped: false }))
  const stakes = []
  const pole = new T.CylinderGeometry(0.046, 0.046, 1.56, 8)
  const flag = new T.BoxGeometry(0.52, 0.31, 0.025)
  const patch = new T.CylinderGeometry(1.76, 1.79, 0.057, 18)
  for (const direction of [-1, 1]) {
    const pair = vergePair(terrain, alternate, direction)
    if (!pair) continue
    for (const p of [pair.mud, pair.firm]) {
      const positive = p === pair.firm
      const color = positive ? 0x4be38a : 0xf0b821
      const holder = new T.Group()
      holder.name = positive ? 'Repli • terrain ferme' : 'Sondage • sol meuble'
      // Le piquet vert longe l'aire. Le conducteur se gare au centre.
      const offset = positive ? -direction * 3 : 0
      const x = p.x + offset * Math.cos(p.yaw)
      const z = p.z + offset * Math.sin(p.yaw)
      holder.position.set(x, height(x, z), z)
      holder.rotation.y = -p.yaw
      const mast = new T.Mesh(pole, new T.MeshLambertMaterial({ color }))
      mast.position.y = 0.78
      const fabric = new T.Mesh(flag, new T.MeshBasicMaterial({ color }))
      fabric.position.set(0.24, 1.39, 0)
      holder.add(mast, fabric)
      if (!positive) {
        const mud = new T.Mesh(patch, new T.MeshStandardMaterial({ color: 0x5c4233, roughness: 0.39 }))
        mud.scale.z = 1.37
        holder.add(mud)
      }
      root.add(holder)
      stakes.push({ holder, fabric, key: pair.key, positive })
    }
  }
  let last
  return (visible, s) => {
    root.visible = visible
    if (!visible) return
    for (const { holder, fabric, key, positive } of stakes) {
      const measured = !!s.groundReports?.[key]
      holder.visible = !positive || measured
      if (positive && measured) {
        const p = s.groundReports[key].firm
        const x = p.x - p.direction * 3 * Math.cos(p.yaw)
        const z = p.z - p.direction * 3 * Math.sin(p.yaw)
        holder.position.set(x, height(x, z), z)
        holder.rotation.y = -p.yaw
      }
      if (!positive) fabric.material.color.setHex(measured ? 0xd54327 : 0xf0b821)
    }
    const direction =
      !!s.branchActive === alternate ? (s.bridgePass?.direction ?? -(s.bridgeWait?.direction || 0)) : 0
    if (direction === last) return
    last = direction
    // Sans consigne, orange dans les deux sens. La position de la lentille
    // (haut/bas) double la couleur pour rendre la priorité lisible.
    for (let i = 0; i < 6; i++) {
      const aspect = 1 + direction * (i < 3 ? -1 : 1)
      signal.setColorAt(i, new T.Color(i % 3 === aspect ? [0xff3820, 0xffac20, 0x32ff9a][aspect] : 0x191f24))
    }
    signal.instanceColor.needsUpdate = true
  }
}

export function platoonCrossings(scene, terrain) {
  const lanes = [false, true].map((alternate) => ({ alternate, site: bridgeSite(terrain, alternate) }))
  return (s, camera) => {
    for (const lane of lanes) {
      const p = lane.site
      const visible = !!s.platoon && Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 265
      if (visible) lane.update ??= markCrossing(scene, terrain, p, lane.alternate)
      lane.update?.(visible, s)
    }
  }
}
