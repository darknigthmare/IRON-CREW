import * as T from 'three'
import { foliage, grain, paint, rng } from './world-art.js'
import { lightDirection } from './sky-cycle.js'
import { strip } from './speed-run.js'
import gravel from './textures/soil.webp'
import gravelN from './textures/soil-normal.webp'
import grass from './textures/meadow.webp'
import pavement from './textures/concrete.webp'
import pavementN from './textures/concrete-normal.webp'

// Piste indépendante du garage. La profondeur et les intervalles sont métriques.
// Les marques au sol et les panneaux fixes remplacent tout ruban de navigation.
export function createStrip(scene, soft, refresh) {
  const rand = rng(1124)
  const add = (o) => {
    scene.add(o)
    return o
  }
  scene.background = new T.Color(0xdce3df)
  scene.fog = new T.FogExp2(0xd7d8cb, 0.0039)
  const ambient = add(new T.HemisphereLight(0xfffaf0, 0xaf9671, 1.67))
  const sun = add(new T.DirectionalLight(0xffe6bd, 2.92))
  const offset = lightDirection(new T.Vector3(), 'orne', { dusk: 0, night: 0 }).multiplyScalar(59)
  scene.add(sun.target)
  sun.castShadow = !soft
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -20, right: 20, bottom: -20, top: 20, far: 110 })
  sun.shadow.normalBias = 0.013
  sun.shadow.camera.updateProjectionMatrix()
  const sky = add(
    new T.Mesh(
      new T.SphereGeometry(640, 32, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { light: { value: offset.clone().normalize() } },
        vertexShader: `varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 p;
      uniform vec3 light;
      void main() {
        vec3 n=normalize(p);
        float dotSun=max(0.,dot(n,light));
        float haze=pow(1.-clamp(n.y,0.,1.),4.);
        vec3 col=mix(vec3(.085,.20,.37),vec3(.69,.71,.64),haze);
        col+=vec3(.9,.71,.49)*(.42*pow(dotSun,12.)+pow(dotSun,300.)+11.*smoothstep(.99988,.99995,dotSun));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      }),
    ),
  )
  const loader = new T.TextureLoader()
  const length = strip.start + strip.end
  const centre = (strip.start - strip.end) / 2
  function ground(width, depth, y, image, normal, period, color) {
    const mat = new T.MeshStandardMaterial({ color, roughness: 0.91 })
    function put(url, key) {
      const map = loader.load(url, () => {
        map.colorSpace = key === 'map' ? T.SRGBColorSpace : T.NoColorSpace
        map.wrapS = map.wrapT = T.RepeatWrapping
        map.anisotropy = soft ? 2 : 8
        map.repeat.set(width / period, depth / period)
        mat[key] = map
        mat.needsUpdate = true
        refresh()
      })
    }
    put(image, 'map')
    if (!soft && normal) put(normal, 'normalMap')
    const flat = add(new T.Mesh(new T.PlaneGeometry(width, depth), mat))
    flat.position.set(0, y, centre)
    flat.rotation.x = -Math.PI / 2
    flat.receiveShadow = true
  }
  ground(1500, 2550, -0.082, grass, null, 11, 0xe7eac8)
  ground(strip.boundary * 2, length, -0.041, gravel, gravelN, 5, 0xf0dfc8)
  ground(strip.shoulder * 2, length, 0, pavement, pavementN, 5, 0xbfc6bf)
  const objects = []
  function beam(x, y, z, w, h, d, colour) {
    objects.push({ x, y, z, w, h, d, colour })
  }
  for (const side of [-1, 1]) {
    const x = side * strip.boundary
    for (let z = strip.start; z >= -strip.end; z -= 4) beam(x, 0.59, z, 0.12, 1.18, 0.12, 0x715743)
    for (const y of [0.47, 0.9]) beam(x, y, centre, 0.09, 0.13, length, 0x887459)
    for (let d = -45; d < strip.end; d += 10)
      beam(side * (strip.shoulder - 0.25), 0.002, -d, 0.13, 0.006, 5, 0xe9dfbd)
  }
  for (const z of [strip.start, -strip.end])
    for (let x = -26; x <= 26; x += 2) {
      beam(x, 0.6, z, 0.13, 1.2, 0.13, 0x473d30)
      beam(x, 0.93, z, 2, 0.22, 0.16, x % 4 ? 0xb9442c : 0xfff0cc)
    }
  for (let d = 0; d <= 1100; d += 100) {
    const timed = strip.splits.includes(d) || !d
    if (timed) beam(0, 0.003, -d, strip.shoulder * 2, 0.005, 0.32, 0xe5d6b3)
    const board = paint(256, 96, (ctx, w, h) => {
      ctx.fillStyle = d >= 1000 ? '#92301c' : '#1f322f'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = ctx.strokeStyle = timed ? '#ffe4a3' : '#e8e5d6'
      ctx.lineWidth = 3
      ctx.strokeRect(4, 4, w - 8, h - 8)
      ctx.font = 'bold 68px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(d + ' m', w / 2, 72)
      grain(ctx, w, h, 22)
    })
    for (const side of [-1, 1]) {
      const x = side * strip.boundary
      beam(x, 1.55, -d, 0.16, 3.1, 0.16, 0x4c4539)
      const marker = add(
        new T.Mesh(new T.PlaneGeometry(4.8, 1.8), new T.MeshStandardMaterial({ map: board })),
      )
      marker.position.set(x, 3.05, 0.16 - d)
      // Les panneaux restent solidaires de la clôture.
      marker.rotation.y = -side * 0.3
      const mark = add(new T.Mesh(new T.PlaneGeometry(3.6, 3), new T.MeshStandardMaterial({ map: board })))
      mark.rotation.x = -Math.PI / 2
      mark.position.set(side * 3.5, 0.007, -d - 2)
    }
  }
  const actor = new T.Object3D(),
    tint = new T.Color()
  const batch = add(new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), objects.length))
  batch.castShadow = batch.receiveShadow = true
  objects.forEach(({ x, y, z, w, h, d, colour }, i) => {
    actor.position.set(x, y, z)
    actor.scale.set(w, h, d)
    actor.updateMatrix()
    batch.setMatrixAt(i, actor.matrix)
    batch.setColorAt(i, tint.set(colour))
  })
  for (const kind of ['oak', 'poplar']) {
    const count = soft ? 490 : 940
    const trees = add(
      new T.InstancedMesh(
        new T.PlaneGeometry(),
        new T.MeshBasicMaterial({
          map: foliage(kind),
          side: T.DoubleSide,
          alphaTest: 0.48,
        }),
        count * 2,
      ),
    )
    for (let i = 0; i < count; i++) {
      const h = 6 + 17 * rand()
      const x = strip.boundary + 6 + 90 * rand() ** 2
      actor.position.set((i % 2 ? 1 : -1) * x, h * 0.49, strip.start + 60 - (length + 120) * rand())
      actor.scale.set(kind === 'oak' ? h * 1.21 : h * 0.67, h, 1)
      const rot = rand() * Math.PI
      const shade = 0.56 + rand() * 0.69
      for (let n = 0; n < 2; n++) {
        actor.rotation.y = rot + (n * Math.PI) / 2
        actor.updateMatrix()
        trees.setMatrixAt(i * 2 + n, actor.matrix)
        trees.setColorAt(i * 2 + n, tint.setRGB(shade * 0.88, shade, shade * 1.08))
      }
    }
  }
  return function lighting(s, cabin) {
    sky.position.set(s.x, 0, s.z)
    sun.target.position.copy(sky.position)
    sun.position.copy(offset).add(sky.position)
    ambient.intensity = cabin ? 0.47 : 1.67
    sun.intensity = cabin ? 0.27 : 2.92
  }
}
