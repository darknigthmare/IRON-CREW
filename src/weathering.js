import { noiseMap } from './world-art.js'
import { skyBlend, shedCover } from './sky-cycle.js'

// Coordinates stay welded to the parts as the vehicle, turret and hatch move.
// Unlike the paint, the mud line is relative to the ground under the hull.
export function weathering(tank) {
  const speckle = noiseMap()
  const origin = { value: 0 },
    exposure = { value: 0 },
    rain = { value: 0 }
  const installed = new Set()
  tank.root.traverse((object) => {
    const mat = object.material
    if (!mat || installed.has(mat)) return
    const paint = mat.name === 'Peinture du blindage'
    if (!paint && mat.name !== 'Acier patiné' && mat.name !== 'Tissu et caoutchouc') return
    installed.add(mat)
    mat.customProgramCacheKey = () => (paint ? 'wornPaint' : 'wornSteel')
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        wearNoise: { value: speckle },
        hullY: origin,
        travelWear: exposure,
        rainFilm: rain,
      })
      shader.vertexShader =
        `
        uniform float hullY;
        varying vec3 vMetal;
        varying float vHeight;
      ` +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vMetal=position;
        vec4 wearPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wearPoint=instanceMatrix*wearPoint;
          vMetal+=instanceMatrix[3].xyz;
        #endif
        vHeight=(modelMatrix*wearPoint).y-hullY;
        #include <project_vertex>
      `,
        )
      shader.fragmentShader =
        `
        uniform sampler2D wearNoise;
        uniform float rainFilm, travelWear;
        varying vec3 vMetal;
        varying float vHeight;
      ` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec2 face = vec2(vMetal.x+vMetal.z*.621,vMetal.y+vMetal.z*.38-vMetal.x*.27);
        vec4 grain = texture2D(wearNoise,face*.43);
        vec4 stain = texture2D(wearNoise,face*.071);
        vec4 clouds = texture2D(wearNoise,face*.012);
        float streak = texture2D(wearNoise,face*vec2(.33,.018)).b;
        float grit = grain.r*.46+stain.r*.31+clouds.a*.23;
        float grime = smoothstep(.47,.63,grit+streak*.073);
        float mudLine = 1.-smoothstep(.0,1.1+travelWear*.46,vHeight+.66*(.5-grit));
        float splash = clamp(mudLine*(.38+grime*.72),0.,1.);
        #ifdef WORN_COAT
          float pattern=clouds.x*.38+clouds.y*.32+stain.z*.13+texture2D(wearNoise,face*.0045).w*.35;
          float camouflage=smoothstep(.625,.654,pattern);
          float bare=smoothstep(.70,.78,grit);
          vec3 enamel=diffuseColor.rgb;
          enamel=mix(enamel,vec3(dot(enamel,vec3(.27,.58,.15))),.21)*vec3(.90,.82,.86);
          enamel*=mix(vec3(1.),vec3(.52,.56,.58),camouflage);
          enamel*=.82+clouds.g*.32+grain.a*.17;
          enamel=mix(enamel,vec3(.13,.092,.057),bare*.74);
          diffuseColor.rgb=enamel;
        #endif
        vec3 earth=vec3(.127,.083,.045)*(.4+stain.a+grain.b*.6)*mix(1.,.51,rainFilm);
        diffuseColor.rgb=mix(diffuseColor.rgb,earth,clamp(splash*.7+grime*.08*travelWear,0.,.85));
        diffuseColor.rgb*=1.-rainFilm*.16*(.6+grit);
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.1*grime+.2*splash-.22*rainFilm,.22,.98);
      `,
          )
      if (paint) shader.fragmentShader = '#define WORN_COAT\n' + shader.fragmentShader
    }
  })
  return {
    update(s) {
      origin.value = s.y
      rain.value = s.mapId === 'cimes' ? 0 : skyBlend(s).rain * (1 - shedCover(s.x, s.z))
      exposure.value = Math.min(1, s.distance / 1200)
    },
    dispose() {
      speckle.dispose()
    },
  }
}
