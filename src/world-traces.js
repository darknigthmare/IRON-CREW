import * as THREE from 'three'
import { paint, rng } from './world-art.js'
import { halfGauge, Suspension } from './suspension.js'

// La texture contient quatre empreintes dans le sens de la marche.
const repeat = 4 * new Suspension().pitch

function tread(frozen) {
  const rand = rng(2728)
  const map = paint(
    128,
    128,
    (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0, '#2c170900')
      g.addColorStop(0.13, frozen ? '#4a596fab' : '#28130983')
      g.addColorStop(0.5, frozen ? '#46567291' : '#3019085e')
      g.addColorStop(0.87, frozen ? '#4a596fab' : '#28130983')
      g.addColorStop(1, '#2c170900')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 4; i++) {
        const y = i * 32
        c.fillStyle = frozen ? '#283543ac' : '#160f08ae'
        c.fillRect(9, y + 8, w - 18, 8)
        for (const x of [19, 69]) c.fillRect(x, y + 5, 39, 19)
        c.fillStyle = frozen ? '#d3e2eca4' : '#ccaf8024'
        c.fillRect(11, y + 25, w - 22, 5)
      }
      for (let i = 0; i < 550; i++) {
        c.clearRect(rand() * w, rand() * h, rand() * 6, rand() * 6)
      }
    },
    true,
  )
  map.anisotropy = 1
  return map
}

// Bounded ring of strips draped on the terrain. Each side accumulates its
// own travel, so a turn compresses the inner prints and extends the outer ones.
export function tracks(scene, low, { height, id, water }) {
  const frozen = id === 'cimes'
  const limit = low ? 200 : 508
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.Float32BufferAttribute(new Float32Array(limit * 12), 3)
  const uv = new THREE.Float32BufferAttribute(new Float32Array(limit * 8), 2)
  const born = new THREE.Float32BufferAttribute(new Float32Array(limit * 4), 1)
  const index = []
  for (let i = 0; i < limit * 4; i += 4) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
  geo.setIndex(index)
  for (const [key, attr] of [
    ['position', pos],
    ['uv', uv],
    ['born', born],
  ]) {
    attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute(key, attr)
  }
  geo.setDrawRange(0, 0)
  const time = { value: 0 }
  const mat = new THREE.MeshBasicMaterial({
    map: tread(frozen),
    transparent: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  mat.customProgramCacheKey = () => 'tracks-' + id
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNow = time
    shader.vertexShader =
      'uniform float uNow; attribute float born; varying float pressure;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      pressure=1.-smoothstep(${frozen ? '35.,58.' : id === 'delta' ? '14.,25.' : '24.,38.'},uNow-born);`,
      )
    shader.fragmentShader =
      'varying float pressure;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      diffuseColor.a*=pressure;`,
      )
  }
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  scene.add(mesh)
  let cursor = 0,
    last = null
  function strip(a, b, side, key) {
    const c = side * halfGauge
    // Décaler les deux extrémités d’un même nombre de répétitions. La phase
    // reste précise en Float32 au bout de 40 km et se renverse en reculant.
    const start = (a[key] / repeat) % 1
    const end = start + (b[key] - a[key]) / repeat
    const k = (cursor++ % limit) * 4
    for (let j = 0; j < 4; j++) {
      const anchor = j < 2 ? a : b
      const u = j % 2
      const offset = c + (u - 0.5) * 0.81
      const x = anchor.x + offset * anchor.cos,
        z = anchor.z + offset * anchor.sin
      pos.setXYZ(k + j, x, height(x, z) + 0.024, z)
      uv.setXY(k + j, u, j < 2 ? start : end)
      born.setX(k + j, time.value)
    }
  }
  return (s) => {
    if (s.time < time.value) {
      cursor = 0
      last = null
      geo.setDrawRange(0, 0)
    }
    time.value = s.time
    if ((Math.abs(s.x) < 10.3 && s.z >= 804.8 && s.z < 834.3) || water(s.x, s.z)) {
      last = null
      return
    }
    const current = {
      x: s.x,
      z: s.z,
      sin: Math.sin(s.yaw),
      cos: Math.cos(s.yaw),
      trackLeft: s.trackLeft ?? s.distance ?? 0,
      trackRight: s.trackRight ?? s.distance ?? 0,
    }
    if (last) {
      const d = Math.hypot(s.x - last.x, s.z - last.z)
      const turn = Math.hypot(current.sin - last.sin, current.cos - last.cos)
      if (d < 0.49 && turn < 0.19) return
      if (d < 8 && turn < 0.8) {
        strip(last, current, -1, 'trackLeft')
        strip(last, current, 1, 'trackRight')
        pos.needsUpdate = uv.needsUpdate = born.needsUpdate = true
        geo.setDrawRange(0, Math.min(cursor, limit) * 6)
      }
    }
    last = current
  }
}
