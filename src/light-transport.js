import * as T from 'three'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Rebond diffus et diffusion dans l'air, calculés ensemble à demi-résolution.
// Une seule lecture de la profondeur sert aux deux effets et à leur historique.
// Le rebond ne connaît que ce qui est à l'écran. Hors champ, la lumière
// hémisphérique de la scène reste la seule source indirecte.

// Un palier allège les effets avant que la résolution ne devienne gênante.
export function transportTier(scale) {
  if (scale >= 0.92) return { rays: 4, steps: 20 }
  if (scale >= 0.84) return { rays: 2, steps: 12 }
  if (scale >= 0.76) return { rays: 1, steps: 8 }
  return null
}

// La matière en suspension suit la brume déjà réglée par secteur. Le plafond
// évite qu'un signal fumigène ou les jumelles ne blanchissent toute l'image.
export function airDensity(fog, view = {}) {
  const density = T.MathUtils.clamp(fog?.density ?? 0, 0, 0.011)
  return view.optic ? density * 0.35 : density
}

const box = { x: 2.3, z: 4.9, top: 3.9 }
const euler = new T.Euler()
export function hullMatrix(out, s) {
  euler.set(s.pitch || 0, -(s.yaw || 0), s.roll || 0, 'YXZ')
  return out.makeRotationFromEuler(euler).setPosition(s.x || 0, s.y || 0, s.z || 0)
}

export const depthChunk = `
  uniform sampler2D depthSampler;
  uniform mat4 inverseProjection;
  uniform vec2 planes;
  float viewDepth(vec2 uv) {
    float d = texture2D(depthSampler, uv).r;
    return planes.x * planes.y / (planes.y - d * (planes.y - planes.x));
  }
  vec3 rayAt(vec2 uv) {
    vec4 v = inverseProjection * vec4(uv * 2. - 1., 1., 1.);
    return v.xyz / -v.z;
  }
  vec3 viewAt(vec2 uv) { return rayAt(uv) * viewDepth(uv); }
  // Prendre de chaque côté le voisin le plus proche en profondeur. Une arête
  // ne reçoit ainsi pas la normale oblique de l'arrière-plan.
  vec3 normalAt(vec2 uv, vec3 p, vec2 texel) {
    vec3 r = viewAt(uv + vec2(texel.x, 0.)) - p, l = p - viewAt(uv - vec2(texel.x, 0.));
    vec3 u = viewAt(uv + vec2(0., texel.y)) - p, d = p - viewAt(uv - vec2(0., texel.y));
    return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  }
`

const fragment =
  `
  #include <packing>
  #define PI 3.14159265
  layout(location = 0) out vec4 bounceOut;
  layout(location = 1) out vec4 airOut;
  varying vec2 vUv;
  uniform sampler2D tDiffuse, oldBounce, oldAir, sunMap;
  uniform mat4 projection, cameraWorld, previousView, sunMatrix, hullInverse, hullMotion;
  uniform vec2 resolution;
  uniform vec3 sunDirection, sunColor, hullSize, lampColor;
  uniform vec3 lampPosition[2], lampAxis[2];
  uniform float history, frameIndex, density, airBase, sunMapped;
  uniform int rays, steps;
` +
  depthChunk +
  `
  float dither(float salt) {
    vec2 p = gl_FragCoord.xy + 5.588238 * mod(frameIndex + salt, 64.);
    return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715))));
  }

  // Une lumière trouvée par un rayon est la couleur HDR de la surface touchée.
  // Un rayon perdu n'ajoute rien. Il ne sert jamais à éclaircir une ombre.
  vec3 gather(vec3 p, vec3 n) {
    vec3 tangent = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.)));
    vec3 bitangent = cross(n, tangent);
    float reach = clamp(-p.z * .7, .35, 5.5);
    vec3 origin = p + n * max(.004, -p.z * .004);
    float turn = dither(0.), spread = dither(17.);
    vec3 sum = vec3(0.);
    for (int i = 0; i < 12; i++) {
      if (i >= rays) break;
      float a = 2. * PI * fract(turn + float(i) * .618034);
      float r2 = fract(spread + float(i) * .754878);
      float r = sqrt(r2);
      vec3 dir = tangent * cos(a) * r + bitangent * sin(a) * r + n * sqrt(1. - r2);
      for (int j = 0; j < 7; j++) {
        float t = (float(j) + .35 + .65 * dither(31. + float(i))) / 7.;
        vec3 q = origin + dir * reach * t * t;
        if (q.z > -planes.x) break;
        vec4 clip = projection * vec4(q, 1.);
        vec2 uv = clip.xy / clip.w * .5 + .5;
        vec2 rim = min(uv, 1. - uv);
        if (min(rim.x, rim.y) <= 0.) break;
        float behind = -q.z - viewDepth(uv);
        if (behind > .002 * -p.z && behind < .12 + reach * t * .5) {
          vec3 light = max(texture2D(tDiffuse, uv).rgb, vec3(0.));
          float peak = max(max(light.r, light.g), light.b);
          sum += light / max(1., peak * .55) * smoothstep(0., .06, min(rim.x, rim.y));
          break;
        }
      }
    }
    return sum / float(max(rays, 1));
  }

  float sunlight(vec3 world) {
    vec4 c = sunMatrix * vec4(world, 1.);
    vec3 s = c.xyz / c.w;
    vec2 rim = abs(s.xy - .5);
    float edge = max(rim.x, rim.y);
    if (sunMapped < .5 || edge > .5 || s.z > 1. || s.z < 0.) return .46;
    float lit = step(s.z, unpackRGBAToDepth(texture2D(sunMap, s.xy)));
    return mix(lit, .46, smoothstep(.36, .5, edge));
  }

  // Même découpe que la carte photométrique des projecteurs dans world-weather.
  float beam(vec3 world, int i) {
    vec3 d = world - lampPosition[i];
    float ahead = dot(d, lampAxis[i]);
    if (ahead < .05) return 0.;
    vec3 side = normalize(cross(lampAxis[i], vec3(0., 1., 0.)));
    vec3 up = cross(side, lampAxis[i]);
    vec2 q = vec2(dot(d, side), dot(d, up)) / (ahead * .495);
    float core = exp(-q.x * q.x * 8. - (q.y + .015) * (q.y + .015) * 81.);
    float spill = exp(-q.x * q.x * 3.8 - (q.y + .15) * (q.y + .15) * 12.);
    float cone = (.82 * core + .18 * spill) * (1. - smoothstep(.055, .175, q.y));
    return cone / max(1.2, ahead * ahead) * (1. - smoothstep(34., 60., ahead));
  }

  float phase(float c, float g) {
    return (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * c, 1.5));
  }

  vec3 scatter(vec3 eye, vec3 dir, float far) {
    float end = min(far, 74.);
    float sunPhase = phase(dot(dir, sunDirection), .56);
    vec3 sum = vec3(0.);
    float jitter = dither(7.), last = 0.;
    for (int i = 0; i < 48; i++) {
      if (i >= steps) break;
      float u = (float(i) + jitter) / float(steps);
      float t = end * u * u;
      float ds = t - last;
      last = t;
      vec3 world = eye + dir * t;
      float air = density * exp(-max(0., world.y - airBase) * .085);
      // L'habitacle et l'avant immédiat du regard ne contiennent pas de brume.
      air *= smoothstep(.7, 2.4, t) * exp(-density * t);
      // Le brouillard du décor contient déjà l'éclairement moyen. Ajouter
      // seulement l'excédent des rais. Retirer une teinte verdirait le soir.
      vec3 light = sunColor * sunPhase * max(0., sunlight(world) - .4) * 1.25;
      if (lampColor.r > 0.) {
        for (int k = 0; k < 2; k++)
          light += lampColor * beam(world, k) * phase(dot(dir, -lampAxis[k]), .42);
      }
      sum += light * air * ds;
    }
    return sum;
  }

  void main() {
    vec3 p = viewAt(vUv);
    float z = -p.z;
    vec3 world = (cameraWorld * vec4(p, 1.)).xyz;
    vec3 eye = cameraWorld[3].xyz;
    vec3 bounce = vec3(0.);
    if (z < 46.) {
      vec3 n = normalAt(vUv, p, 1. / resolution);
      bounce = gather(p, n) * (1. - smoothstep(30., 46., z));
    }
    vec3 air = density > 0. ? scatter(eye, normalize(world - eye), distance(world, eye)) : vec3(0.);

    // La caisse porte la caméra. Ses points suivent son mouvement, le décor
    // reste fixe. Une profondeur incohérente abandonne l'historique.
    vec3 body = (hullInverse * vec4(world, 1.)).xyz;
    bool aboard = abs(body.x) < hullSize.x && abs(body.z) < hullSize.z
      && body.y > .09 && body.y < hullSize.y;
    vec3 before = (previousView * (aboard ? hullMotion * vec4(world, 1.) : vec4(world, 1.))).xyz;
    vec4 clip = projection * vec4(before, 1.);
    vec2 uv = clip.xy / clip.w * .5 + .5;
    bool seen = history > 0. && clip.w > 0. && all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)));
    if (seen) {
      vec4 old = texture2D(oldBounce, uv);
      float trust = 1. - smoothstep(.02, .07, abs(old.a + before.z) / max(.15, -before.z));
      bounce = mix(bounce, old.rgb, .92 * trust * history);
      air = mix(air, texture2D(oldAir, uv).rgb, mix(.72, .86, trust) * history);
    }
    // Une valeur non finie resterait dans l'historique pour toujours.
    bounce = clamp(bounce, 0., 16.);
    air = clamp(air, 0., 16.);
    bounceOut = vec4(any(isnan(bounce)) ? vec3(0.) : bounce, z);
    airOut = vec4(any(isnan(air)) ? vec3(0.) : air, 1.);
  }`

export function lightTransport(source) {
  const targets = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(1, 1, {
        count: 2,
        type: T.HalfFloatType,
        depthBuffer: false,
      }),
  )
  const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  blank.needsUpdate = true
  const vectors = () => [new T.Vector3(), new T.Vector3()]
  const uniforms = {
    tDiffuse: { value: source.texture },
    depthSampler: { value: source.depthTexture },
    oldBounce: { value: null },
    oldAir: { value: null },
    sunMap: { value: blank },
    projection: { value: new T.Matrix4() },
    inverseProjection: { value: new T.Matrix4() },
    cameraWorld: { value: new T.Matrix4() },
    previousView: { value: new T.Matrix4() },
    sunMatrix: { value: new T.Matrix4() },
    hullInverse: { value: new T.Matrix4() },
    hullMotion: { value: new T.Matrix4() },
    hullSize: { value: new T.Vector3(box.x, box.top, box.z) },
    planes: { value: new T.Vector2() },
    resolution: { value: new T.Vector2() },
    sunDirection: { value: new T.Vector3(0, 1, 0) },
    sunColor: { value: new T.Color(0) },
    lampColor: { value: new T.Color(0) },
    lampPosition: { value: vectors() },
    lampAxis: { value: vectors() },
    history: { value: 0 },
    frameIndex: { value: 0 },
    density: { value: 0 },
    airBase: { value: 0 },
    sunMapped: { value: 0 },
    rays: { value: 4 },
    steps: { value: 20 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    glslVersion: T.GLSL3,
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: fragment,
    depthTest: false,
    depthWrite: false,
  })
  const screen = new FullScreenQuad(material)
  const hull = new T.Matrix4()
  const lastHull = new T.Matrix4()
  const aim = new T.Vector3()
  let index = 0,
    lastRole,
    lastTime,
    lastFov
  function lights(scene) {
    const { sun, lamps } = scene.userData
    uniforms.sunColor.value.setScalar(0)
    uniforms.lampColor.value.setScalar(0)
    if (sun) {
      uniforms.sunDirection.value.copy(sun.position).sub(sun.target.position).normalize()
      uniforms.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity)
      const map = sun.shadow.map?.texture
      uniforms.sunMap.value = map ?? blank
      uniforms.sunMapped.value = Number(!!map)
      uniforms.sunMatrix.value.copy(sun.shadow.matrix)
    }
    if (lamps?.[0].parent?.visible && lamps[0].intensity > 0) {
      uniforms.lampColor.value.copy(lamps[0].color).multiplyScalar(lamps[0].intensity)
      lamps.forEach((lamp, i) => {
        lamp.getWorldPosition(uniforms.lampPosition.value[i])
        lamp.target.getWorldPosition(aim)
        uniforms.lampAxis.value[i].copy(aim).sub(uniforms.lampPosition.value[i]).normalize()
      })
    }
  }
  return {
    render(renderer, scene, camera, s, role, view, tier) {
      const width = Math.max(1, Math.ceil(source.width / 2)),
        height = Math.max(1, Math.ceil(source.height / 2))
      const resized = targets[0].width !== width || targets[0].height !== height
      if (resized) for (const target of targets) target.setSize(width, height)
      const angle = view.optic ? 'optic-' + role : role
      // Le champ se modifie en continu aux jumelles. Seul un saut net coupe.
      const cut =
        resized ||
        lastRole !== angle ||
        !(Math.abs(camera.fov - lastFov) < 2) ||
        s.time < lastTime ||
        s.time - lastTime > 1
      lastRole = angle
      lastTime = s.time
      lastFov = camera.fov
      hullMatrix(hull, s)
      uniforms.hullInverse.value.copy(hull).invert()
      uniforms.hullMotion.value.multiplyMatrices(lastHull, uniforms.hullInverse.value)
      uniforms.projection.value.copy(camera.projectionMatrix)
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
      uniforms.cameraWorld.value.copy(camera.matrixWorld)
      uniforms.planes.value.set(camera.near, camera.far)
      uniforms.resolution.value.set(source.width, source.height)
      uniforms.density.value = airDensity(scene.fog, view)
      uniforms.airBase.value = s.y || 0
      uniforms.history.value = cut ? 0 : 1
      // Une première image sans historique reçoit trois fois plus d'échantillons.
      uniforms.rays.value = cut ? 12 : tier.rays
      uniforms.steps.value = cut ? 48 : tier.steps
      uniforms.frameIndex.value = cut ? 0 : uniforms.frameIndex.value + 1
      lights(scene)
      uniforms.oldBounce.value = targets[index].textures[0]
      uniforms.oldAir.value = targets[index].textures[1]
      index = 1 - index
      renderer.setRenderTarget(targets[index])
      screen.render(renderer)
      uniforms.previousView.value.copy(camera.matrixWorldInverse)
      lastHull.copy(hull)
      return targets[index].textures
    },
    reset() {
      lastRole = undefined
    },
    dispose() {
      screen.dispose()
      material.dispose()
      blank.dispose()
      for (const target of targets) target.dispose()
    },
  }
}
