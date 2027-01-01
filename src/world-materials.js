import * as THREE from 'three'
import { grain } from './world-art.js'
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
export function surfaces(low, terrain) {
  const loader = new THREE.TextureLoader()
  // The simulation can render its first frame before the WebP files arrive.
  // Seed the same uniforms with the average surface colour and a flat normal.
  function map(url, color) {
    // WebGL allocates immutable storage per texture size, so release the
    // placeholder if it was uploaded before the original image decoded.
    const tex = loader.load(url, (texture) => texture.dispose())
    const base = document.createElement('canvas')
    base.width = base.height = color ? 32 : 1
    const ctx = base.getContext('2d')
    ctx.fillStyle = color || '#8080ff'
    ctx.fillRect(0, 0, base.width, base.height)
    if (color) grain(ctx, 32, 32, 22)
    tex.image = base
    tex.needsUpdate = true
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.anisotropy = low ? 1 : 8
    return tex
  }
  return {
    low,
    region: terrain.id,
    soil: map(soil, '#735b3e'),
    grass: map(meadow, '#6e613e'),
    soilN: low ? null : map(soilN),
    grassN: low ? null : map(meadowN),
    concrete: map(concrete, '#34302d'),
    steel: map(steel, '#3f4c33'),
    tiles: map(tiles, '#59331c'),
    concreteN: low ? null : map(concreteN),
    steelN: low ? null : map(steelN),
    tilesN: low ? null : map(tilesN),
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
  const alpine = textures.region === 'cimes'
  const delta = textures.region === 'delta'
  material.customProgramCacheKey = () => textures.region + key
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
      vSurface = vec3(posW.y, posW.z, normalW.y);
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
        // Keep the sheltered workshop free of snow and damp stains.
        if (vSurface.y < 800.) {
          #if ${Number(alpine)}
            float cap = smoothstep(.44,.8,vSurface.z+paint*.26);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.733,.82)*(.91+.3*paint),cap*.88);
          #elif ${Number(delta)}
            float damp = 1.-smoothstep(-.8,2.4,vSurface.x+.7*paint);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.55,.49),damp);
          #endif
        }
      `,
      )
  }
  return material
}
