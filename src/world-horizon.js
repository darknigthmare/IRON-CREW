import * as T from 'three'
import { paint, rng } from './world-art.js'

// Periodic midpoint displacement. The red and green channels store separate
// crest heights and the blue channel their broad light-facing relief.
function ridges() {
  const count = 2048,
    random = rng(91822)
  function crest(base, extent) {
    const samples = new Float32Array(count).fill(base)
    for (let stride = count / 8; stride >= 2; stride /= 2) {
      for (let i = 0; i < count; i += stride) {
        samples[i + stride / 2] =
          0.5 * (samples[i] + samples[(i + stride) % count]) + (random() - 0.5) * extent
      }
      extent *= 0.64
    }
    return samples
  }
  const back = crest(0.68, 0.76),
    front = crest(0.34, 0.32)
  const peak = Math.max(...back)
  const data = new Uint8ClampedArray(count * 4)
  for (let i = 0; i < count; i++) {
    const slope = back[(i + 8) % count] - back[(i + count - 8) % count]
    data.set([(back[i] * 255) / peak, front[i] * 255, 127 + slope * 890, 255], i * 4)
  }
  const band = new T.DataTexture(new Uint8Array(data.buffer), count, 1)
  band.minFilter = band.magFilter = T.LinearFilter
  band.wrapS = T.RepeatWrapping
  band.needsUpdate = true
  return band
}

// Sparse gantries, stacks and conveyors beyond the playable area.
function harbour() {
  const random = rng(38771)
  const tex = paint(2048, 96, (ctx, w, h) => {
    const segment = (x, y, x2, y2, width) => {
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }
    for (let i = 0; i < 18; i++) {
      const centre = random() * w
      ctx.fillStyle = ctx.strokeStyle = '#a1a1a1'
      for (let j = 0; j < 20; j++) {
        const x = centre - 64 + random() * 128
        ctx.fillRect(x, h - 6 - random() * 17, 4 + 12 * random(), 24)
      }
      for (let j = 0; j < 3; j++) {
        const x = centre - 45 + random() * 90
        const height = 26 + random() * 37
        ctx.fillStyle = ctx.strokeStyle = '#e3e3e3'
        if (random() > 0.39) {
          ctx.fillRect(x, h - height, 2 + random() * 3, height)
          ctx.fillRect(x - 1, h - height + 4, 6, 2)
        } else {
          segment(x - 12, h, x, h - height, 3)
          segment(x + 11, h, x, h - height, 3)
          segment(x - 12, h - height + 6, x + 28, h - height - 7, 3)
          segment(x - 10, h - height + 5, x, h - height - 10, 1)
          segment(x, h - height - 10, x + 27, h - height - 7, 1)
          segment(x + 21, h - height - 4, x + 21, h - height + 9, 1)
          ctx.fillRect(x - 10, h - height, 11, 7)
        }
      }
    }
  })
  tex.colorSpace = T.NoColorSpace
  tex.wrapS = T.RepeatWrapping
  return tex
}

export function distantTerrain(id) {
  if (id === 'cimes') return ridges()
  if (id === 'delta') return harbour()
  return null
}

export const alpineSky = `
  if (h < .46) {
    float longitude=a/6.28318530718+.5;
    vec3 profile=texture2D(uHorizon,vec2(longitude,.5)).rgb;
    float height=.454*profile.r;
    float depth=max(0.,height-h);
    float gully=texture2D(uNoise,vec2(longitude*6.7+depth*.55,depth*.23)).r;
    float rock=texture2D(uNoise,vec2(longitude*23.,h*1.83)).g;
    float ice=smoothstep(.03,.12,h-height*.42+.05*gully-.082*rock);
    float shade=clamp(.27+.5*profile.b+.26*gully+.15*(rock-.5),.18,1.);
    vec3 high=mix(vec3(.13,.18,.23),vec3(.95,.97,1.),ice)*shade;
    if(uWeather==2.) high*=vec3(.58,.41,.42);
    float clear=uWeather==1.?.23:.72;
    col=mix(col,mix(uFog,high,clear),1.-smoothstep(height-.002,height,h));
    float low=.38*profile.g+.006*rock;
    vec3 trim=mix(vec3(.046,.089,.092),vec3(.28,.35,.4),gully*.55+rock*.2);
    col=mix(col,mix(uFog,trim,clear*.81),1.-smoothstep(low-.003,low,h));
  }
`
export const estuarySky = `
  vec4 docks=texture2D(uHorizon,vec2(a/6.28318530718+.5,h/.145));
  float mist=(uWeather==1.?.19:.6)*docks.a*docks.r;
  col=mix(col,mix(uFog,vec3(.048,.078,.099),mist),mist);
`
