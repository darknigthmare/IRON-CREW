// Scène réservée à l’atelier Vite, hors du jeu de production.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { crew } from '../../src/crew-mesh.js'
import { glove } from '../../src/crew-hands.js'
import { forge } from '../../src/forge.js'
import { createSim } from '../../src/sim.js'

export async function studio() {
  const scene = new T.Scene()
  const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true })
  renderer.setSize(432, 480)
  renderer.setClearColor(0x2a332e)
  renderer.toneMapping = T.ACESFilmicToneMapping
  const camera = new T.PerspectiveCamera(33, 720 / 800, 0.01, 100)
  scene.add(new T.HemisphereLight(0xfff3dd, 0x8292ae, 1.8))
  for (const [x, y, z, c, v] of [
    [-1, 2, -1, 0xffddb4, 3.8],
    [0.9, 0.45, -1, 0xc0e0ff, 1.5],
    [1, 1, 1, 0xffdca9, 4.0],
  ]) {
    let key = new T.DirectionalLight(c, v)
    key.position.set(x, y, z)
    scene.add(key)
  }
  const f = forge()
  const persons = {}
  const seat = { x: 0, y: 0, z: 0 }
  for (const role of ['gunner', 'commander', 'driver', 'loader']) {
    const group = new T.Group()
    group.name = role
    scene.add(group)
    const m = crew(f, group, seat, role)
    for (const k of [-1, 1]) {
      const short = role === 'commander'
      const { grip, pose } = glove(
        f,
        group,
        k,
        k * (short ? 0.258 : role === 'driver' ? 0.385 : 0.284),
        short ? -0.238 : -0.225,
        short ? -0.271 : -0.384,
        seat,
      )
      pose(grip, 0)
    }
    persons[role] = { group, ...m }
  }
  f.finish()
  if (!(await Promise.all(Object.values(persons).map((p) => p.ready))).every(Boolean))
    throw Error('Modèle absent')
  const s = createSim()
  s.time = 0.7
  window.shot = async (role, angle, exportModel) => {
    Object.values(persons).forEach((p) => (p.group.visible = false))
    const model = persons[role]
    model.group.visible = true
    model.animate(s, false)
    const d = 0.78,
      h = -0.068
    camera.position.set(Math.sin(angle) * d, h + 0.02, -Math.cos(angle) * d)
    camera.lookAt(0, h, 0.05)
    renderer.render(scene, camera)
    const portrait = renderer.domElement.toDataURL('image/webp', 0.94).split(',')[1]
    if (!exportModel) return { portrait }
    // L'exporteur compose les canaux métal et rugosité avec drawImage.
    // Convertir la texture de tissage CPU en canvas sans perdre ses pixels.
    model.group.traverse(({ material: m }) => {
      const map = m?.roughnessMap
      if (!map?.isDataTexture) return
      const c = document.createElement('canvas')
      c.width = map.image.width
      c.height = map.image.height
      c.getContext('2d').putImageData(
        new ImageData(new Uint8ClampedArray(map.image.data), c.width, c.height),
        0,
        0,
      )
      m.roughnessMap = new T.CanvasTexture(c)
      m.roughnessMap.flipY = map.flipY
      m.roughnessMap.wrapS = map.wrapS
      m.roughnessMap.wrapT = map.wrapT
    })
    const data = await new GLTFExporter().parseAsync(model.group, {
      binary: true,
      onlyVisible: true,
      maxTextureSize: 1536,
    })
    return { portrait, model: new Uint8Array(data).toBase64() }
  }
}
