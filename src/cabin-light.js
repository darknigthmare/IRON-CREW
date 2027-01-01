import * as T from 'three'
import { paintSurface, quarter } from './forge.js'
import { lightCycle } from './sky-cycle.js'
import { seats } from './seats.js'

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

// Les commandes et les gants ne doivent ni recevoir la boue projetée sur
// la caisse ni être éclairés par le soleil à travers une tôle. Le changement
// de matériau reste local au poste. Les géométries et textures sont partagées.
const finishes = new Set(['Acier patiné', 'Tissu et caoutchouc', 'Laiton'])
function cabinMaterials(station) {
  const aperture = { value: 0 }
  const bounce = { value: new T.Color() }
  const coatings = new Map()
  station.traverse((part) => {
    const original = part.material
    if (!finishes.has(original?.name)) return
    if (!coatings.has(original)) {
      const covered = original.clone()
      covered.name = 'Cabine · ' + original.name
      covered.customProgramCacheKey = () => 'sheltered-station'
      covered.onBeforeCompile = (shader) => {
        shader.uniforms.aperture = aperture
        shader.uniforms.cabinBounce = bounce
        shader.fragmentShader =
          'uniform float aperture; uniform vec3 cabinBounce;\n' +
          shader.fragmentShader
            .replace(
              '#include <lights_fragment_begin>',
              T.ShaderChunk.lights_fragment_begin.replace(
                'getDirectionalLightInfo( directionalLight, directLight );',
                'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= mix(.13,.96,aperture);',
              ),
            )
            .replace(
              '#include <lights_fragment_end>',
              `#include <lights_fragment_end>
              reflectedLight.indirectDiffuse *= mix(.54,.91,aperture);
              reflectedLight.indirectSpecular *= mix(.44,.9,aperture);
              reflectedLight.indirectDiffuse += diffuseColor.rgb*cabinBounce;`,
            )
      }
      coatings.set(original, covered)
    }
    part.material = coatings.get(original)
  })
  return { aperture, bounce }
}

export function serviceLighting(root, lamp) {
  const panes = new Map()
  const consoles = []
  const stations = new Map()
  root.traverse((object) => {
    if (object.userData.ceiling) panes.set(object.userData.ceiling, object)
    if (object.userData.console) consoles.push(object.material)
    if (object.isGroup && Object.hasOwn(seats, object.name)) stations.set(object.name, cabinMaterials(object))
  })
  const shade = new T.Color()
  const repaired = new T.Color(0xffc475)
  const dim = new T.Color(0xffae6a)
  return (s, role, active) => {
    const repair = s.incident ? T.MathUtils.clamp(s.repair || 0, 0, 1) : 0
    const { dusk, night } = lightCycle(s)
    const dark = dusk * 0.65 + night
    shade.setHex(0xffdda8).lerp(dim, dark)
    if (s.incident) shade.setHex(0xff6226).lerp(repaired, repair)
    // Réduire l’éblouissement la nuit sans masquer le voyant de panne.
    const power = s.incident ? 2.9 : (s.engine ? 1.95 : 1.1) * (1 - 0.36 * dark)
    for (const pane of panes.values()) pane.material.color.copy(shade).multiplyScalar(power)
    for (const material of consoles) material.color.setScalar(1 - 0.24 * dark)
    for (const [seat, { aperture, bounce }] of stations) {
      const opening = seat === 'commander' ? s.hatch : s.access?.lids?.[seat]
      aperture.value = T.MathUtils.smoothstep(opening ?? 0, 0.04, 0.86)
      bounce.value.copy(shade).multiplyScalar(power * (lamp ? 0.027 : 0.057))
    }
    if (!lamp) return
    lamp.intensity = active ? (s.incident ? 0.292 : s.engine ? 0.203 : 0.125) * (1 - dark * 0.18) : 0
    if (!active) return
    lamp.color.copy(shade)
    const pane = panes.get(role)
    if (pane) pane.localToWorld(lamp.position.set(0, 0, 0.074))
  }
}
