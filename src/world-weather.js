import { truckPose } from './convoy.js'
import { skyBlend } from './sky-cycle.js'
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
      uniform float uTime, precipitation;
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
        strength *= precipitation;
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
  return (s, active) => {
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

function headlights(scene) {
  const rig = new THREE.Group()
  const glow = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 31)
    g.addColorStop(0, '#fffae4')
    g.addColorStop(0.28, '#ffdf9799')
    g.addColorStop(1, '#ffa35800')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const flare = new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false })
  for (const side of [-1, 1]) {
    const lamp = new THREE.SpotLight(0xffde9c, 1090, 63, 0.39, 0.68, 1.65)
    lamp.position.set(side * 1.521, 1.508, -3.18)
    lamp.target.position.set(side * 2.7, 0.1, -21)
    const bloom = new THREE.Sprite(flare)
    bloom.position.copy(lamp.position)
    bloom.scale.setScalar(0.81)
    rig.add(lamp, lamp.target, bloom)
  }
  scene.add(rig)
  return (s, active) => {
    rig.visible = active > 0
    flare.opacity = active
    for (const child of rig.children) if (child.isSpotLight) child.intensity = active * 1090
    rig.position.set(s.x, s.y, s.z)
    rig.rotation.set(s.pitch, -s.yaw, s.roll, 'YXZ')
  }
}

export function weather(scene, low, region) {
  let rain, lights
  return (s) => {
    const blend = skyBlend(s)
    if (blend.rain > 0) rain ??= shower(scene, low, region)
    if (blend.dusk > 0) lights ??= headlights(scene)
    rain?.(s, blend.rain)
    lights?.(s, blend.dusk)
  }
}
