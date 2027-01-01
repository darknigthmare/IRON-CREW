import { beaconPorter } from './relief.js'
import { benchScene, floodScene, tailgate } from './world-relief.js'
import * as T from 'three'
import { createTank } from './tank.js'
import { forge } from './forge.js'
import { createWalker } from './boarding.js'
import { PROFILES } from './crew-profiles.js'
import { serviceCart } from './inspection-traffic.js'
import { passengerPose } from './passengers.js'
import { placeTruck } from './world-convoy.js'
import { truckPose } from './convoy.js'
import {
  bridgeSite,
  inspectorAccess,
  inspectorPose,
  evacueePose,
  rearStep,
  semaphore,
} from './interventions.js'
import { contactPatch } from './world-shadow.js'
import { props } from './world-props.js'
import { sign } from './world-art.js'

// Les accessoires mobiles utilisent les mêmes matériaux et lots que les
// décors, mais conservent leurs transformées locales et leur propre portée.
function batch(scene, textures, name, build) {
  const root = new T.Group()
  root.name = name
  scene.add(root)
  const kit = props(root, textures.low, textures)
  build(kit)
  kit.bake()
  root.traverse((node) => {
    node.visible = true
    node.matrixWorldAutoUpdate = true
  })
  return root
}

const steel = 0x465059,
  yellow = 0xf2ab22,
  white = 0xeee7d6,
  red = 0x972c19
const label = (text) => sign(text, { bg: '#183542', fg: '#ffeabe', font: 96 })

function signalTower(scene, terrain, textures) {
  const site = semaphore(terrain)
  const root = batch(scene, textures, 'Sémaphore de secours', ({ drum, box, plaque }) => {
    drum(0, 0.42, 0, 2.4, 0.84, 2.4, steel)
    for (let i = 0; i < 12; i++) {
      drum(0, 0.5 + i, 0, 0.58, 1, 0.58, i % 2 ? white : red)
      for (let j = 0; j < 3; j++) box(0, i + j / 3, 0.41, 0.51, 0.038, 0.1, steel)
    }
    for (const k of [-1, 1]) {
      box(k * 0.25, 5.94, 0.32, 0.055, 12, 0.16, steel)
      box(k * 1.12, 12.95, 0, 0.13, 1.98, 0.14, steel)
      box(k * 0.94, 11.06, 0, 0.1, 2.62, 0.1, steel, 0, 0, -k * 0.69)
    }
    box(0, 11.94, 0, 4.62, 0.21, 0.93, steel)
    box(0, 13, 0, 3.8, 1.89, 0.49, 0x1d2729)
    box(0, 14.05, 0.28, 4.01, 0.18, 1.12, steel)
    plaque(0, 9.3, 0.5, 3.91, 1.03, label('RELAIS'))
  })
  root.position.set(site.x, site.y - 13, site.z)
  const lamps = []
  for (const x of [-1.12, 0, 1.12]) {
    const lamp = new T.Mesh(
      new T.SphereGeometry(0.52, 12, 10),
      new T.MeshBasicMaterial({ color: x ? 0x4aff95 : 0xffbc28 }),
    )
    lamp.position.set(x, 13, 0.29)
    root.add(lamp)
    lamps.push(lamp)
  }
  return (s, near) => {
    root.visible = near(site, 365)
    if (!root.visible) return
    const twin = s.crossing === 'bac'
    for (let i = 0; i < 3; i++) {
      lamps[i].visible = i === 1 ? !twin : twin
      lamps[i].material.color
        .setHex(twin ? 0x4aff95 : 0xffbc28)
        .multiplyScalar(0.87 + 0.38 * Math.cos(5 * s.time))
    }
  }
}

function crossing(scene, terrain, textures) {
  const main = bridgeSite(terrain),
    secondary = bridgeSite(terrain, true)
  const place = (root, p) => {
    const dx = Math.sin(p.yaw) * 6,
      dz = -Math.cos(p.yaw) * 6
    const front = terrain.height(p.x + dx, p.z + dz),
      back = terrain.height(p.x - dx, p.z - dz)
    root.position.set(p.x, terrain.height(p.x, p.z), p.z)
    root.rotation.set(Math.atan2(front - back, 12), -p.yaw, 0, 'YXZ')
    return root
  }
  function barrier(site, title) {
    return place(
      batch(scene, textures, title, ({ box, plaque, light }) => {
        for (const side of [-1, 1]) {
          for (const x of [1.25, 5.1]) {
            box(x * side, 0.14, 0, 1.21, 0.37, 1.54, steel)
            box(x * side, 0.78, 0, 0.18, 1.89, 0.26, steel)
            light(x * side, 1.77, 0, 0.29, 0.22, 0.29, 0xffac20)
          }
          plaque(0, 2.07, side * 0.17, 4.54, 1.05, label(title), side > 0 ? 0 : Math.PI)
        }
        box(0, 1.98, 0, 4.71, 1.43, 0.29, steel)
        box(0, 1, 0, 13, 0.63, 0.16, white)
        for (let i = -9; i <= 9; i++) box(i * 0.68, 1, 0, 0.34, 0.69, 0.18, red, 0, 0, -0.41)
      }),
      site,
    )
  }
  const blocked = barrier(main, 'PONT FERMÉ')
  const reserve = barrier(secondary, 'ACCÈS FERMÉ')
  const ferry = place(
    batch(scene, textures, 'Bac de liaison', ({ box, drum, light, plaque }) => {
      box(0, -0.56, 0, 11.23, 1.15, 21, steel)
      for (let i = -16; i <= 16; i++) {
        box(0, 0.014, i * 0.636, 9, 0.077, 0.6, 0x746e5f)
        for (const k of [-1, 1]) box(k * 4.44, 0.098, i * 0.636, 0.27, 0.15, 0.62, i % 2 ? steel : yellow)
      }
      for (const k of [-1, 1]) {
        box(k * 5, 1.13, 0, 0.1, 0.15, 20.8, yellow)
        box(k * 5, 0.69, 0, 0.08, 0.09, 20.8, steel)
        drum(k * 5.39, -0.19, 0, 1.29, 19.81, 1.29, steel, Math.PI / 2)
        for (let n = -4; n <= 4; n++) {
          drum(k * 5, 0.74, n * 2.52, 0.14, 1.54, 0.14, steel)
          light(k * 5, 1.53, n * 2.52, 0.14, 0.16, 0.14, 0x80ffc7)
        }
        box(k * 5, 2.22, 0, 2.24, 2.35, 3.4, 0x264857)
        for (const side of [-1, 1])
          plaque(k * 5, 2.8, side * 1.72, 2.08, 0.95, label('BAC'), side > 0 ? 0 : Math.PI)
      }
    }),
    main,
  )
  return (s, near) => {
    const deployed = s.crossing === 'bac' && s.delay >= 32
    blocked.visible = near(main, 380) && !deployed
    ferry.visible = near(main, 380) && deployed
    reserve.visible = near(secondary, 380) && !(s.crossing === 'digue' && s.delay >= 12)
  }
}

function recovery(scene, terrain, textures) {
  // Le blindé a le même empattement, la même suspension et les mêmes
  // matrices de chenilles que le Bélier conduit par l'équipage.
  const tank = createTank(scene, { low: textures.low, exterior: true })
  const shade = contactPatch(scene, 5.2, 9.22, 0.88, terrain)
  tank.root.name = 'Bélier immobilisé'
  const ring = new T.Mesh(
    new T.TorusGeometry(0.21, 0.058, 9, 22),
    new T.MeshStandardMaterial({ color: yellow, metalness: 0.62, roughness: 0.38, emissive: 0x492906 }),
  )
  ring.position.set(0, 0.93, -3.62)
  ring.rotation.x = Math.PI / 2
  tank.root.add(ring)
  const cables = []
  const cable = new T.CylinderGeometry(0.043, 0.043, 1, 9)
  const wire = new T.MeshStandardMaterial({ color: 0x7d7868, metalness: 0.72, roughness: 0.37 })
  for (const k of [-1, 1]) {
    const line = new T.Mesh(cable, wire)
    line.castShadow = true
    scene.add(line)
    cables.push({ k, line })
  }
  const start = new T.Vector3(),
    end = new T.Vector3(),
    dir = new T.Vector3()
  const up = new T.Vector3(0, 1, 0)
  const pose = {
    mapId: terrain.id,
    vehicle: 'belier',
    livery: 'sable',
    turret: Math.PI,
    elevation: 0.12,
    hatch: 0,
    recoil: 0,
  }
  const { height } = terrain
  return (s, visible) => {
    tank.root.visible = visible
    for (const { line } of cables) line.visible = visible && s.hooked && !s.recovered
    if (!visible) return shade.hide()
    const { towX: x, towZ: z, towYaw: yaw } = s
    const sample = (dx, dz) => height(x + dx, z + dz) - height(x - dx, z - dz)
    const a = Math.sin(yaw),
      b = Math.cos(yaw)
    Object.assign(pose, {
      x,
      z,
      yaw,
      y: height(x, z),
      pitch: Math.atan2(sample(2.6 * a, -2.6 * b), 5.2),
      roll: Math.atan2(sample(1.5 * b, 1.5 * a), 3),
      trackLeft: s.towTrackLeft,
      trackRight: s.towTrackRight,
    })
    tank.update(pose)
    shade(x, z, yaw)
    if (!cables[0].line.visible) return
    ring.getWorldPosition(end)
    for (const { k, line } of cables) {
      start.set(k * 0.92, 0.89, 3.46).applyEuler(new T.Euler(s.pitch, -s.yaw, s.roll, 'YXZ'))
      start.x += s.x
      start.y += s.y
      start.z += s.z
      dir.subVectors(end, start)
      line.scale.y = dir.length()
      line.quaternion.setFromUnitVectors(up, dir.normalize())
      line.position.lerpVectors(start, end, 0.5)
    }
  }
}

function teamShelters(scene, terrain, textures) {
  const site = terrain.route[4]
  const shelters = []
  for (const k of [-1, 1]) {
    const team = k < 0 ? 'IRIS' : 'ATLAS'
    const color = k < 0 ? 0xc56621 : 0x276878
    const root = batch(scene, textures, 'Point de regroupement ' + team, ({ box, plaque, drum, light }) => {
      const face = sign(team, { font: 114, fg: '#fff9e0', bg: k < 0 ? '#87401b' : '#1f535e' })
      for (const side of [-1, 1]) {
        box(side * 1.6, 1.56, 0, 0.12, 3.27, 0.12, steel)
        plaque(0, 2.77, side * 0.19, 3.25, 0.94, face, side > 0 ? 0 : Math.PI)
        light(side * 1.6, 3.3, 0, 0.19, 0.16, 0.2, 0xffcb58)
        box(side * 0.98, 0.34, 0, 1.03, 0.72, 0.77, color)
        box(side * 0.98, 0.69, 0, 1.07, 0.1, 0.82, steel)
        for (const x of [-0.31, 0.31]) box(side * 0.98 + x, 0.38, 0, 0.043, 0.77, 0.83, 0x353934)
      }
      drum(0, 0.51, 0, 0.6, 1.02, 0.6, color)
      box(0, 2.77, 0, 3.45, 1.05, 0.32, steel)
    })
    const x = site.x + k * 12,
      z = site.z + 20
    root.position.set(x, terrain.height(x, z), z)
    root.rotation.y = -k * 0.54
    shelters.push(root)
  }
  return (s, near) => {
    for (const root of shelters) root.visible = near(site, 290)
  }
}

function maintenanceCart(scene, terrain, textures) {
  const root = batch(scene, textures, 'Desserte de maintenance', ({ box, drum, pane, light }) => {
    box(0, 0.39, 0, 2.7, 0.28, 1.39, steel)
    box(0, 0.62, 0, 2.51, 0.25, 1.34, yellow)
    for (const dir of [-1, 1]) {
      for (const row of [-0.84, 0.84]) {
        drum(row, 0.32, dir * 0.61, 0.64, 0.26, 0.64, 0x282925, Math.PI / 2)
        drum(row, 0.32, dir * 0.739, 0.34, 0.031, 0.34, steel, Math.PI / 2)
      }
      light(1.34, 0.49, 0.5 * dir, 0.054, 0.13, 0.19, white)
      light(-1.34, 0.49, 0.5 * dir, 0.055, 0.14, 0.17, red)
      box(-0.63, 0.93, 0.6 * dir, 1.24, 0.43, 0.08, yellow)
      box(0.65, 1.02, 0.61 * dir, 1.13, 0.53, 0.077, yellow)
      box(0.65, 1.13, 0.645 * dir, 1.12, 0.06, 0.021, white)
      pane(0.65, 1.49, 0.61 * dir, 1.12, 0.53, 0.078, 0x435153)
      for (const x of [0.1, 1.19]) box(x, 1.47, 0.61 * dir, 0.061, 0.61, 0.09, steel)
    }
    pane(1.19, 1.49, 0, 0.065, 0.51, 1.2, 0x435153, -0.12)
    box(0.1, 1.22, 0, 0.08, 1.03, 1.19, steel)
    box(0.65, 1.79, 0, 1.25, 0.085, 1.38, yellow)
    box(-0.66, 0.97, 0, 0.97, 0.45, 1.07, 0x545e48)
    box(-0.66, 1.22, 0, 0.99, 0.063, 1.1, steel)
    drum(0.35, 1.87, 0, 0.19, 0.09, 0.19, steel)
    light(0.35, 1.972, 0, 0.14, 0.17, 0.14, 0xffac20)
  })
  const shade = contactPatch(scene, 3.8, 2.24, 0.66, terrain)
  return (cart, visible) => {
    root.visible = visible
    if (!visible) return shade.hide()
    const { x, z } = cart
    const h = terrain.height
    root.position.set(x, h(x, z), z)
    root.rotation.set(
      Math.atan2(h(x, z - 0.6) - h(x, z + 0.6), 1.2),
      0,
      Math.atan2(h(x + 0.84, z) - h(x - 0.84, z), 1.68),
    )
    shade(x, z, 0)
  }
}

function personnel(scene, terrain, textures) {
  const f = forge({ low: true })
  const people = []
  const cargo = new T.Group()
  cargo.name = 'Passagers d’Aurore'
  scene.add(cargo)
  const fittings = new T.Group()
  fittings.name = 'Équipements d’Aurore'
  scene.add(fittings)
  let steps, gate
  const crossbars = []
  const facing = new T.Quaternion()
  for (const k of [-1, 1]) {
    const bar = batch(scene, textures, 'Aurore • poignées de retenue', ({ box, drum }) => {
      for (const d of [-1, 1]) {
        drum(0.335 * d, 0, -0.221, 0.036, 0.46, 0.036, steel, Math.PI / 2)
        drum(0.335 * d, 0, -0.42, 0.046, 0.145, 0.046, yellow, Math.PI / 2)
        box(0.335 * d, 0, 0, 0.078, 0.11, 0.071, 0x292d2b)
      }
    })
    bar.position.set(k * 0.68, 2.22, -1.83)
    fittings.add(bar)
    crossbars.push(bar)
  }
  const incline = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(1, 0, 0),
    -Math.atan2(rearStep.depth, rearStep.height),
  )
  function gripRail(p) {
    if (p.clasp) {
      p.handle = { ...p.clasp, orientation: facing, close: 0.56 }
      return
    }
    if (p.brace) {
      p.handle = {
        point: p.holds[1],
        support: p.holds[0],
        side: 1,
        orientation: facing,
        weight: p.brace,
        close: 1,
      }
      return
    }
    const index = p.holds?.findIndex(Boolean)
    if (index >= 0 && p.holds.filter(Boolean).length === 1) {
      p.handle = {
        side: index ? 1 : -1,
        point: p.holds[index],
        orientation: incline,
        weight: p.reach,
        close: p.reach,
      }
    }
  }
  function actor(i, role) {
    const body = createWalker(f, scene, role)
    body.shadow = contactPatch(scene, 0.95, 0.78, 0.6, terrain)
    people[i] = body
    f.finish()
    return body
  }
  function pose(i, role, time, p) {
    const body = people[i] || actor(i, role)
    if (body.root.parent !== scene) scene.add(body.root)
    body.root.visible = true
    body.root.position.set(p.x, terrain.height(p.x, p.z) + (p.elevation ?? 0), p.z)
    // Les personnages regardent vers -Z dans le repère du modèle.
    body.root.rotation.y = p.yaw + Math.PI
    if (p.service) {
      // La clé est dans le repère du personnage debout. Reprojeter les
      // deux contacts réels du radiateur incliné dans ce repère.
      for (const key of ['target', 'support']) {
        const { x, y, z } = p.service[key]
        p.service[key] = body.root.worldToLocal(cargo.localToWorld(new T.Vector3(x, y, 3.95 + z)))
      }
    }
    gripRail(p)
    body.update(time, p)
    if (!p.elevation) body.shadow(p.x, p.z, -body.root.rotation.y)
  }
  return (s, near) => {
    for (const body of people) {
      if (!body) continue
      body.root.visible = false
      body.shadow.hide()
    }
    if (steps) steps.visible = false
    gate?.(null)
    cargo.visible = fittings.visible = false
    if (s.truckFault && s.inspectorTime > 0 && inspectorAccess(s) === null && near(s, 120)) {
      const p = inspectorPose(s)
      if (p.service) placeTruck(cargo, truckPose(s, terrain), terrain.height)
      pose(0, 'gunner', s.time, p)
    }
    const porter = beaconPorter(s)
    if (porter && near(porter, 120)) pose(4, 'loader', s.time, porter)
    const site = terrain.route[4]
    if (!near(site, 145)) return
    const truck = truckPose(s, terrain)
    if (!truck) return
    if (s.evacOrder) {
      cargo.visible = fittings.visible = true
      placeTruck(cargo, truck, terrain.height)
      fittings.position.copy(cargo.position)
      fittings.quaternion.copy(cargo.quaternion)
      const open = s.truckParked ? (s.time - (s.stopTime ?? s.time)) / 0.75 : 1 - s.parking * 8
      for (const bar of crossbars) bar.rotation.x = Math.min(1, Math.max(0, open)) * 1.47
      if (s.flood) {
        gate ??= tailgate(scene, terrain, textures, batch, fittings)
        gate(s)
      }
    }
    if (!s.flood && s.evacOrder && !s.evacuated && (s.boarding < 1 || (s.seating > 0 && s.seating < 1.2))) {
      steps ??= batch(scene, textures, 'Marchepied d’Aurore', ({ box }) => {
        const { start, depth, height, count } = rearStep
        box(0, height * count - 0.045, 3.46, 2.08, 0.09, 0.39, steel)
        // Même pente et même écart latéral que la main guidée.
        for (const k of [-1, 1]) {
          const x = k * 0.94
          box(
            x,
            1.28 + height * 1.5,
            start - depth * 1.5 - 0.24,
            0.046,
            0.048,
            Math.hypot(depth, height) * 3.18,
            yellow,
            Math.atan2(height, depth),
          )
          box(x, 2.33, 3.399, 0.047, 0.048, 0.329, yellow)
          for (const n of [1, 3]) box(x, height * n + 0.75, start - n * depth, 0.046, 1.5, 0.047, steel)
        }
        for (let n = 1; n <= count; n++) {
          const z = start - depth * n,
            y = height * n
          box(0, y - 0.045, z, 2.08, 0.09, depth, steel)
          box(0, y - 0.025, z + depth / 2, 2.08, 0.05, 0.022, yellow)
          for (const k of [-1, 1]) box(k * 0.98, y / 2, z, 0.065, y, 0.082, steel)
        }
      })
      steps.visible = true
      const base = terrain.height(truck.x, truck.z)
      const rear = terrain.height(
        truck.x - rearStep.start * Math.sin(truck.yaw),
        truck.z + rearStep.start * Math.cos(truck.yaw),
      )
      steps.position.set(truck.x, base, truck.z)
      steps.rotation.set(Math.atan2(base - rear, rearStep.start), -truck.yaw, 0, 'YXZ')
    }
    for (const [i, role] of ['gunner', 'driver', 'loader', 'commander'].entries()) {
      const person = evacueePose(s, i, truck, site)
      if (person) pose(i, role, s.time, person)
      else {
        const p = passengerPose(s, i, PROFILES[role].eyes / 1.64)
        if (!p) continue
        const body = people[i] || actor(i, role)
        if (body.root.parent !== cargo) cargo.add(body.root)
        body.root.visible = true
        body.root.position.set(p.x, p.y, p.z)
        body.root.rotation.y = p.yaw
        gripRail(p)
        body.update(s.time, p)
      }
    }
  }
}

export function fieldScenery(scene, terrain, textures) {
  let bridge, tower, tow, workers, shelters, maintenance, shop, flood
  const site = terrain.route[4],
    bridgePosition = bridgeSite(terrain)
  return (s, camera) => {
    if (s.workshop && s.trolley) shop ??= benchScene(scene, terrain, textures, batch)
    shop?.(s, !!(s.workshop && s.trolley && Math.abs(camera.position.z - 815) < 60))
    if (s.flood) flood ??= floodScene(scene, terrain, textures, batch)
    if (!flood && !s.interventions && !tower && !tow && !bridge && !workers && !shelters && !maintenance)
      return
    const near = (p, r) => s.interventions && Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < r
    flood?.(
      s,
      s.floodExercise ? (p, r) => Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < r : near,
    )
    const cart = serviceCart(s)
    const crossingRoad = !!cart && near(cart, 180)
    if (crossingRoad) maintenance ??= maintenanceCart(scene, terrain, textures)
    maintenance?.(cart, crossingRoad)
    if (near(terrain.route[1], 470)) tower ??= signalTower(scene, terrain, textures)
    if (near(bridgePosition, 540)) bridge ??= crossing(scene, terrain, textures)
    const visible = near({ x: s.towX, z: s.towZ }, textures.low ? 165 : 270)
    if (visible) tow ??= recovery(scene, terrain, textures)
    if (near(site, 290)) shelters ??= teamShelters(scene, terrain, textures)
    if (
      s.truckFault ||
      near(site, 145) ||
      (!s.floodExercise && s.flood && s.sampled && s.goal.task === 'crossing')
    )
      workers ??= personnel(scene, terrain, textures)
    tower?.(s, near)
    bridge?.(s, near)
    tow?.(s, !!visible)
    workers?.(s, near)
    shelters?.(s, near)
  }
}
