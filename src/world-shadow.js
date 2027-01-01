import * as THREE from 'three'
import { paint } from './world-art.js'
import { lightCycle, lightDirection, shedCover } from './sky-cycle.js'

// Alignement dans le plan orthographique du soleil, et non le plan du sol.
// Un mouvement du regard de quelques millimètres ne doit pas faire scintiller
// les ombres des montants de la verrière. La cible suit toujours la caméra.
const lateral = new THREE.Vector3()
const vertical = new THREE.Vector3()
export function stabilizeShadow(light, direction) {
  const { camera, mapSize } = light.shadow
  const centre = light.target.position
  lateral.crossVectors(camera.up, direction).normalize()
  vertical.crossVectors(direction, lateral)
  const x = (centre.dot(lateral) * mapSize.x) / (camera.right - camera.left)
  const y = (centre.dot(vertical) * mapSize.y) / (camera.top - camera.bottom)
  camera.setViewOffset(mapSize.x, mapSize.y, Math.round(x) - x, y - Math.round(y), mapSize.x, mapSize.y)
}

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
  const set = (cx, cz, yaw = 0, strength = 1) => {
    mesh.visible = true
    mesh.material.opacity = strength * opacity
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
  const direction = new THREE.Vector3()
  return (s) => {
    const cycle = lightCycle(s)
    const power = cycle.day * (1 - shedCover(s.x, s.z))
    if (power < 0.01) {
      hull.hide()
      turret.hide()
      barrel.hide()
      return
    }
    const a = s.yaw + s.turret
    lightDirection(direction, terrain.id, cycle)
    // Éviter trois taches isolées lorsque le soleil frôle l’horizon.
    const dx = -direction.x / Math.max(0.39, direction.y)
    const dz = -direction.z / Math.max(0.39, direction.y)
    hull(s.x + dx * 1.1, s.z + dz * 1.1, s.yaw, power)
    turret(s.x + dx * 2.23, s.z + dz * 2.23, a, power)
    const lift = 2.23 + Math.sin(s.elevation) * 4.41
    barrel(s.x + dx * lift + Math.sin(a) * 4.41, s.z + dz * lift - Math.cos(a) * 4.41, a, power)
  }
}
