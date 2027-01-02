import * as T from 'three'
import { lightCycle, groundWater } from './sky-cycle.js'
import { roadSites } from './road-events.js'

// Nappe de brume posée dans les creux, avec une épaisseur limitée. Le calcul
// intègre la densité entre l'œil et la surface : un vallon reste blanc depuis
// la crête, et la vue se dégage en remontant. Commun à tous les profils.
// Un objet simple est partagé par référence entre les copies des uniformes.
const layer = { x: 0, y: 0, z: 1 }
for (const shader of Object.values(T.ShaderLib))
  if (shader.uniforms?.fogDensity) shader.uniforms.mist = { value: layer }

const chunk = T.ShaderChunk
chunk.fog_pars_vertex = chunk.fog_pars_vertex.replace(
  'varying float vFogDepth;',
  'varying float vFogDepth; varying float vFogHeight;',
)
chunk.fog_vertex = chunk.fog_vertex.replace(
  'vFogDepth = - mvPosition.z;',
  `vFogDepth = - mvPosition.z;
  vFogHeight = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );`,
)
chunk.fog_pars_fragment = chunk.fog_pars_fragment.replace(
  'varying float vFogDepth;',
  'varying float vFogDepth; varying float vFogHeight; uniform vec3 mist;',
)
chunk.fog_fragment = chunk.fog_fragment.replace(
  'gl_FragColor.rgb = mix(',
  `if ( mist.y > 0. ) {
    float mistEye = clamp( ( cameraPosition.y - mist.x ) / mist.z, 0., 9. );
    float mistEnd = clamp( ( vFogHeight - mist.x ) / mist.z, 0., 9. );
    float mistRise = mistEnd - mistEye;
    float mistMean = abs( mistRise ) < .002 ? exp( - mistEye ) : ( exp( - mistEye ) - exp( - mistEnd ) ) / mistRise;
    float mistPart = 1. - exp( - mist.y * vFogDepth * mistMean );
    // La nappe diffuse le ciel, un peu plus claire que la brume lointaine.
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * 1.22, mistPart * ( 1. - fogFactor ) );
  }
  gl_FragColor.rgb = mix(`,
)

const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b)
const PEAK = 0.042

// Altitude, densité et épaisseur de la nappe autour d'un point de la route.
// Dégagée près des haltes, des tirs et des arbres couchés : elle habille la
// liaison sans cacher une cible ni un obstacle.
export function hollowMist(s, terrain) {
  const { dusk, night, overcast } = lightCycle(s)
  const weather = dusk * 0.8 + night * 0.75 + overcast * 0.45 * groundWater(s)
  let low = Infinity,
    high = -Infinity
  for (let d = -240; d <= 240; d += 30) {
    const y = terrain.height(terrain.roadX(s.z + d), s.z + d)
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  // L'estuaire n'a pas de relief. Sa brume monte des canaux, basse et légère.
  const delta = terrain.id === 'delta'
  const relief = delta ? 0.55 : smooth(4, 14, high - low)
  let clear = smooth(520, 660, 820 - s.z)
  for (const p of terrain.route) clear = Math.min(clear, smooth(190, 420, Math.abs(p.z - s.z)))
  for (const p of roadSites(terrain))
    if (p.kind === 'tree' || p.kind === 'herd')
      clear = Math.min(clear, 0.25 + 0.75 * smooth(150, 300, Math.abs(p.z - s.z)))
  return { base: low + 0.4, density: PEAK * weather * relief * clear, thickness: delta ? 1.5 : 3.4 }
}

export function groundMist(scene, terrain, prefs = {}) {
  const shown = { x: 0, y: 0, z: 2.6 }
  let goal, place
  // La page peut aussi afficher le musée. La nappe ne vaut que pour ce monde.
  scene.onBeforeRender = () => Object.assign(layer, shown)
  scene.onAfterRender = () => (layer.y = 0)
  return (s, dt, indoors) => {
    const jump = !place || Math.abs(place.z - s.z) > 60
    if (jump || Math.abs(place.z - s.z) > 8 || s.time - place.time > 2 || s.time < place.time) {
      goal = hollowMist(s, terrain)
      place = { z: s.z, time: s.time }
    }
    const u = jump ? 1 : 1 - Math.exp(-dt * 0.7)
    shown.x += (goal.base - shown.x) * u
    shown.y += ((indoors || prefs.mist === false ? 0 : goal.density) - shown.y) * u
    shown.z = goal.thickness
  }
}
