import * as T from 'three'
import { lightCycle } from './sky-cycle.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Exposure in stops. Leave dusk noticeably darker than noon and allow more
// adaptation in the fighting compartment than through a magnifying optic.
export function metering(s, role, view) {
  const opening = role === 'commander' ? T.MathUtils.smoothstep(s.hatch ?? 0, 0.34, 0.92) : 0
  const cabin = role === 'outside' || view.optic ? 0 : 1 - opening
  const { day, overcast, dusk, night } = lightCycle(s)
  const sky = day + 0.79 * overcast + 0.49 * dusk + 0.235 * night
  return {
    key: Math.log2((0.122 - 0.033 * cabin) * sky),
    limit: 0.18 + 0.48 * cabin + 0.19 * night,
    gain: 2 ** T.MathUtils.clamp(view.ev || 0, -1.5, 1.5),
  }
}

function quad(uniforms, fragmentShader) {
  return new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      vertexShader: FXAAShader.vertexShader,
      fragmentShader,
      depthWrite: false,
      depthTest: false,
    }),
  )
}

export function photometry(sceneTexture) {
  // One RGBA8 pyramid at quarter width/height. RGB stores highlight energy
  // with a soft knee, alpha stores log luminance. Mips service both effects.
  const pyramid = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const downsample = quad(
    { source: { value: sceneTexture }, texel: { value: new T.Vector2() } },
    `
      varying vec2 vUv;
      uniform sampler2D source;
      uniform vec2 texel;
      vec4 measure(vec2 offset) {
        vec3 c = max(texture2D(source, vUv + texel * offset).rgb, vec3(0.));
        float y = dot(c, vec3(.2126, .7152, .0722));
        float logY = (clamp(log2(max(y, .00390625)), -8., 2.) + 8.) * .1;
        float peak = max(max(c.r, c.g), c.b);
        vec3 energy = c * smoothstep(.72, 1.48, peak);
        return vec4(min(energy * .25, vec3(1.)), logY);
      }
      void main() {
        gl_FragColor = .25 * (measure(vec2(-1., -1.)) + measure(vec2(1., -1.))
                            + measure(vec2(-1., 1.)) + measure(vec2(1., 1.)));
      }`,
  )

  // One pixel of exposure history per target. No CPU readback or dependence
  // on the drawing buffer size, even during dynamic resolution changes.
  const history = [0, 1].map(
    () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }),
  )
  const uniforms = {
    pyramid: { value: pyramid.texture },
    previous: { value: null },
    level: { value: 0 },
    key: { value: 0 },
    limit: { value: 0 },
    elapsed: { value: 0 },
  }
  const meter = quad(
    uniforms,
    `
      uniform sampler2D pyramid, previous;
      uniform float level, key, limit, elapsed;
      float probe(vec2 uv) { return textureLod(pyramid, uv, level).a; }
      void main() {
        float mean = .4 * probe(vec2(.5))
                   + .15 * (probe(vec2(.28, .5)) + probe(vec2(.72, .5))
                          + probe(vec2(.5, .25)) + probe(vec2(.5, .75)));
        float target = clamp(.4 * (key - (mean * 10. - 8.)), -.32, limit);
        float ev = target;
        if (elapsed >= 0.) {
          float old = texture2D(previous, vec2(.5)).r;
          float speed = target < old ? 4.8 : 1.55;
          ev = mix(old, target, 1. - exp(-speed * elapsed));
        }
        gl_FragColor = vec4(ev, 0., 0., 1.);
      }`,
  )

  let index = 0,
    lastView,
    lastTime
  return {
    glow: pyramid.texture,
    measure(renderer, width, height, s, role, view, dt, profile) {
      pyramid.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
      downsample.material.uniforms.texel.value.set(1 / width, 1 / height)
      renderer.setRenderTarget(pyramid)
      downsample.render(renderer)

      const angle = view.optic ? 'optic' : view.portrait ? 'portrait-' + role : role
      const cut =
        lastView !== angle || s.time < lastTime || s.time - lastTime > 1 || (view.orbit && !view.playing)
      lastView = angle
      lastTime = s.time
      uniforms.level.value = Math.max(0, Math.log2(Math.min(pyramid.width, pyramid.height)) - 1.6)
      uniforms.key.value = profile.key
      uniforms.limit.value = profile.limit
      uniforms.elapsed.value = cut ? -1 : T.MathUtils.clamp(dt, 0, 0.25)
      uniforms.previous.value = history[index].texture
      index = 1 - index
      renderer.setRenderTarget(history[index])
      meter.render(renderer)
      return history[index].texture
    },
    reset() {
      lastView = undefined
    },
    dispose() {
      for (const screen of [downsample, meter]) {
        screen.material.dispose()
        screen.dispose()
      }
      for (const target of [pyramid, ...history]) target.dispose()
    },
  }
}
