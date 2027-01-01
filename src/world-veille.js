import * as T from 'three'
import { createWalker } from './boarding.js'
import { forge, group, quarter } from './forge.js'
import { sign, paint } from './world-art.js'
import { contactPatch } from './world-shadow.js'
import { porticoPoint, shelterPoint, veilleBeacon, veillePost } from './veille-site.js'

const amber = 0xff8c32
const green = 0x63ff92
const steel = 0x536060
const black = 0x25282b
const white = 0xeaece5
const safety = 0xf49c23

// Les deux lampes en main remplacent les deux sources de l’atelier seulement
// quand il est hors de portée. Les programmes WebGL gardent leur nombre de
// sources, même en avançant puis en rembobinant le film du col.
function keeper(parent, f, terrain, site, i, lamp) {
  const agent = createWalker(f, parent, site.role)
  agent.root.name = 'Relève ' + (i + 1)
  agent.root.position.set(site.x, terrain.height(site.x, site.z), site.z)
  agent.root.rotation.y = Math.PI / 2
  const shade = contactPatch(parent, 0.9, 0.74, 0.67, terrain)
  let shadowVisible = false
  shade.hide()
  const torch = group(agent.root)
  torch.name = 'Lampe de relève ' + (i + 1)
  f.round(torch, black, 0, 0, 0, 0.024, 0.21, 0.024)
  for (const y of [-0.094, -0.07, 0.05, 0.073]) f.round(torch, safety, 0, y, 0, 0.026, 0.009, 0.026)
  f.round(torch, steel, 0, 0.103, 0, 0.062, 0.089, 0.062)
  f.round(torch, black, 0, 0.127, 0, 0.068, 0.022, 0.068)
  const lens = new T.Mesh(
    new T.CylinderGeometry(0.048, 0.055, 0.026, 16),
    new T.MeshBasicMaterial({ color: new T.Color(0xffedbf).multiplyScalar(2.5) }),
  )
  lens.position.y = 0.151
  torch.add(lens)
  let loaded = false
  agent.ready.then(() => {
    loaded = true
  })
  const original = {
    position: lamp.position.clone(),
    color: lamp.color.clone(),
    intensity: lamp.intensity,
    distance: lamp.distance,
    decay: lamp.decay,
  }
  const grip = new T.Quaternion()
  let borrowed = false
  return (s, nearby) => {
    agent.root.visible = nearby && loaded
    if (agent.root.visible !== shadowVisible) {
      shadowVisible = agent.root.visible
      if (shadowVisible) shade(site.x, site.z, Math.PI / 2)
      else shade.hide()
    }
    if (!nearby) {
      if (borrowed) {
        lamp.position.copy(original.position)
        lamp.color.copy(original.color)
        lamp.intensity = original.intensity
        lamp.distance = original.distance
        lamp.decay = original.decay
        borrowed = false
      }
      return
    }
    borrowed = true
    torch.visible = !!(s.lamps & (1 << i))
    const elapsed = s.time - ((i ? s.secondLight : s.firstLight) ?? s.time)
    const lower = torch.visible ? T.MathUtils.smoothstep(elapsed, 0.16, 1.36) : 0
    const sway = Math.sin(s.time * 2.3 + i * 0.8)
    torch.position.set(0.183 + 0.112 * lower, 1.19 + i * 0.108 - 0.23 * lower, -0.524 + 0.27 * lower)
    torch.rotation.set(-1.3 - lower * 0.88, 0.16 * sway, 0, 'YXZ')
    grip.copy(torch.quaternion)
    const weight = torch.visible ? 1 : 0.64 + 0.12 * sway
    agent.update(s.time, {
      talking: torch.visible && elapsed < 1.82,
      lean: 0.06 + 0.084 * (1 - lower),
      handle: { side: 1, point: torch.position, orientation: grip, weight, close: torch.visible ? 1 : 0.21 },
    })
    lamp.decay = 2
    if (torch.visible) {
      torch.localToWorld(lamp.position.set(0, 0.32, 0))
      lamp.color.setHex(0xffe6bc)
      lamp.intensity = 2.33
      lamp.distance = 4.7
    } else {
      lamp.position.set(site.x - 1.26, agent.root.position.y + 2.41, site.z)
      lamp.color.setHex(0xffbb78)
      lamp.intensity = 5.57
      lamp.distance = 6.6
    }
  }
}

function build(scene, terrain, low, lamps) {
  const root = group(scene)
  root.name = 'Les Feux du col'
  const f = forge({ low })
  const { box, round } = f
  const flag = (base, text, y, width, height, depth = 0.152) => {
    const map = sign(text, { bg: '#153c36', fg: '#fff8d8', font: 86 })
    f.sign(base, { map }, 0, y, depth, width, height)
    box(base, steel, 0, y, 0, width + 0.107, height + 0.11, 0.187)
  }
  const amberLight = new T.MeshBasicMaterial({ color: amber })
  const greenLight = new T.MeshBasicMaterial({ color: green })
  const globe = new T.SphereGeometry(0.18, 12, 8)
  const texture = paint(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.22, '#ffffff58')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
  const glow = (color) =>
    new T.SpriteMaterial({ map: texture, color, blending: T.AdditiveBlending, depthWrite: false })
  const amberGlow = glow(amber)
  const greenGlow = glow(green)
  const bulb = (base, x, y, z, signal = true) => {
    const mesh = new T.Mesh(globe, signal ? greenLight : amberLight)
    mesh.position.set(x, y, z)
    const halo = new T.Sprite(signal ? greenGlow : amberGlow)
    halo.scale.setScalar(1.05)
    mesh.add(halo)
    base.add(mesh)
    return mesh
  }
  const team = group(root)
  const agents = veillePost(terrain).map((site, i) => keeper(team, f, terrain, site, i, lamps[i]))
  const first = terrain.route[0]
  const { x, z } = shelterPoint(terrain)
  const shelter = group(team, x, terrain.height(x, z), z)
  shelter.rotation.y = -quarter
  for (const k of [-1, 1]) {
    const side = k * 2.31
    round(shelter, steel, side, 1.33, 0, 0.066, 2.66, 0.066)
    round(shelter, safety, side, 0.58, 0, 0.073, 1.16, 0.073)
    box(shelter, black, side * 0.65, 2.53, 1.54, 0.352, 0.138, 0.262)
    box(shelter, white, side * 0.65, 2.429, 1.54, 0.28, 0.079, 0.177)
    bulb(shelter, side, 2.97, 0, false)
  }
  box(shelter, steel, 0, 2.69, 0.66, 5.09, 0.138, 2.97)
  box(shelter, white, 0, 2.793, 0.66, 5.15, 0.109, 3.04)
  box(shelter, 0x334445, 0, 1.31, -0.18, 4.69, 2.62, 0.118)
  flag(shelter, 'RELÈVE', 2.132, 2.61, 0.631)
  for (const k of [-1, 1]) {
    box(shelter, 0x51673e, k * 0.36, 0.342, 0.25, 0.701, 0.67, 0.639)
    for (const a of [-1, 1]) box(shelter, black, k * 0.36 + a * 0.192, 0.343, 0.251, 0.05, 0.695, 0.656)
  }
  const signal = veilleBeacon(terrain)
  const mast = group(root, signal.x, terrain.height(signal.x, signal.z), signal.z)
  round(mast, steel, 0, 1.63, 0, 0.071, 3.26, 0.071)
  box(mast, black, 0, 3.28, 0, 1.71, 0.61, 0.341)
  for (const k of [-1, 1]) bulb(mast, k * 0.51, 3.28, 0.21)
  flag(mast, 'OUEST', 2.52, 1.98, 0.542)
  const gate = porticoPoint(terrain)
  const portico = group(root, gate.x, terrain.height(gate.x, gate.z), gate.z)
  portico.rotation.y = gate.yaw
  for (const k of [-1, 1]) {
    round(portico, steel, k * gate.halfWidth, 2.55, 0, 0.155, 5.1, 0.155)
    for (let j = 0; j < 5; j++)
      round(portico, safety, k * gate.halfWidth, j * 0.56 + 0.32, 0, 0.162, 0.29, 0.162)
    bulb(portico, k * 3.07, 5.115, 0.33)
    const halt = group(portico, k * gate.halfWidth, 0, 0)
    flag(halt, 'HALTE', 2.39, 2.43, 0.618, 0.18)
  }
  box(portico, steel, 0, 5.11, 0, 12.74, 0.465, 0.39)
  flag(portico, 'CORNICHE', 5.11, 4.9, 0.87, 0.21)
  // Les petites lampes de guidage partagent une seule géométrie et suivent
  // les bords réels de la corniche, même au milieu du double lacet.
  const posts = []
  for (let z = signal.z - 15; z >= terrain.route[1].z; z -= 17) {
    const slope = (terrain.alternateX(z + 1) - terrain.alternateX(z - 1)) / 2
    const width = Math.hypot(slope, 1)
    for (const k of [-1, 1]) {
      const px = terrain.alternateX(z) + (k * 6.43) / width
      const pz = z - (k * 6.43 * slope) / width
      if (terrain.blocked(px, pz, 0.24)) continue
      const py = terrain.height(px, pz)
      posts.push(new T.Matrix4().makeTranslation(px, py + 1.487, pz))
      round(root, steel, px, py + 0.705, pz, 0.066, 1.41, 0.066)
      round(root, white, px, py + 1.28, pz, 0.083, 0.22, 0.083)
    }
  }
  const lights = new T.InstancedMesh(new T.CylinderGeometry(0.095, 0.095, 0.197, 8), greenLight, posts.length)
  posts.forEach((pose, i) => lights.setMatrixAt(i, pose))
  root.add(lights)
  f.finish()
  return (s, camera) => {
    root.visible = s.operation === 'veille'
    const near = root.visible && Math.abs(camera.position.z - first.z) < 112
    for (const update of agents) update(s, near)
    if (!root.visible) return
    team.visible = Math.abs(camera.position.z - first.z) < 260
    const pulse = 0.84 + Math.sin(s.time * 2.8) * 0.16
    greenLight.color.setHex(green).multiplyScalar(2.95 * pulse)
    amberLight.color.setHex(amber).multiplyScalar(2.55)
    amberGlow.opacity = 0.78
    greenGlow.opacity = pulse
  }
}

export function veilleScene(scene, terrain, low, fixtures) {
  let update
  return (s, camera) => {
    if (s.operation === 'veille') update ??= build(scene, terrain, low, fixtures)
    update?.(s, camera)
  }
}
