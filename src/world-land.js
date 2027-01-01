import * as THREE from 'three'
import { height, roadX } from './terrain.js'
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

function terrain(scene, noise, low, weather, maps, ao, time) {
  const road = roadTexture()
  if (low) road.anisotropy = 1
  const soil = low
    ? new THREE.MeshLambertMaterial()
    : new THREE.MeshStandardMaterial({ roughness: 0.89, metalness: 0 })
  soil.onBeforeCompile = (shader) => {
    shader.uniforms.groundNoise = { value: noise }
    shader.uniforms.groundTime = time
    shader.uniforms.terrainShade = { value: ao }
    for (const key of ['soil', 'grass', 'soilN', 'grassN'])
      shader.uniforms['tex_' + key] = { value: maps[key] }
    shader.uniforms.uWeather = weather
    shader.uniforms.roadMap = { value: road }
    shader.vertexShader =
      'varying vec3 vGround;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vGround = vec3(position.x, position.z, uv.x);',
      )
    shader.fragmentShader =
      `
      varying vec3 vGround;
      uniform sampler2D groundNoise,terrainShade;
      uniform sampler2D tex_soil,tex_grass,tex_soilN,tex_grassN;
      uniform float groundTime;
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
      float offset = vGround.z + .19*(tuft.a-.5) + .43*(field.a-.5);
      float verge = abs(offset)+.73*(fine.r-.5)+.78*(tuft.a-.5);
      float edge = smoothstep(4.93,6.45,verge);
      vec3 stones = texture2D(tex_soil,dUV).rgb;
      vec3 wear = texture2D(roadMap, vec2(offset/13.6+.5,p.y/10.)).rgb;
      vec3 earth = stones * (wear*2.22+vec3(.38,.41,.58));
      earth *= .65 + tuft.g*.26 + field.r*.41;
      float puddles=0.;
      if (uWeather == 1.) {
        puddles = smoothstep(.51,.68,tuft.b*.55+field.b*.45+fine.g*.035)*(1.-edge);
        earth = mix(earth*.48,vec3(.32,.35,.37),puddles*.54);
        pasture *= .72;
      }
      float ditch = smoothstep(4.65,5.67,verge)*(1.-edge);
      float contact = texture2D(terrainShade,vec2(p.x,-p.y)/2048.+.5).r;
      float shade = mix(.82,1.,smoothstep(.15,.55,field.a));
      diffuseColor.rgb = mix(earth, pasture, edge) * (1.-.41*ditch)*shade*contact;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 tangentN = mix(texture2D(tex_soilN,dUV).xyz,texture2D(tex_grassN,gUV).xyz,edge)*2.-1.;
        tangentN.xy *= mix(.62,.27,edge)*(1.-puddles);
        if(uWeather==1.){
          tangentN.xy += .045*puddles*(texture2D(groundNoise,p*.15+vec2(.031,.01)*groundTime).xy-.5);
        }
        normal = normalize(normal + mat3(viewMatrix)*vec3(tangentN.x,0.,tangentN.y));
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.94,.18,puddles);
      `,
        )

    // Environment lighting is intentionally bright enough to read the hull.
    // Reduce its fill on the ground behind objects that block direct sunlight.
    if (!low) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <shadowmap_pars_fragment>',
          `#include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          outgoingLight*=mix(.67,1.,getShadowMask());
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
  mesh.frustumCulled = false
  mesh.receiveShadow = !low
  mesh.renderOrder = 20
  scene.add(mesh)
  let gx, gz
  return (camera, indoors) => {
    mesh.visible = !indoors
    if (indoors) return
    const cx = Math.round(camera.position.x / 12) * 12,
      cz = Math.round(camera.position.z / 12) * 12
    if (gx === cx && gz === cz) return
    gx = cx
    gz = cz
    for (let i = 0; i <= cells; i++) {
      const z = cz + span(i),
        center = roadX(z)
      for (let j = 0; j <= cells; j++) {
        const k = i * (cells + 1) + j,
          x = cx + span(j)
        position.setXYZ(k, x, height(x, z), z)
        const dx = (height(x - 2, z) - height(x + 2, z)) * 0.25
        const dz = (height(x, z - 2) - height(x, z + 2)) * 0.25
        const m = 1 / Math.hypot(dx, 1, dz)
        normal.setXYZ(k, dx * m, m, dz * m)
        uv.setXY(k, x - center, 0)
      }
    }
    position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true
  }
}

// Camera-relative cloud dome and layered, distant hills.
function skyDome(scene, noise, lightDirection, horizon, low) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      defines: { CLOUD_DEPTH: low ? 0 : 1 },
      depthWrite: false,
      uniforms: {
        uNoise: { value: noise },
        uSun: { value: lightDirection },
        uFog: { value: horizon },
        uTime: { value: 0 },
        uWeather: { value: 0 },
      },
      vertexShader: `
      varying vec3 vSky;
      void main(){
        vSky = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
      fragmentShader: `
      uniform sampler2D uNoise;
      uniform vec3 uSun, uFog;
      uniform float uTime, uWeather;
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
        if(uWeather == 1.){
          vec3 overcast = vec3(.145,.195,.25) * (.49+cloud*.98+edge*.35);
          col = mix(uFog,overcast,smoothstep(.03,.38,h));
        } else if(uWeather == 2.){
          float west = pow(max(dot(d,normalize(vec3(-.72,.085,-.76))),0.),4.);
          vec3 sunset = mix(uFog,vec3(.014,.028,.083),smoothstep(.01,.51,h));
          sunset += vec3(.92,.24,.055)*west*exp(-abs(h-.125)*10.);
          vec2 constellation = d.xz / (h+.23) * 317.;
          float seed=texture2D(uNoise,(floor(constellation)+.5)/256.).r;
          float star=smoothstep(.988,1.,seed)*(1.-smoothstep(0.,.245,length(fract(constellation)-.5)));
          sunset += vec3(.45,.54,.79)*star*smoothstep(.14,.68,h);
          col = mix(sunset,vec3(.079,.067,.105)+vec3(.51,.135,.041)*west,density*.7);
          col += vec3(1.,.51,.22)*smoothstep(.9994,.99977,west);
        }
        float a = atan(d.z,d.x);
        float range = .092+sin(a*8.)*.025+sin(a*41.)*.006+sin(a*83.)*.003;
        range += texture2D(uNoise,vec2(a*.85,.6)).r*.007;
        float ridge = texture2D(uNoise,d.xz*.52+vec2(h*.38)).g;
        vec3 peaks = mix(uFog,vec3(.21,.26,.31),.48-ridge*.22);
        col = mix(col,peaks,1.-smoothstep(range-.002,range,h));
        range = .052+sin(a*15.)*.017+sin(a*6.)*.012+sin(a*132.)*.002;
        range += texture2D(uNoise,vec2(a*1.75,.2)).r*.01;
        col = mix(col,mix(uFog,vec3(.106,.13,.12),.51+.16*ridge),1.-smoothstep(range-.002,range,h));
        col = mix(uFog,col,smoothstep(-.012,.045,d.y));
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  )
  sky.renderOrder = 100
  scene.add(sky)
  return sky
}

export function landscape(scene, low, maps, ao) {
  const noise = noiseMap()
  const direction = new THREE.Vector3(-0.72, 0.59, -0.76).normalize()
  const sun = new THREE.DirectionalLight(0xffdfaa, 2.45)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 190 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.bias = -0.00012
  sun.shadow.normalBias = 0.018
  const ambient = new THREE.HemisphereLight(0xd6e7ff, 0xa69987, 1.65)
  scene.add(sun, sun.target, ambient)
  scene.fog = new THREE.FogExp2(0xe4ddca, low ? 0.0067 : 0.0037)
  const sky = skyDome(scene, noise, direction, scene.fog.color, low)
  const weather = sky.material.uniforms.uWeather
  const ground = terrain(scene, noise, low, weather, maps, ao, sky.material.uniforms.uTime)
  let current = 'clear'
  return (camera, dt, condition = 'clear', indoors = false) => {
    if (current !== condition) {
      current = condition
      const rain = current === 'rain',
        dusk = current === 'dusk'
      weather.value = rain ? 1 : dusk ? 2 : 0
      sun.color.setHex(rain ? 0xd4e7fc : dusk ? 0xff9858 : 0xffdfaa)
      sun.intensity = rain ? 0.61 : dusk ? 0.42 : 2.45
      ambient.color.setHex(rain ? 0xbbd1e8 : dusk ? 0x9ab4eb : 0xd6e7ff)
      ambient.intensity = rain ? 1.52 : dusk ? 0.69 : 1.65
      scene.fog.color.setHex(rain ? 0x8c9ba5 : dusk ? 0x846b74 : 0xe4ddca)
      scene.fog.density = rain ? 0.0078 : low ? 0.0067 : 0.0037
    }
    ground(camera, indoors)
    sky.position.copy(camera.position)
    sky.scale.setScalar(camera.far * 0.95)
    sky.material.uniforms.uTime.value += dt
    sun.target.position.copy(camera.position)
    sun.position.copy(camera.position).addScaledVector(direction, 91)
  }
}
