import * as T from 'three'
import { gates, halfGate, halt, finish, signal } from './ft-course.js'

function paint(size, draw) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d'), size)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function soil(random) {
  return paint(2048, (ctx, n) => {
    ctx.translate(n / 2, n / 2)
    ctx.scale(n / 80, n / 80)
    ctx.fillStyle = '#71734b'
    ctx.fillRect(-40, -40, 80, 80)
    function rut(x, w, color) {
      ctx.strokeStyle = color
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.moveTo(x, 23)
      ctx.lineTo(x, 1)
      ctx.bezierCurveTo(x, -11, x - 7, -11, x - 7, -23)
      ctx.stroke()
    }
    for (let i = 0; i < 80; i++) rut((random() - 0.5) * 2, 6 + random() * 3, '#b4997060')
    for (let i = 0; i < 36; i++) {
      const x = (random() - 0.5) * 3
      for (const side of [-0.7, 0.7]) rut(x + side, 0.19 + random() * 0.2, '#48331c20')
    }
    for (let i = 0; i < 74000; i++) {
      const x = random() * 80 - 40,
        y = random() * 80 - 40
      ctx.fillStyle = ['#342e202f', '#e3cda729', '#6b542827', '#59492720'][i % 4]
      const w = 0.018 + random() ** 6 * 0.36
      ctx.fillRect(x, y, w, w * 0.6)
    }
    for (const [p, color] of [
      [halt, '#f9cd54'],
      [finish, '#fff0cc'],
    ]) {
      ctx.strokeStyle = color
      ctx.lineWidth = 0.21
      ctx.beginPath()
      ctx.arc(p.x, p.z + 14, 3, 0, Math.PI * 2)
      ctx.stroke()
    }
  })
}

export function createYard(scene, soft) {
  let seed = 1918
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const add = (mesh) => {
    scene.add(mesh)
    return mesh
  }
  const bronze = new T.MeshStandardMaterial({ color: 0x493720 })
  const pale = new T.MeshStandardMaterial({ color: 0xf1dfae })
  const red = new T.MeshStandardMaterial({ color: 0xb43423 })
  const box = new T.BoxGeometry()
  const block = (mat, x, y, z, w, h, d) => {
    const m = add(new T.Mesh(box, mat))
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  scene.background = new T.Color(0xd0d8cf)
  scene.fog = new T.FogExp2(0xe4ddca, 0.016)
  const sky = add(
    new T.Mesh(
      new T.SphereGeometry(130, 24, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        vertexShader:
          'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec3 p;
    void main(){
      vec3 n=normalize(p);
      float sun=pow(max(0.,dot(n,normalize(vec3(-.6,.46,-.57)))),32.);
      gl_FragColor=vec4(mix(vec3(.86,.78,.62),vec3(.11,.29,.45),smoothstep(-.05,.65,n.y))+vec3(.48,.35,.15)*sun,1.);
      #include <colorspace_fragment>
    }`,
      }),
    ),
  )
  sky.position.z = -15
  const ground = add(new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshStandardMaterial({ map: soil(rand) })))
  ground.rotation.x = -Math.PI / 2
  ground.position.z = -14
  ground.receiveShadow = true
  block(new T.MeshStandardMaterial({ color: 0x635f3e }), 0, -0.055, -14, 190, 0.1, 190)
  add(new T.HemisphereLight(0xfff9ef, 0x99805c, 1.47))
  const sun = add(new T.DirectionalLight(0xffe6b9, 2.4))
  sun.position.set(-23, 32, -35)
  sun.target.position.z = -14
  scene.add(sun.target)
  sun.castShadow = !soft
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -25, right: 25, bottom: -25, top: 25, far: 100 })
  sun.shadow.normalBias = 0.012
  sun.shadow.camera.updateProjectionMatrix()
  const bark = new T.CylinderGeometry(0.13, 0.21, 1, 6)
  const crown = new T.IcosahedronGeometry(1, 1)
  const actor = new T.Object3D()
  function batch(geom, count, emit) {
    const mesh = add(new T.InstancedMesh(geom, new T.MeshStandardMaterial({ flatShading: true }), count))
    const color = new T.Color()
    const place = (i, x, y, z, w, h, d, c, rotation = 0) => {
      actor.position.set(x, y, z)
      actor.rotation.set(0, rotation, 0)
      actor.scale.set(w, h, d)
      actor.updateMatrix()
      mesh.setMatrixAt(i, actor.matrix)
      mesh.setColorAt(i, color.set(c))
    }
    for (let i = 0; i < count; i++) emit(i, place)
  }
  const grove = Array.from({ length: 185 }, () => {
    const a = rand() * Math.PI * 2,
      r = 25 + rand() * 25
    return [Math.sin(a) * r, -14 + Math.cos(a) * (r + 6), 6 + rand() * 13]
  })
  batch(crown, 26, (i, p) => {
    const a = (i / 26) * Math.PI * 2
    p(i, 60 * Math.cos(a), -5, 60 * Math.sin(a) - 14, 25, 11 + 14 * rand(), 32, 0x666d4c)
  })
  batch(bark, grove.length, (i, p) => {
    const [x, z, h] = grove[i]
    p(i, x, h * 0.26, z, 1.4, h * 0.52, 1.4, 0x413420)
  })
  batch(crown, grove.length * 4, (i, p) => {
    const [x, z, h] = grove[Math.floor(i / 4)]
    const y = h * (0.53 + (i % 4) * 0.1)
    p(
      i,
      x + Math.sin(i) * 1.3,
      y,
      z + Math.cos(i) * 1.1,
      h * 0.16,
      h * 0.2,
      h * 0.15,
      [0x273728, 0x39452a, 0x3e512d, 0x526035, 0x787439][i % 5],
      rand() * 3,
    )
  })
  batch(new T.ConeGeometry(0.05, 1, 3), soft ? 2600 : 7800, (i, p) => {
    const z = 8 - rand() * 49,
      bend = Math.min(1, Math.max(0, (-z - 13) / 18))
    p(
      i,
      -6.6 * bend + (i % 2 ? -1 : 1) * (4.0 + rand() ** 2 * 14),
      0.04,
      z,
      1 + rand() * 2,
      0.1 + rand() * 0.32,
      1,
      [0x555831, 0x807237, 0xb7a363, 0x5a6237][i % 4],
      i,
    )
  })
  // Lisses et poteaux de clôture autour de la cour.
  batch(box, 2 * 18 * 3, (i, p) => {
    const side = i < 54 ? 1 : -1,
      z = 9 - 3 * (Math.floor(i / 3) % 18),
      beam = i % 3
    p(
      i,
      side * 16,
      beam ? 0.44 * beam : 0.59,
      z,
      0.1,
      beam ? 0.12 : 1.18,
      beam ? 3 : 0.11,
      beam ? 0x786040 : 0x443722,
    )
  })
  for (const z of [-7, -17, -27]) {
    block(bronze, -20, 1.66, z, 6, 3.32, 8)
    block(new T.MeshStandardMaterial({ color: 0x4e5243 }), -20, 3.45, z, 6.8, 0.29, 8.5).rotation.z = 0.08
    block(new T.MeshStandardMaterial({ color: 0x292a21 }), -16.98, 1.27, z, 0.06, 2.54, 4)
    for (const side of [-1, 1]) block(pale, -16.93, 1.35, z + side * 2, 0.09, 2.7, 0.09)
  }
  for (const [i, g] of gates.entries()) {
    const number = paint(128, (c, n) => {
      c.fillStyle = '#24281e'
      c.fillRect(0, 0, n, n)
      c.strokeStyle = '#eddfac'
      c.lineWidth = 4
      c.strokeRect(5, 5, n - 10, n - 10)
      c.fillStyle = '#ffedb9'
      c.font = 'bold 90px serif'
      c.textAlign = 'center'
      c.fillText(i + 1, 64, 96)
    })
    for (const side of [-1, 1]) {
      const x = g.x + side * halfGate
      block(bronze, x, 1.15, g.z, 0.13, 2.3, 0.13).castShadow = true
      for (let j = 0; j < 7; j++) block(j % 2 ? pale : red, x, 0.28 + j * 0.21, g.z, 0.14, 0.21, 0.14)
      block(new T.MeshStandardMaterial({ map: number }), x, 2.05, g.z, 0.64, 0.64, 0.18)
    }
  }
  const flag = new T.MeshStandardMaterial({ color: 0x1767dd, side: T.DoubleSide })
  block(bronze, signal.x, 2.1, signal.z, 0.105, 4.2, 0.105)
  block(flag, signal.x, 3.4, signal.z + 0.9, 0.04, 1.22, 1.8)
  block(pale, signal.x, 3.4, signal.z + 0.2, 0.046, 1.22, 0.13)
  block(flag, signal.x, 1.94, signal.z, 0.12, 1.16, 0.94)
  block(pale, signal.x, 1.94, signal.z, 0.124, 0.13, 0.8)
  block(pale, signal.x, 1.94, signal.z, 0.125, 0.86, 0.12)
}
