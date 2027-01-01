import * as THREE from 'three'
import soil from './textures/soil.webp'
import soilN from './textures/soil-normal.webp'
import meadow from './textures/meadow.webp'
import meadowN from './textures/meadow-normal.webp'
import concrete from './textures/concrete.webp'
import concreteN from './textures/concrete-normal.webp'
import steel from './textures/steel.webp'
import steelN from './textures/steel-normal.webp'
import tiles from './textures/tiles.webp'
import tilesN from './textures/tiles-normal.webp'

// One shared map per channel. Meter-based projections are done in the shader,
// so differently scaled instances do not stretch the material or clone maps.
export function surfaces(low) {
  const loader = new THREE.TextureLoader()
  function map(url, color = true) {
    const tex = loader.load(url)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.anisotropy = low ? 1 : 8
    return tex
  }
  return {
    low,
    soil: map(soil),
    grass: map(meadow),
    soilN: map(soilN, false),
    grassN: map(meadowN, false),
    concrete: map(concrete),
    steel: map(steel),
    tiles: map(tiles),
    concreteN: low ? null : map(concreteN, false),
    steelN: low ? null : map(steelN, false),
    tilesN: low ? null : map(tilesN, false),
  }
}

export function siding(textures, key) {
  const roof = key === 'tiles',
    painted = key === 'steel'
  const scale = roof ? 0.4 : painted ? 0.54 : 0.38
  const material = textures.low
    ? new THREE.MeshLambertMaterial({ map: textures[key] })
    : new THREE.MeshStandardMaterial({
        map: textures[key],
        normalMap: textures[key + 'N'],
        roughness: painted ? 0.56 : 0.87,
        metalness: painted ? 0.27 : 0.025,
        normalScale: new THREE.Vector2(0.53, 0.53),
      })
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vSurface;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      vec3 posW = (instanceMatrix * vec4(position,1.)).xyz;
      vec3 normalW = normalize(mat3(instanceMatrix)*normal);
      vec3 axis = abs(normalW);
      vec2 projected = axis.y>.7 ? posW.xz : (axis.x > axis.z ? posW.zy : posW.xy);
      vMapUv = ${roof ? 'projected.yx' : 'projected'} * ${scale};
      vSurface = vec3(posW.y, dot(axis,vec3(.12,.32,.15)),axis.y);
      #ifdef USE_NORMALMAP
        vNormalMapUv = vMapUv;
      #endif
    `,
      )
    shader.fragmentShader =
      'varying vec3 vSurface;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 base = texture2D(map,vMapUv).rgb;
        float paint = dot(base,vec3(.28,.65,.07));
        vec3 oxide = vec3(.32,.102,.049);
        float damage = smoothstep(.017,.046,base.r-base.g);
        float shade = mix(.65,1.,smoothstep(0.,1.4,vSurface.x));
        ${
          roof
            ? 'diffuseColor.rgb *= base*2.15;'
            : painted
              ? 'diffuseColor.rgb = mix(diffuseColor.rgb * clamp(paint*9.1,.29,1.51),oxide,damage*.64)*shade;'
              : 'diffuseColor.rgb *= clamp(paint*13.4,.31,1.32)*shade;'
        }
      `,
      )
  }
  return material
}
