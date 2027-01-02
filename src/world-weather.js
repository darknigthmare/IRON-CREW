import { truckPose } from './convoy.js'
import { lightCycle } from './sky-cycle.js'
import * as THREE from 'three'
import { rng, paint } from './world-art.js'

// A field of periodic streaks, anchored in world space while the vehicle moves.
// Occlusion of both the shelter and the hull is tested in the vertex shader.
function shower(scene, low, region) {
  const snow = region.id === 'cimes'
  const rand = rng(75755)
  const count = snow ? (low ? 1350 : 3400) : low ? 1700 : 4900
  const stride = snow ? 3 : 6
  const drops = new Float32Array(count * stride)
  for (let i = 0; i < drops.length; i += stride) {
    for (let j = 0; j < 3; j++) {
      drops[i + j] = rand()
      if (!snow) drops[i + 3 + j] = drops[i + j]
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(drops, 3))
  const uniforms = {
    uTime: { value: 0 },
    uDark: { value: 0 },
    precipitation: { value: 1 },
    uTank: { value: new THREE.Vector3() },
    uHeading: { value: new THREE.Vector2() },
    uTruck: { value: new THREE.Vector3() },
    uTruckHeading: { value: new THREE.Vector2() },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    defines: { SNOW: Number(snow) },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, precipitation, uDark;
      uniform vec3 uTank;
      uniform vec2 uHeading;
      uniform vec3 uTruck;
      uniform vec2 uTruckHeading;
      varying float strength;
      void main(){
        vec3 span = vec3(32.,12.,32.);
        #if SNOW
          vec3 v = vec3(.83,-1.26-position.z*.94,.32);
        #else
          vec3 v = vec3(1.7,-9.-position.z*5.,.66);
        #endif
        vec3 p = mod(position*span + v*uTime - cameraPosition,span)-span*.5+cameraPosition;
        #if SNOW
          float phase = uTime*1.52+position.x*38.;
          p.xz+=vec2(.48*sin(phase),.38*cos(phase*.64));
        #endif
        vec3 q = p-uTank;
        vec2 local = vec2(dot(q.xz,uHeading),dot(q.xz,vec2(-uHeading.y,uHeading.x)));
        vec3 truck = p-uTruck;
        vec2 bed = vec2(dot(truck.xz,uTruckHeading),dot(truck.xz,vec2(-uTruckHeading.y,uTruckHeading.x)));
        bool dry = (abs(p.x)<10.3 && p.z>804.7 && p.z<834.3 && p.y<9.7)
          || (abs(bed.x)<1.32 && abs(bed.y)<3.32 && truck.y<3.12)
          || (abs(local.x)<2.1 && abs(local.y)<3.8 && q.y<3.75);
        float d = distance(p,cameraPosition);
        #if SNOW
          gl_PointSize=clamp((11.+11.*position.z)/max(.4,d),1.,7.);
          strength=dry?0.:smoothstep(.7,1.9,d)*(1.-smoothstep(9.,16.,d))*.82;
        #else
        float endPoint = mod(float(gl_VertexID),2.);
        strength = dry ? 0. : smoothstep(.7,1.9,d)*(1.-smoothstep(10.,16.,d))*(.04+endPoint*.48);
        p += endPoint*v*.026;
        #endif
        // À la nuit, les gouttes ne s’éclairent que dans le faisceau.
        float forward = -local.y-3.28;
        float falloff = smoothstep(0.,2.,forward)*(1.-smoothstep(8.,18.,forward));
        float width = .35+max(0.,forward)*.36;
        float lit = falloff * (1.-smoothstep(width*.55,width,abs(abs(local.x)-1.407)));
        lit *= 1.-smoothstep(1.38,1.82,q.y);
        strength *= precipitation * mix(1.,.11+lit*.92,uDark);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying float strength;
      void main(){
        #if SNOW
          gl_FragColor=vec4(.86,.95,1.,strength*(1.-smoothstep(.14,.5,length(gl_PointCoord-.5))));
        #else
          gl_FragColor = vec4(.66,.79,.92,strength);
        #endif
        #include <colorspace_fragment>
      }
    `,
  })
  const stream = snow ? new THREE.Points(geo, mat) : new THREE.LineSegments(geo, mat)
  stream.frustumCulled = false
  scene.add(stream)
  return (s, active, dark) => {
    uniforms.uDark.value = dark
    stream.visible = active > 0
    uniforms.precipitation.value = active
    uniforms.uTime.value = s.time
    const vehicle = s.dispatched || s.guide?.traffic ? truckPose(s, region) : null
    if (vehicle) {
      uniforms.uTruck.value.set(vehicle.x, region.height(vehicle.x, vehicle.z), vehicle.z)
      uniforms.uTruckHeading.value.set(Math.cos(vehicle.yaw), Math.sin(vehicle.yaw))
    } else uniforms.uTruck.value.y = -10000
    uniforms.uTank.value.set(s.x, s.y, s.z)
    uniforms.uHeading.value.set(Math.cos(s.yaw), Math.sin(s.yaw))
  }
}

// Carte photométrique procédurale, lue en espace linéaire par les deux
// projecteurs. La bande centrale porte loin. Une ellipse diffuse couvre les
// bas-côtés sans éclairer le haut des arbres comme le ferait un cône uniforme.
export function dippedBeam(x, y) {
  const horizontal = x * x
  const core = Math.exp(-horizontal * 8 - (y + 0.015) ** 2 * 81)
  const spill = Math.exp(-horizontal * 3.8 - (y + 0.15) ** 2 * 12)
  const cutoff = 1 - THREE.MathUtils.smoothstep(y, 0.055, 0.175)
  return (0.82 * core + 0.18 * spill) * cutoff
}

function beamTexture() {
  const n = 96
  const bytes = new Uint8Array(4 * n * n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const energy = Math.round(dippedBeam((2 * x + 1) / n - 1, (2 * y + 1) / n - 1) * 255)
      const i = 4 * (y * n + x)
      bytes[i] = bytes[i + 1] = bytes[i + 2] = energy
      bytes[i + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(bytes, n, n)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function headlights(scene) {
  const rig = new THREE.Group()
  rig.name = 'Éclairage routier'
  const beam = beamTexture()
  const glow = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 31)
    g.addColorStop(0, '#fffae4')
    g.addColorStop(0.18, '#ffeebdbd')
    g.addColorStop(0.36, '#ffc47742')
    g.addColorStop(1, '#ffa35800')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const flare = new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false })
  flare.addEventListener('dispose', () => beam.dispose())
  const lens = new THREE.MeshBasicMaterial({
    color: 0xffe6be,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
  const stop = lens.clone()
  stop.color.set(0xff2914)
  const lamps = []
  const glass = new THREE.CircleGeometry(0.11, 24)
  const red = new THREE.PlaneGeometry(0.214, 0.083)
  for (const side of [-1, 1]) {
    // Mesures prises dans le repère du blindage de armor.js. Placer le verre
    // sous les trois barreaux du capot, et le projecteur en avant de la cage.
    const x = side * 1.407
    const front = new THREE.Mesh(glass, lens)
    front.position.set(x, 1.47, -3.266)
    front.rotation.y = Math.PI
    const rear = new THREE.Mesh(red, stop)
    rear.position.set(side * 1.46, 1.292, 3.504)
    const lamp = new THREE.SpotLight(0xffe8c1, 0, 72, 0.46, 0.38, 2)
    lamp.position.set(x, 1.47, -3.32)
    lamp.target.position.set(x + side * 0.54, 0.11, -24)
    lamp.map = beam
    lamps.push(lamp)
    const bloom = new THREE.Sprite(flare)
    bloom.position.copy(lamp.position)
    bloom.scale.setScalar(0.89)
    rig.add(lamp, lamp.target, front, rear, bloom)
  }
  scene.add(rig)
  scene.userData.lamps = lamps
  const eye = new THREE.Vector3()
  const origin = new THREE.Vector3(0, 1.47, -3.32)
  return (s, active, camera) => {
    rig.visible = active > 0
    if (!rig.visible) return
    rig.position.set(s.x, s.y, s.z)
    rig.rotation.set(s.pitch || 0, -s.yaw, s.roll || 0, 'YXZ')
    if (camera) rig.worldToLocal(eye.copy(camera.position)).sub(origin).normalize()
    flare.opacity = active * THREE.MathUtils.smoothstep(-eye.z, 0.06, 0.93)
    lens.opacity = active * 1.95
    stop.opacity = active * (s.brake ? 1.86 : 0.64)
    const power = active * (s.mapId === 'cimes' ? 2460 : 3900)
    for (const lamp of lamps) lamp.intensity = power
  }
}

export function weather(scene, low, region) {
  let rain, lights
  return (s, camera) => {
    const blend = lightCycle(s)
    const dark = blend.night + blend.dusk * 0.71
    const power = blend.night + blend.dusk * 0.86 + blend.overcast * 0.32
    if (blend.rain > 0) rain ??= shower(scene, low, region)
    if (power > 0 && (s.engine || dark > 0)) lights ??= headlights(scene)
    rain?.(s, blend.rain, dark)
    lights?.(s, s.engine ? power : dark * 0.88, camera)
  }
}
