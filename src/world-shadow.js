import * as THREE from 'three'
import { paint } from './world-art.js'
import { height } from './terrain.js'

// Contact darkening also anchors vehicles when hardware shadows are disabled.
let occlusion
export function contactPatch(scene, w, d, opacity) {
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
