import { skyBlend } from './sky-cycle.js'
import * as THREE from 'three'
import { distantTerrain, alpineSky, estuarySky } from './world-horizon.js'
import { estuary } from './world-waters.js'
import { noiseMap, paint, grain, rng } from './world-art.js'

function roadTexture() {
  return paint(
    512,
    512,
    (c, w, h) => {
      const rand = rng(942)
      c.fillStyle = '#aa8e66'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 8000; i++) {
        const x = rand() * w,
          y = rand() * h,
          r = rand() ** 3 * 6 + 0.4
        c.fillStyle = i % 2 ? '#40352840' : '#f8dbab44'
        c.fillRect(x, y, r, r * 0.75)
      }
      for (const x of [70, 197, 315, 442]) {
        const grad = c.createLinearGradient(x - 30, 0, x + 30, 0)
        grad.addColorStop(0, '#1c130800')
        grad.addColorStop(0.52, '#37241390')
        grad.addColorStop(1, '#1c130800')
        c.fillStyle = grad
        c.fillRect(x - 30, 0, 60, h)
        for (let y = 0; y < h; y += 8) {
          c.fillStyle = '#31231758'
          c.fillRect(x - 14, y, 28, 2.4)
          c.fillStyle = '#f5e1b032'
          c.fillRect(x - 14, y + 3, 28, 1)
        }
      }
      grain(c, w, h, 34)
    },
    true,
  )
}

function terrain(scene, noise, low, weather, maps, ao, time, direction, region) {
  const { id, height, roadX, alternateX, roadScale, waterLevel } = region
  const alpine = id === 'cimes',
    delta = id === 'delta'
  const road = roadTexture()
  if (low) road.anisotropy = 1
  const soil = low
    ? new THREE.MeshLambertMaterial()
    : new THREE.MeshStandardMaterial({ roughness: 0.89, metalness: 0 })
  soil.customProgramCacheKey = () => 'terrain-' + id
  soil.defines = { ...soil.defines, SNOW: Number(alpine), MARSH: Number(delta), BUMP: Number(!low) }
  soil.addEventListener('dispose', () => {
    for (const texture of [ao, road, maps.soil, maps.grass, maps.soilN, maps.grassN]) texture?.dispose()
  })
  soil.onBeforeCompile = (shader) => {
    shader.uniforms.groundNoise = { value: noise }
    shader.uniforms.groundTime = time
    shader.uniforms.terrainShade = { value: ao }
    shader.uniforms.shadeOrigin = { value: ao.userData.origin }
    for (const key of ['soil', 'grass', 'soilN', 'grassN'])
      shader.uniforms['tex_' + key] = { value: maps[key] }
    shader.uniforms.uWeather = weather
    shader.uniforms.waterLevel = { value: waterLevel ?? 0 }
    shader.uniforms.roadMap = { value: road }
    shader.vertexShader =
      'varying vec4 vGround; varying vec2 vSlope;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vGround = vec4(position.xz, uv); vSlope = vec2(position.y, normal.y);',
      )
    shader.fragmentShader =
      `
      varying vec4 vGround; varying vec2 vSlope;
      uniform sampler2D groundNoise,terrainShade;
      uniform vec2 shadeOrigin;
      uniform sampler2D tex_soil,tex_grass,tex_soilN,tex_grassN;
      uniform float groundTime, waterLevel;
      uniform float uWeather;
      uniform sampler2D roadMap;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      vec2 p = vGround.xy;
      vec4 field = texture2D(groundNoise, p/3692.);
      vec4 tuft = texture2D(groundNoise, p/230.);
      vec4 fine = texture2D(groundNoise, p/22.);
      vec2 lots = floor((p + 43.) / vec2(116.,84.));
      float harvest = texture2D(groundNoise,(lots+.5)/256.).b;
      float crop = smoothstep(.35,1.15, harvest*.59+field.g*.7+tuft.b*.38);
      vec2 gUV = p/4.2 + (field.rg-.5)*.51;
      vec2 dUV = p/2.95 + (field.ba-.5)*.46;
      vec3 meadow = texture2D(tex_grass,gUV).rgb;
      vec3 pasture = meadow*mix(vec3(.58,1.2,.72),vec3(1.33,1.71,.89),crop);
      pasture *= .58 + tuft.r*.46 + fine.r*.24 + field.b*.28 + sin((p.x+.12*p.y)*2.)*.04;
      // Two independent signed offsets keep the verge intact between forks.
      float lane = abs(vGround.z) < abs(vGround.w) ? vGround.z : vGround.w;
      float offset = lane + .19*(tuft.a-.5) + .43*(field.a-.5);
      float verge = abs(offset)+.73*(fine.r-.5)+.78*(tuft.a-.5);
      float edge = smoothstep(4.93,6.45,verge);
      vec3 stones = texture2D(tex_soil,dUV).rgb;
      vec3 wear = texture2D(roadMap, vec2(offset/13.6+.5,p.y/10.)).rgb;
      vec3 earth = stones * (wear*2.22+vec3(.38,.41,.58));
      earth *= .65 + tuft.g*.26 + field.r*.41;
      float puddles=0.;
      #if SNOW
        // Une projection verticale donne du grain aux falaises presque
        // verticales là où les UV du sol se trouvent étirés.
        vec2 face = vec2(dot(p,vec2(.73,.65)),vSlope.x+dot(p,vec2(.145,.097)));
        vec4 bed = texture2D(groundNoise,face/vec2(5260.,1380.));
        vec4 slate = texture2D(groundNoise,(face+1.65*(bed.rg-.5))/vec2(940.,240.));
        float shelf = .53*bed.r + .26*slate.g + .21*field.a;
        float ice = clamp(.31+fine.b*.2+tuft.g*.54, .23, .95);
        vec3 snow = mix(vec3(.33,.426,.524),vec3(.85,.902,.98),ice);
        float deposit = smoothstep(.67,.96,vSlope.y + .14*(tuft.b-.5) + .12*(fine.r-.5)
                          + .48*(shelf-.5) + .22*(slate.b-.5));
        vec3 rock = stones*vec3(.52,.67,.91);
        vec3 cliff = mix(vec3(.027,.032,.044),vec3(.28,.296,.302),shelf*shelf);
        cliff *= .43 + .64*slate.r + .42*bed.g + .32*(tuft.b-.5);
        // Quelques congères de neige sur les ressauts de la roche.
        vec3 crag = mix(cliff,rock,smoothstep(.58,.85,vSlope.y));
        pasture = mix(crag,snow,max(deposit,.45*smoothstep(.64,.8,shelf)));

        float packed = smoothstep(.1,.45,wear.r + .27*(tuft.a-.45)+.17*(fine.r-.48));
        earth = mix(rock*1.35,snow*.82,.28+.62*packed);
        puddles = (1.-edge)*(.11+.45*(1.-packed));
        if(uWeather==1.) earth=mix(earth,snow,.24);
      #elif MARSH
        float wet = 1.-smoothstep(.15,2.1, vSlope.x-waterLevel+.28*(tuft.b-.5));
        vec3 silt = stones*vec3(.62,.68,.75);
        vec3 reed = meadow*mix(vec3(.39,.73,.68),vec3(1.13,1.14,.66),tuft.g);
        pasture=mix(reed,silt,clamp(wet*1.45+.32*fine.r,0.,1.));
        earth=mix(earth*vec3(.59,.65,.76),silt,.44);
        puddles = max(wet*.8, (1.-edge)*.6*smoothstep(.44,.8,tuft.b));
      #else
        // Fossés, bandes fauchées et prés encadrés par les haies existantes.
        vec2 plot = fract((p + 43.) / vec2(116.,84.));
        vec2 border = min(plot,1.-plot)*vec2(116.,84.);
        float cultivated = smoothstep(.22,.74,harvest)*smoothstep(.87,.98,vSlope.y);
        float row = mix(p.x,p.y,step(.6,harvest))+.32*(field.b-.5);
        float raking = sin(row*1.17)*.09 + sin(row*.58)*.07;
        pasture *= mix(vec3(1.),vec3(1.3,1.08,.94)+raking,cultivated);
        pasture *= .64+.36*smoothstep(.45,2.4,min(border.x,border.y)+tuft.r);
      #endif
      if (uWeather == 1.) {
       #if !SNOW
        puddles = max(puddles,smoothstep(.51,.68,tuft.b*.55+field.b*.45+fine.g*.035)*(1.-edge));
        earth = mix(earth*.48,vec3(.32,.35,.37),puddles*.54);
        pasture *= .72;
        #endif
      }
      float ditch = smoothstep(4.65,5.67,verge)*(1.-edge);
      float contact = texture2D(terrainShade,(p-shadeOrigin)/1024.+.5).r;
      contact = mix(contact,1.,smoothstep(300.,420.,distance(p,cameraPosition.xz)));
      float shade = mix(.82,1.,smoothstep(.15,.55,field.a));
      diffuseColor.rgb = mix(earth, pasture, edge) * (1.-.41*ditch)*shade*contact;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #if BUMP
        vec3 tangentN = mix(texture2D(tex_soilN,dUV).xyz,texture2D(tex_grassN,gUV).xyz,edge)*2.-1.;
        tangentN.xy *= mix(.62,.27,edge)*(1.-puddles);
        if(uWeather==1. && SNOW==0){
          tangentN.xy += .045*puddles*(texture2D(groundNoise,p*.15+vec2(.031,.01)*groundTime).xy-.5);
        }
        normal = normalize(normal + mat3(viewMatrix)*vec3(tangentN.x,0.,tangentN.y));
        #endif
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.94,.18,puddles);
      `,
        )

    // Un prélèvement directionnel sert aussi à l'occlusion du ciel. Effacer
    // les ombres sur les bords de la projection évite une coupure carrée
    // lors du franchissement d'un bosquet, surtout en vue aérienne.
    if (!low) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <shadowmap_pars_fragment>',
          `#include <shadowmap_pars_fragment>
        float groundLight = 1.;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          float groundShadow(sampler2D atlas,vec2 size,float strength,float bias,float radius,vec4 coord) {
            vec2 rim=abs(coord.xy/coord.w-.5);
            float fade = 1.-smoothstep(.34,.495,max(rim.x,rim.y));
            groundLight = getShadow(atlas,size,strength*fade,bias,radius,coord);
            return groundLight;
          }
        #endif`,
        )
        .replace(
          '#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(
            'getShadow( directionalShadowMap',
            'groundShadow( directionalShadowMap',
          ),
        )
        .replace(
          '#include <opaque_fragment>',
          `
          outgoingLight*=mix(.67,1.,groundLight);
          #include <opaque_fragment>`,
        )
    }
  }
  // A single continuous, non-uniform grid: samples every 3 m in the
  // foreground, then 6/12/24/48 m out to the horizon. Refresh only on crossing
  // a 12 m boundary; overlapping samples still use the same height field.
  const cells = low ? 52 : 100
  const grid = new THREE.PlaneGeometry(1, 1, cells, cells).rotateX(-Math.PI / 2)
  const { position, normal, uv } = grid.attributes
  const offsets = [0]
  for (let i = 1; i <= cells / 2; i++) {
    const m = i / (cells / 2)
    offsets.push(
      offsets[i - 1] + (low ? 6 : 3) * (m <= 0.32 ? 1 : m <= 0.56 ? 2 : m <= 0.76 ? 4 : m <= 0.92 ? 8 : 16),
    )
  }
  const span = (i) => offsets[Math.abs(i - cells / 2)] * Math.sign(i - cells / 2)
  const mesh = new THREE.Mesh(grid, soil)
  mesh.name = 'Terrain ' + id
  const water = delta ? estuary(scene, grid, waterLevel, noise, direction, time, weather) : null
  mesh.frustumCulled = false
  mesh.receiveShadow = !low
  mesh.renderOrder = 20
  scene.add(mesh)
  let gx,
    gz,
    flooded = false
  return (camera, indoors) => {
    mesh.visible = !indoors
    water?.(!indoors && flooded)
    if (indoors) return
    const cx = Math.round(camera.position.x / 12) * 12,
      cz = Math.round(camera.position.z / 12) * 12
    if (gx === cx && gz === cz) return
    gx = cx
    gz = cz
    flooded = false
    for (let i = 0; i <= cells; i++) {
      const z = cz + span(i),
        center = roadX(z),
        alternate = alternateX(z),
        mainWidth = roadScale(z),
        otherWidth = roadScale(z, true)
      for (let j = 0; j <= cells; j++) {
        const k = i * (cells + 1) + j,
          x = cx + span(j)
        const y = height(x, z, center, alternate)
        if (delta && y < waterLevel) flooded = true
        position.setXYZ(k, x, y, z)
        uv.setXY(k, (x - center) / mainWidth, (x - alternate) / otherWidth)
      }
    }
    water?.(flooded)
    // Each height is evaluated once. Derive centred differences from the
    // adjacent vertices, accounting for the changing cell size at each ring.
    const stride = cells + 1
    for (let i = 0; i <= cells; i++) {
      for (let j = 0; j <= cells; j++) {
        const k = i * stride + j
        const l = j ? k - 1 : k,
          r = j < cells ? k + 1 : k
        const a = i ? k - stride : k,
          b = i < cells ? k + stride : k
        const dx = (position.getY(l) - position.getY(r)) / (position.getX(r) - position.getX(l))
        const dz = (position.getY(a) - position.getY(b)) / (position.getZ(b) - position.getZ(a))
        const m = 1 / Math.sqrt(dx * dx + dz * dz + 1)
        normal.setXYZ(k, dx * m, m, dz * m)
      }
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true
  }
}

// Camera-relative cloud dome and layered, distant hills.
function skyDome(scene, noise, lightDirection, horizon, low, id) {
  const background = distantTerrain(id)
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      defines: { CLOUD_DEPTH: low ? 0 : 1 },
      depthWrite: false,
      uniforms: {
        uNoise: { value: noise },
        uHorizon: { value: background },
        uSun: { value: lightDirection },
        uFog: { value: horizon },
        uTime: { value: 0 },
        uWeather: { value: 0 },
        uRain: { value: 0 },
        uDusk: { value: 0 },
      },
      vertexShader: `
      varying vec3 vSky;
      void main(){
        vSky = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
      fragmentShader: `
      uniform sampler2D uNoise, uHorizon;
      uniform vec3 uSun, uFog;
      uniform float uTime, uWeather, uRain, uDusk;
      varying vec3 vSky;
      float fbm(vec2 uv) {
        return texture2D(uNoise,uv).r*.52
             + texture2D(uNoise,uv*2.15).g*.27
             + texture2D(uNoise,uv*4.4).b*.135
             + texture2D(uNoise,uv*9.5).a*.075;
      }
      void main(){
        vec3 d = normalize(vSky);
        float h = max(0., d.y);
        float s = max(dot(d,uSun),0.);
        vec3 air = mix(uFog, vec3(.095,.255,.465), pow(smoothstep(.0,.68,h),.46));
        vec3 warm = vec3(1.,.61,.3);
        air += warm*(pow(s,7.)*.48+pow(s,110.)*.8);
        // Angular projection onto a drifting deck. Camera translation gives
        // nearby cloud banks more parallax than the high cirrus layer.
        vec2 uv = d.xz*.012/(h+.025) + cameraPosition.xz*.000013 + vec2(uTime*.00016,0.);
        float cloud = fbm(uv);
        float edge = fbm(uv+uSun.xz*.0005);
        #if CLOUD_DEPTH
          vec2 upper = d.xz*vec2(.024,.012)/(h+.02) + cameraPosition.xz*.000005 - vec2(uTime*.000043,.01);
          float cirrus = smoothstep(.49,.81,fbm(upper));
          air = mix(air,vec3(.86,.91,.94),cirrus*.29*smoothstep(.04,.54,h));
          vec2 flow = texture2D(uNoise,uv*.48).gb-.5;
          float lower = fbm(uv*1.14 + flow*.003 + vec2(.003,uTime*.000035));
          cloud = mix(cloud,lower,.28);
          edge = mix(edge,lower,.39);
        #endif
        vec3 vapor = mix(vec3(.39,.455,.54),vec3(1.05,.96,.8),clamp(.65-(edge-cloud)*6.,.12,1.));
        vapor += pow(s,5.)*warm*.44;
        vapor *= 1.07-.31*smoothstep(.56,.81,cloud);
        vapor += warm*pow(s,9.)*(1.-smoothstep(.01,.07,abs(cloud-.47)))*.24;
        float density = smoothstep(.42,.68,cloud)*smoothstep(.01,.18,h);
        vec3 col = mix(air,vapor,density);
        col += (1.0-.72*density)*warm*(pow(s,480.)*1.6+smoothstep(.9996,.9998,s)*8.);
        if(uRain > 0.){
          vec3 overcast = vec3(.145,.195,.25) * (.49+cloud*.98+edge*.35);
          col = mix(col, mix(uFog,overcast,smoothstep(.03,.38,h)),uRain);
        }
        if(uDusk > 0.){
          float west = pow(max(dot(d,normalize(vec3(-.72,.085,-.76))),0.),4.);
          vec3 sunset = mix(uFog,vec3(.014,.028,.083),smoothstep(.01,.51,h));
          sunset += vec3(.92,.24,.055)*west*exp(-abs(h-.125)*10.);
          vec2 constellation = d.xz / (h+.23) * 317.;
          float seed=texture2D(uNoise,(floor(constellation)+.5)/256.).r;
          float star=smoothstep(.988,1.,seed)*(1.-smoothstep(0.,.245,length(fract(constellation)-.5)));
          sunset += vec3(.45,.54,.79)*star*smoothstep(.14,.68,h);
          col = mix(col, mix(sunset,vec3(.079,.067,.105)+vec3(.51,.135,.041)*west,density*.7),uDusk);
          col += uDusk*vec3(1.,.51,.22)*smoothstep(.9994,.99977,west);
        }
        float a = atan(d.z,d.x);
        ${
          id === 'cimes'
            ? alpineSky
            : id === 'delta'
              ? estuarySky
              : `
        float range = .092+sin(a*8.)*.025+sin(a*41.)*.006+sin(a*83.)*.003;
        range += texture2D(uNoise,vec2(a*.85,.6)).r*.007;
        float ridge = texture2D(uNoise,d.xz*.52+vec2(h*.38)).g;
        vec3 peaks = mix(uFog,vec3(.21,.26,.31),.48-ridge*.22);
        col = mix(col,peaks,1.-smoothstep(range-.002,range,h));
        range = .052+sin(a*15.)*.017+sin(a*6.)*.012+sin(a*132.)*.002;
        range += texture2D(uNoise,vec2(a*1.75,.2)).r*.01;
        col = mix(col,mix(uFog,vec3(.106,.13,.12),.51+.16*ridge),1.-smoothstep(range-.002,range,h));
        `
        }
        col = mix(uFog,col,smoothstep(-.012,.045,d.y));
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  )
  sky.material.addEventListener('dispose', () => {
    noise.dispose()
    background?.dispose()
  })
  sky.renderOrder = 100
  scene.add(sky)
  return sky
}

export function landscape(scene, low, maps, ao, region) {
  const alpine = region.id === 'cimes',
    delta = region.id === 'delta'
  const noise = noiseMap()
  const direction = new THREE.Vector3(-0.72, alpine ? 0.74 : delta ? 0.46 : 0.59, -0.76).normalize()
  const sun = new THREE.DirectionalLight(0xffdfaa, 2.45)
  sun.castShadow = true
  const shadow = sun.shadow.camera
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.bias = -0.00012
  sun.shadow.normalBias = 0.018
  const ambient = new THREE.HemisphereLight(0xd6e7ff, 0xa69987, 1.65)
  scene.add(sun, sun.target, ambient)
  scene.fog = new THREE.FogExp2(0xe4ddca, low ? 0.0067 : 0.0037)
  const sky = skyDome(scene, noise, direction, scene.fog.color, low, region.id)
  const weather = sky.material.uniforms.uWeather
  const ground = terrain(scene, noise, low, weather, maps, ao, sky.material.uniforms.uTime, direction, region)
  const palette = (day, rain, dusk) => [day, rain, dusk].map((n) => new THREE.Color(n))
  const sunlight = palette(alpine ? 0xfff1d8 : delta ? 0xffdaa1 : 0xffdfaa, 0xd4e7fc, 0xff9858)
  const skylight = palette(alpine ? 0xb9d7fe : delta ? 0xbfdbdc : 0xd6e7ff, 0xbbd1e8, 0x9ab4eb)
  const mist = palette(alpine ? 0xc3d6e8 : delta ? 0xc6cab9 : 0xe4ddca, 0x8c9ba5, 0x846b74)
  const { uRain, uDusk } = sky.material.uniforms
  uRain.value = -1
  return (camera, dt, condition = 'clear', indoors = false, vehicle = camera.position) => {
    const { rain, dusk } = skyBlend(vehicle, condition)
    if (rain !== uRain.value || dusk !== uDusk.value) {
      const day = 1 - rain - dusk
      const color = (output, [clear, wet, night]) =>
        output.setRGB(
          clear.r * day + wet.r * rain + night.r * dusk,
          clear.g * day + wet.g * rain + night.g * dusk,
          clear.b * day + wet.b * rain + night.b * dusk,
        )
      uRain.value = rain
      uDusk.value = dusk
      weather.value = rain > 0.5 ? 1 : dusk > 0.5 ? 2 : 0
      color(sun.color, sunlight)
      sun.intensity = day * (alpine ? 1.87 : 2.45) + rain * 0.61 + dusk * 0.42
      color(ambient.color, skylight)
      ambient.intensity = day * 1.65 + rain * 1.52 + dusk * 0.69
      color(scene.fog.color, mist)
      scene.fog.density =
        rain * (alpine ? 0.009 : 0.0078) + (1 - rain) * (low ? 0.0067 : delta ? 0.0048 : 0.0037)
    }
    ground(camera, indoors)
    sky.position.copy(camera.position)
    sky.scale.setScalar(camera.far * 0.95)
    sky.material.uniforms.uTime.value += dt
    // A wide orbit can put the subject outside the cockpit's shadow map.
    // Keep the original texel density at the stations, widening only for
    // remote views and extending the light's depth range for grazing angles.
    const aerial = camera.position.distanceToSquared(vehicle) > 25 ** 2
    const radius = aerial ? 75 : 36
    if (shadow.right !== radius) {
      Object.assign(shadow, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        near: 1,
        far: aerial ? 430 : 190,
      })
      shadow.updateProjectionMatrix()
    }
    sun.target.position.copy(aerial ? vehicle : camera.position)
    sun.position.copy(sun.target.position).addScaledVector(direction, aerial ? 215 : 91)
  }
}
