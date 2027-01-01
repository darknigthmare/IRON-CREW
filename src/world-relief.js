import * as T from 'three'
import { bench, cartFrame } from './trolley.js'
import { bridgeSite, floodDepth, lockSite } from './relief.js'
import { createWalker } from './boarding.js'
import { forge } from './forge.js'
import { contactPatch } from './world-shadow.js'
import { sign } from './world-art.js'
import { truckPose } from './convoy.js'
import { ramp } from './passengers.js'

const steel = 0x475358,
  yellow = 0xe9a61f,
  black = 0x262b28,
  white = 0xf1eddf
const placard = (text) => sign(text, { bg: '#153947', fg: '#fff3ce', font: 86 })
const rotateY = (yaw) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)

export function benchScene(scene, terrain, textures, batch) {
  const x = bench.x + bench.run * 0.5
  const support = batch(scene, textures, 'Banc de réglage · dévers 3 %', ({ box, plaque }) => {
    box(0, 0, 0, 3.8, 0.07, 0.99, steel, 0, 0, -Math.atan(bench.grade))
    for (const sign of [-1, 1]) {
      box(1.81 * sign, 0.09 - sign * 0.054, 0, 0.09, 0.22, 0.96, black)
      box(1.81 * sign, 0.2 - sign * 0.054, 0, 0.09, 0.02, 0.96, yellow)
      for (let k = -8; k <= 8; k++)
        box(
          k * 0.2,
          0.036 - k * 0.006,
          0.455 * sign,
          0.1,
          0.009,
          0.069,
          yellow,
          0,
          0,
          -Math.atan(bench.grade),
        )
    }
    plaque(0, 0.07, -0.5, 0.91, 0.16, placard('DÉVERS  3 %'), Math.PI)
  })
  support.position.set(x, 0.062, bench.z)
  const root = batch(scene, textures, 'Desserte • frein manuel', ({ box, drum, plaque }) => {
    box(0, 0.28, 0, 1.58, 0.085, 0.71, steel)
    box(0, 0.57, 0, 1.5, 0.52, 0.68, yellow)
    for (let i = 0; i < 4; i++) {
      box(0, 0.394 + i * 0.118, -0.345, 1.38, 0.11, 0.03, 0x98621a)
      box(0, 0.409 + i * 0.118, -0.37, 1.27, 0.021, 0.05, steel)
    }
    box(0, 0.857, 0, 1.59, 0.07, 0.73, black)
    box(-0.15, 0.987, 0, 0.91, 0.22, 0.49, 0x5a6344)
    for (const k of [-1, 1]) {
      box(-0.15 + k * 0.31, 0.987, 0, 0.036, 0.248, 0.512, steel)
      box(0.82, 0.66, k * 0.28, 0.046, 0.7, 0.046, steel, 0, 0, -0.15)
      for (const row of [-1, 1]) {
        drum(row * 0.56, 0.137, 0.31 * k, 0.266, 0.137, 0.266, black, Math.PI / 2)
        drum(row * 0.56, 0.137, 0.388 * k, 0.157, 0.042, 0.157, steel, Math.PI / 2)
      }
    }
    drum(0.872, 1.005, 0, 0.048, 0.61, 0.048, yellow, Math.PI / 2)
    plaque(-0.15, 0.989, -0.256, 0.49, 0.17, placard('FREINS'), Math.PI)
  })
  const pedals = [-1, 1].map((side) => {
    const m = new T.Mesh(
      new T.BoxGeometry(0.164, 0.046, 0.237),
      new T.MeshStandardMaterial({ color: 0xee3818 }),
    )
    m.position.set(side * 0.56, 0.205, -0.423)
    m.name = 'Pédale ' + side
    root.add(m)
    return m
  })
  const factory = forge({ low: textures.low })
  const assistant = createWalker(factory, scene, 'gunner')
  factory.finish()
  const shadow = contactPatch(scene, 1.08, 0.75, 0.78, terrain)
  const frame = rotateY(-Math.PI / 2)
  return (s, visible) => {
    support.visible = root.visible = assistant.root.visible = visible
    if (!visible) return shadow.hide()
    const t = s.trolley,
      p = cartFrame(t)
    root.position.set(p.x, p.y + 0.046, p.z)
    root.rotation.z = -Math.atan(bench.grade)
    for (const [i, m] of pedals.entries()) {
      const locked = t.brakes & (1 << i)
      m.rotation.x = locked ? -0.5 : 0.61
      m.material.color.setHex(locked ? 0x5beb8a : 0xee3818)
    }
    assistant.root.position.set(p.helper.x, 0, p.z)
    assistant.root.rotation.y = Math.PI / 2
    const contact = Math.min(1, Math.max(0, (t.reach - 0.65) / 0.35))
    const y = root.position.y + 1.005 - 0.872 * bench.grade
    const grip = (side) => ({ x: side * 0.195, y, z: -0.45 })
    const walking = (t.reach > 0 && t.reach < 1) || t.speed > 0
    assistant.update(s.time, {
      motion: walking ? 'walk' : 'idle',
      stride: t.reach * 0.98 - t.travel,
      lean: 0.19 * t.reach,
      reach: contact,
      holds: [grip(-1), grip(1)],
      handle: { side: 1, point: grip(1), support: grip(-1), orientation: frame, weight: contact, close: 1 },
    })
    shadow(p.helper.x, p.z, Math.PI / 2)
  }
}

export function twoPersonRamp(scene, terrain, textures, batch) {
  const { start, end, deck } = ramp
  const length = Math.hypot(start - end, deck),
    center = (start + end) / 2
  const tilt = Math.atan2(deck, start - end)
  const bridge = batch(scene, textures, 'Rampe double • Aurore', ({ box, drum }) => {
    box(0, deck / 2 - 0.052, -center, 2.14, 0.09, length, steel, -tilt)
    for (let i = 1; i < 40; i++) {
      const u = i / 40
      box(0, u * deck, -start + (start - end) * u, 2.03, 0.015, 0.026, i % 5 ? black : yellow, -tilt)
    }
    for (const d of [-1, 1]) {
      box(1.028 * d, deck / 2 + 0.042, -center, 0.095, 0.13, length, yellow, -tilt)
      box(0.939 * d, deck / 2 + 1.05, -center, 0.05, 0.05, length, yellow, -tilt)
      for (let i = 0; i < 5; i++) {
        const u = (i + 0.3) / 5
        drum(0.939 * d, u * deck + 0.52, -start + (start - end) * u, 0.046, 1.04, 0.046, steel)
      }
    }
  })
  return bridge
}

function overflow(scene, terrain) {
  const site = bridgeSite(terrain, true)
  const water = new T.PlaneGeometry(1, 1, 15, 34)
  const attr = water.attributes.position
  const rest = []
  for (let i = 0; i < attr.count; i++) {
    const u = attr.getX(i),
      v = attr.getY(i)
    const z = site.z + v * 59
    const x = terrain.alternateX(z) + u * (27 + 1.4 * Math.cos(v * 17))
    attr.setXYZ(i, x - site.x, 0, z - site.z)
    const edge = Math.max(Math.abs(u), Math.abs(v)) * 2
    rest.push(terrain.height(x, z) - 1.2 * edge ** 14)
  }
  const sheet = new T.Mesh(
    water,
    new T.MeshStandardMaterial({
      roughness: 0.31,
      metalness: 0.24,
      color: 0x507170,
      transparent: true,
      opacity: 0.89,
      side: T.DoubleSide,
    }),
  )
  sheet.name = 'Crue • Digue est'
  sheet.position.set(site.x, 0, site.z)
  scene.add(sheet)
  return (s, near) => {
    sheet.visible = !!s.flood && near(site, 335) && s.water > 0
    if (!sheet.visible) return
    const height = floodDepth(s)
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i),
        z = attr.getZ(i)
      attr.setY(
        i,
        rest[i] +
          height +
          0.027 * Math.sin(1.45 * x - 2.03 * z - 4.1 * s.time) +
          0.018 * Math.cos(3.82 * x + 1.69 * z - 2.51 * s.time),
      )
    }
    attr.needsUpdate = true
    water.computeVertexNormals()
  }
}

export function floodScene(scene, terrain, textures, batch) {
  const site = lockSite()
  const river = overflow(scene, terrain)
  const at = (p, label, build) => {
    const group = batch(scene, textures, label, build)
    group.position.set(p.x, terrain.height(p.x, p.z), p.z)
    return group
  }
  const gauge = at(site.mud, 'Crue • sonde', ({ box, drum, plaque }) => {
    drum(0, 0.035, 0, 1.84, 0.06, 1.94, 0x543d2a)
    drum(0, 0.645, 0, 0.084, 1.29, 0.084, yellow)
    for (let i = 0; i < 10; i++) box(0, i * 0.1 + 0.131, 0, 0.22, 0.097, 0.068, i % 2 ? white : 0xb9362a)
    box(0, 1.48, 0, 1.42, 0.42, 0.06, black)
    for (const k of [-1, 1]) plaque(0, 1.48, 0.033 * k, 1.38, 0.39, placard('SONDE'), k < 0 ? Math.PI : 0)
  })
  const level = new T.Mesh(new T.BoxGeometry(0.31, 0.067, 0.12), new T.MeshBasicMaterial({ color: 0xffae29 }))
  gauge.add(level)
  const lodgements = site.marks.map((p, i) =>
    at(p, 'Crue • socle ' + (i + 1), ({ box, plaque }) => {
      box(0, 0.12, 0, 0.77, 0.24, 0.77, white)
      box(0, 0.5, 0, 0.06, 0.96, 0.06, white)
      for (const k of [-1, 1])
        plaque(0, 0.62, 0.038 * k, 0.5, 0.26, placard('0' + (i + 1)), k < 0 ? Math.PI : 0)
    }),
  )
  const poles = site.marks.map((p, i) =>
    at(p, 'Crue • feu ' + (i + 1), ({ box, drum, light }) => {
      drum(0, 1.27, 0, 0.096, 0.76, 0.096, steel)
      for (let j = 0; j < 3; j++) box(0, 1.16 + j * 0.18, 0, 0.11, 0.09, 0.11, yellow)
      drum(0, 1.64, 0, 0.24, 0.1, 0.24, black)
      light(0, 1.79, 0, 0.161, 0.22, 0.161, 0x5cff8f)
    }),
  )
  const pad = at(site.cargo, 'Crue • socle radio', ({ box, plaque }) => {
    box(0, 0.22, 0, 1.12, 0.44, 0.91, 0x37658c)
    for (const k of [-1, 1]) plaque(0, 0.22, 0.46 * k, 1.02, 0.31, placard('RELAIS'), k < 0 ? Math.PI : 0)
  })
  const equipment = at(site.cargo, 'Crue • relais déployé', ({ box, drum, light }) => {
    box(0, 0.61, 0, 0.74, 0.34, 0.43, 0x464e3c)
    drum(-0.21, 1.68, 0, 0.021, 1.87, 0.021, steel)
    for (const k of [-1, 1]) {
      box(k * 0.25, 0.614, 0, 0.046, 0.36, 0.448, black)
      light(0.09, 0.705, 0.221 * k, 0.12, 0.048, 0.034, 0x8bff9c)
    }
  })
  // Trois sangles et un coffre renforcé sur le porte-bagages du véhicule
  // désigné par le chef. Le colis quitte sa place à la livraison.
  const cargo = batch(scene, textures, 'Coffre du relais', ({ box, plaque }) => {
    box(0, 0, 0, 0.84, 0.42, 0.42, 0x40678a)
    for (const x of [-0.31, 0, 0.31]) box(x, 0, 0, 0.044, 0.44, 0.44, black)
    plaque(0, 0, -0.226, 0.53, 0.18, placard('RELAIS'), Math.PI)
  })
  const refuge = at(
    { x: terrain.route[4].x - 12, z: terrain.route[4].z - 50 },
    'Abri de relève',
    ({ box, plaque, light }) => {
      box(0, 2.6, 0, 4.3, 0.18, 7.9, steel)
      for (const k of [-1, 1]) {
        box(0, 1.27, k * 3.84, 4.23, 2.57, 0.084, 0x64705b)
        box(k * 1.98, 1.27, 0, 0.095, 2.57, 7.64, 0x64705b)
        plaque(0, 1.76, k * 3.888, 3.68, 0.83, placard('REFUGE'), k < 0 ? Math.PI : 0)
        light(k * 1.63, 2.4, 3.904, 0.3, 0.07, 0.086, yellow)
      }
      box(2.07, 1.08, 0, 0.11, 2.16, 1.25, black)
    },
  )
  return (s, near) => {
    river(s, near)
    const carrier = s.duty === 'beacons' ? truckPose(s, terrain) : s
    cargo.visible = !!(s.flood && carrier && s.duty && !s.transportReady && near(carrier, 160))
    if (cargo.visible) {
      const own = carrier === s
      const { x, z, yaw } = carrier
      cargo.position.set(0, own ? 1.67 : 1.56, own ? 2.9 : 2.56)
      cargo.rotation.set(own ? s.pitch : 0, -yaw, own ? s.roll : 0, 'YXZ')
      cargo.position.applyEuler(cargo.rotation).add(new T.Vector3(x, terrain.height(x, z), z))
    }
    const present = !!s.flood && near(site.mud, 220)
    gauge.visible = pad.visible = present
    level.position.y = 0.082 + floodDepth(s)
    level.material.color.setHex(s.sampled ? 0xef3825 : 0xffae29)
    equipment.visible = present && s.transportReady
    lodgements.forEach((g, i) => {
      g.visible = present
      poles[i].visible = present && s.stakes > i
    })
    refuge.visible = !!s.flood && near(refuge.position, 240)
  }
}
