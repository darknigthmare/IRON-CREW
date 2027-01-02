import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { photometry, metering } from './photometry.js'
import { lightCycle, shedCover } from './sky-cycle.js'
import { depthChunk, lightTransport, transportTier } from './light-transport.js'

// Linear HDR until the final pass. Use the actual camera projection for
// near-cockpit contact shadows, including the gunner's narrow field of view.
function finishPass() {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const meter = photometry(target.texture)
  const transport = lightTransport(target)
  const uniforms = {
    tDiffuse: { value: target.texture },
    depthSampler: { value: target.depthTexture },
    inverseProjection: { value: new T.Matrix4() },
    resolution: { value: new T.Vector2() },
    exposure: { value: 1 },
    eye: { value: null },
    glow: { value: meter.glow },
    samples: { value: 14 },
    bounce: { value: null },
    air: { value: null },
    projection: { value: new T.Matrix4() },
    planes: { value: new T.Vector2() },
    advanced: { value: 0 },
  }
  const frag =
    FXAAShader.fragmentShader.split('void main()')[0] +
    `
    uniform sampler2D eye, glow, bounce, air;
    uniform int samples;
    uniform mat4 projection;
    uniform float exposure, advanced;
    ` +
    depthChunk +
    `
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
        if(i>=samples)break;
        float f=(float(i)+.5)/float(samples);
        float a=float(i)*2.39996+r*1.94;
        vec2 disk=vec2(cos(a),sin(a))*pr*f*f;
        disk.x*=resolution.x/resolution.y;
        vec3 delta=positionAt(vUv+disk)-p;
        float len=max(.00001,length(delta));
        float angle=dot(n,delta)/len;
        occ += max(0.,angle-.09)*(1.-smoothstep(.0,radius,len))*smoothstep(.001,.004,len/radius);
      }
      return 1.-min(.46,occ*2.45/float(samples))*(1.-smoothstep(27.,55.,-p.z));
    }

    // Agrandissement guidé par la profondeur. Neuf voisins effacent aussi le
    // grain restant des rayons sans déborder sur une silhouette.
    void upscale(float z, out vec3 light, out vec3 haze) {
      vec2 texel=1./vec2(textureSize(bounce,0));
      light=haze=vec3(0.);
      float total=0.,airy=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 o=vec2(float(x),float(y));
        vec4 b=texture2D(bounce,vUv+o*texel*1.5);
        float k=exp(-dot(o,o)*.42);
        float w=k*(.0001+exp(-abs(b.a-z)/(.012*z+.006)));
        float v=k*(.03+exp(-abs(b.a-z)/(.2*z+.05)));
        light+=b.rgb*w;
        haze+=texture2D(air,vUv+o*texel*1.5).rgb*v;
        total+=w;
        airy+=v;
      }
      light/=total;
      haze/=airy;
    }

    // Le sol et l'eau écrivent leur part miroir dans l'alpha du tampon HDR.
    // Sans surface trouvée, le reflet du ciel déjà peint par la matière reste.
    vec3 mirror(vec3 rgb, vec3 p, float wet) {
      vec3 n=normalAt(vUv,p,resolution);
      vec3 dir=reflect(normalize(p),n);
      float fresnel=.1+.9*pow(1.-clamp(dot(n,-normalize(p)),0.,1.),4.);
      float jitter=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      float span=clamp(-p.z*1.6,4.,70.),before=0.;
      vec3 origin=p+n*max(.01,-p.z*.003);
      for(int i=0;i<26;i++){
        float f=(float(i)+.4+.6*jitter)/26.;
        float t=span*f*f;
        vec3 q=origin+dir*t;
        if(q.z>-planes.x)break;
        vec4 clip=projection*vec4(q,1.);
        vec2 uv=clip.xy/clip.w*.5+.5;
        if(min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y))<=0.)break;
        float gap=-q.z-viewDepth(uv);
        if(gap>0.){
          if(gap>.35+(t-before)*1.6){before=t;continue;}
          float a=before,b=t;
          for(int k=0;k<5;k++){
            float m=.5*(a+b);
            vec4 c=projection*vec4(origin+dir*m,1.);
            uv=c.xy/c.w*.5+.5;
            if(-(origin+dir*m).z>viewDepth(uv))b=m;else a=m;
          }
          vec2 rim=min(uv,1.-uv);
          float fade=smoothstep(0.,.09,min(rim.x,rim.y))*(1.-smoothstep(.72,1.,f));
          vec3 seen=min(texture2D(tDiffuse,uv).rgb,vec3(6.));
          return mix(rgb,seen,clamp(wet*fresnel*1.9,0.,.9)*fade);
        }
        before=t;
      }
      return rgb;
    }

    void main() {
      vec3 point=positionAt(vUv);
      vec3 rgb=ApplyFXAA(tDiffuse,resolution,vUv).rgb;
      if(advanced>0.){
        float wet=1.-texture2D(tDiffuse,vUv).a;
        if(wet>.02)rgb=mirror(rgb,point,wet);
      }
      rgb*=contact(point);
      if(advanced>0.){
        vec3 light,haze;
        upscale(-point.z,light,haze);
        // L'albédo n'est pas conservé. Sa teinte vient de la couleur finale.
        float top=max(max(rgb.r,rgb.g),rgb.b);
        vec3 tint=rgb/(top+.03)*mix(.16,.5,smoothstep(.0,.5,top));
        rgb+=light*tint*1.25+haze;
      }
      float gain = exp2(texture2D(eye, vec2(.5)).r) * exposure;
      float level = max(0., log2(1. / (resolution.y * 810.)));
      vec3 glare = .55 * textureLod(glow, vUv, level + .6).rgb
                 + .30 * textureLod(glow, vUv, level + 1.8).rgb
                 + .15 * textureLod(glow, vUv, level + 3.2).rgb;
      rgb=max(vec3(.0),(rgb+glare*.30)*gain);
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
    render(renderer, scene, camera, exposure, s, role, view, dt, scale, enabled) {
      const { width, height } = renderer.domElement
      target.setSize(width, height)
      uniforms.resolution.value.set(1 / width, 1 / height)
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
      const profile = metering(s, role, view)
      uniforms.exposure.value = exposure * profile.gain
      uniforms.samples.value = scale < 0.84 ? 8 : 14
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      const tier = enabled ? transportTier(scale) : null
      uniforms.advanced.value = Number(!!tier)
      if (tier) {
        const [bounce, air] = transport.render(renderer, scene, camera, s, role, view, tier)
        uniforms.bounce.value = bounce
        uniforms.air.value = air
        uniforms.projection.value.copy(camera.projectionMatrix)
      } else transport.reset()
      uniforms.planes.value.set(camera.near, camera.far)
      uniforms.eye.value = meter.measure(renderer, width, height, s, role, view, dt, profile)
      renderer.setRenderTarget(null)
      screen.render(renderer)
    },
    reset() {
      meter.reset()
      transport.reset()
    },
    dispose() {
      transport.dispose()
      meter.dispose()
      screen.dispose()
      material.dispose()
      target.dispose()
    },
  }
}

export function pipeline(renderer, scene, camera, { low, cinematic, prefs = {} }) {
  const halfFloat = renderer.extensions.has('EXT_color_buffer_float')
  const film = cinematic && halfFloat ? finishPass() : null
  renderer.domElement.dataset.metering = film ? 'hdr' : 'off'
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
    render(s, role = 'outside', view = {}, dt = 1 / 60, scale = 1) {
      const inShed = shedCover(s.x, s.z)
      const { day, overcast, dusk, night } = lightCycle(s)
      const light = day * 0.36 + overcast * 0.29 + dusk * 0.13 + night * 0.055
      scene.environmentIntensity = T.MathUtils.lerp(light, 0.29, inShed)
      if (film)
        film.render(
          renderer,
          scene,
          camera,
          1.04 + inShed * 0.075,
          s,
          role,
          view,
          dt,
          scale,
          prefs.advanced !== false,
        )
      else renderer.render(scene, camera)
    },
    restore() {
      film?.reset()
      probe?.dispose()
      reflect()
    },
    dispose() {
      film?.dispose()
      probe?.dispose()
    },
    get name() {
      if (!film) return low ? 'Économie' : 'Standard'
      return prefs.advanced === false ? 'HDR · AO · FXAA' : 'HDR · AO · Rebond · Volumes · Reflets · FXAA'
    },
  }
}
