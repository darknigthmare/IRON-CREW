import * as THREE from 'three'
import { paint } from './world-art.js'

// Contact darkening also anchors vehicles when hardware shadows are disabled.
let occlusion
export function contactPatch(scene, w, d, opacity, { height }) {
  occlusion ??= paint(128, 128, (ctx, width, h) => {
    ctx.filter = 'blur(8px)'
    ctx.fillStyle = '#100c08'
    ctx.fillRect(19, 19, width - 38, h - 38)
  })
  const geometry = new THREE.PlaneGeometry(w, d, 6, 8).rotateX(-Math.PI / 2)
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map: occlusion,
      opacity,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  scene.add(mesh)
  const position = geometry.attributes.position
  const set = (cx, cz, yaw = 0) => {
    mesh.visible = true
    mesh.position.set(cx, height(cx, cz), cz)
    mesh.rotation.y = -yaw
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i)
      const y = height(cx + x * c - z * s, cz + z * c + x * s)
      position.setY(i, y - mesh.position.y + 0.032)
    }
    position.needsUpdate = true
  }
  set.hide = () => {
    mesh.visible = false
  }
  return set
}

// On devices without a shadow map, project a soft proxy for the hull, turret
// and barrel using the same azimuth as the sun and the actual gun heading.
export function sunProjection(scene, terrain) {
  const hull = contactPatch(scene, 6.12, 10.18, 0.34, terrain)
  const turret = contactPatch(scene, 4.32, 5.83, 0.32, terrain)
  const barrel = contactPatch(scene, 0.56, 6.85, 0.29, terrain)
  return (s) => {
    if (s.weather === 'rain' || s.weather === 'dusk' || (s.z > 805 && s.z < 834 && Math.abs(s.x) < 10)) {
      hull.hide()
      turret.hide()
      barrel.hide()
      return
    }
    const a = s.yaw + s.turret
    hull(s.x + 1.35, s.z + 1.43, s.yaw)
    turret(s.x + 2.72, s.z + 2.89, a)
    const lift = s.elevation * 5.1
    barrel(s.x + 2.74 + Math.sin(a) * 4.41 + lift, s.z + 2.91 - Math.cos(a) * 4.41 + lift, a)
  }
}
