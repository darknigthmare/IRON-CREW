import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Linear HDR until the final pass. Use the actual camera projection for
// near-cockpit contact shadows, including the gunner's narrow field of view.
function finishPass() {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const uniforms = {
    tDiffuse: { value: target.texture },
    depthSampler: { value: target.depthTexture },
    inverseProjection: { value: new T.Matrix4() },
    resolution: { value: new T.Vector2() },
    exposure: { value: 1 },
  }
  const frag =
    FXAAShader.fragmentShader.split('void main()')[0] +
    `
    uniform sampler2D depthSampler;
    uniform mat4 inverseProjection;
    uniform float exposure;
    vec3 positionAt(vec2 uv) {
      float d = texture2D(depthSampler,uv).r;
      vec4 v = inverseProjection * vec4(uv*2.-1.,d*2.-1.,1.);
      return v.xyz/v.w;
    }

    // Horizon estimated from a spiral of nearby depth samples. The radius
    // grows with distance until it reaches the size of a road wheel.
    float contact(vec3 p) {
      if(p.z < -55.)return 1.;
      vec3 n=normalize(cross(dFdx(p),dFdy(p)));
      float radius=clamp(-p.z*.14,.065,.66);
      float pr=clamp(radius/(-p.z*inverseProjection[1][1]*2.),resolution.y*3.,.12);
      float r=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      float occ=0.;
      for(int i=0;i<14;i++){
        float f=(float(i)+.5)/14.;
        float a=float(i)*2.39996+r*1.94;
        vec2 disk=vec2(cos(a),sin(a))*pr*f*f;
        disk.x*=resolution.x/resolution.y;
        vec3 delta=positionAt(vUv+disk)-p;
        float len=max(.00001,length(delta));
        float angle=dot(n,delta)/len;
        occ += max(0.,angle-.09)*(1.-smoothstep(.0,radius,len))*smoothstep(.001,.004,len/radius);
      }
      return 1.-min(.46,occ*.175)*(1.-smoothstep(27.,55.,-p.z));
    }

    void main() {
      vec3 point=positionAt(vUv);
      vec3 rgb=ApplyFXAA(tDiffuse,resolution,vUv).rgb*contact(point);
      vec3 glare=vec3(0.);
      for(int i=0;i<8;i++){
        float a=2.4*float(i);
        vec2 offset=vec2(cos(a),sin(a))*resolution*(float(i)*1.5+1.);
        vec3 c=texture2D(tDiffuse,vUv+offset).rgb;
        glare+=clamp(c-1.,0.,4.);
      }
      rgb=max(vec3(.0),(rgb+glare*.012)*exposure);
      // Soft highlight shoulder that leaves the instrument blacks legible.
      float peak=max(max(rgb.r,rgb.g),rgb.b);
      if(peak>.64){
        float rolled=.64+.36*(1.-exp(-2.78*(peak-.64)));
        rgb*=rolled/peak;
        rgb=mix(rgb,vec3(rolled),.38*smoothstep(.72,3.,peak));
      }
      float y=dot(rgb,vec3(.2126,.7152,.0722));
      rgb=mix(vec3(y),rgb,1.03);
      rgb*=mix(.81,1.105,smoothstep(.04,.31,y));
      rgb*=mix(vec3(.958,.996,1.04),vec3(1.02,1.0,.96),smoothstep(.02,.58,y));
      gl_FragColor=vec4(max(vec3(.0),rgb),1.);
      #include <colorspace_fragment>
    }`
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: frag,
    depthWrite: false,
    depthTest: false,
  })
  const screen = new FullScreenQuad(material)
  return {
    render(renderer, scene, camera, exposure) {
      const { width, height } = renderer.domElement
      target.setSize(width, height)
      uniforms.resolution.value.set(1 / width, 1 / height)
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
      uniforms.exposure.value = exposure
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      screen.render(renderer)
    },
    dispose() {
      screen.dispose()
      material.dispose()
      target.dispose()
    },
  }
}

export function pipeline(renderer, scene, camera, { low, cinematic }) {
  const halfFloat = renderer.extensions.has('EXT_color_buffer_float')
  const film = cinematic && halfFloat ? finishPass() : null
  let probe
  function reflect() {
    if (low || !halfFloat) return
    const model = new RoomEnvironment()
    const generator = new T.PMREMGenerator(renderer)
    probe = generator.fromScene(model, 0.035, 0.1, 100, { size: 128 })
    scene.environment = probe.texture
    generator.dispose()
    model.dispose()
  }
  reflect()
  return {
    render(s) {
      const inShed =
        Math.max(0, Math.min(1, (s.z - 800) / 10)) * Math.max(0, Math.min(1, (12 - Math.abs(s.x)) / 2))
      const light = s.weather === 'dusk' ? 0.16 : s.weather === 'rain' ? 0.33 : 0.47
      scene.environmentIntensity = T.MathUtils.lerp(light, 0.29, inShed)
      if (film) film.render(renderer, scene, camera, 1.04 + inShed * 0.075)
      else renderer.render(scene, camera)
    },
    restore() {
      probe?.dispose()
      reflect()
    },
    dispose() {
      film?.dispose()
      probe?.dispose()
    },
    name: film ? 'HDR · AO · FXAA' : low ? 'Économie' : 'Standard',
  }
}
