import { personalize } from './base-personal.js'
import { handholds, crowd, signalHands, parkAngle } from './boarding.js'
import { terrainFor } from './terrain.js'
import { seats } from './seats.js'
import { PROFILES } from './crew-profiles.js'
import { parking } from './access.js'
import { animateSteps, cabinStrap, seatMotion } from './access-rig.js'
import * as T from 'three'
import { colors, forge, group, makeHull, makeTurret, paintSurface, quarter } from './armor.js'
import { sensor, automaticLoader } from './autoloader.js'
import { crew } from './crew-mesh.js'
import { glove } from './crew-hands.js'
import { dashboard } from './dashboard.js'
import { ceilingLight, serviceLighting } from './cabin-light.js'

const { rim, dark, black, rubber, steel, steelLight, cream, panel, paint, red, yellow } = colors
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

function shell(f, parent, x, y, z, ap) {
  const { round, turn } = f
  const body = group(parent, x, y, z)
  turn(body, 0x988151, 0, 0, 0, [
    [0, -0.183],
    [0.059, -0.181],
    [0.059, -0.157],
    [0.058, 0.061],
    [0.055, 0.073],
    [0.055, 0.084],
    [0.048, 0.088],
    [0, 0.089],
  ])
  for (const y of [-0.154, 0.066, 0.081]) round(body, 0xb9a069, 0, y, 0, 0.059, 0.006, 0.059)
  round(body, steel, 0, -0.191, 0, 0.015, 0.006, 0.015)
  round(body, 0xb9a069, 0, -0.18, 0, 0.062, 0.022, 0.062)
  round(body, dark, 0, 0.117, 0, 0.056, 0.069, 0.056)
  turn(body, ap ? 0x494848 : 0xb35e45, 0, 0, 0, [
    [0.055, 0.132],
    [0.054, 0.17],
    [0.049, 0.198],
    [0.041, 0.221],
    [0.028, 0.244],
    [0.011, 0.263],
    [0, 0.267],
  ])
  round(body, ap ? yellow : cream, 0, 0.12, 0, 0.059, 0.026, 0.059)
  return body
}

function loaderMechanism(f, turret) {
  const { box, round, sign } = f
  const rack = group(turret, -1.09, 2.085, -0.504)
  const reserve = []
  for (let i = 0; i < 9; i++) {
    const z = i * 0.148
    reserve.push(shell(f, rack, 0, 0.055, z, i % 2 === 0))
    round(rack, panel, 0, -0.026, z, 0.068, 0.062, 0.068)
  }
  box(rack, steel, 0.075, -0.026, 0.59, 0.023, 0.053, 1.398)
  box(rack, rubber, 0.094, 0.19, 0.59, 0.032, 0.046, 1.362)
  const caution = paintSurface(512, 96, (c) => {
    c.fillStyle = '#dca23d'
    c.fillRect(0, 0, 512, 96)
    c.translate(-40, 0)
    c.transform(1, 0, -0.6, 1, 0, 0)
    c.fillStyle = '#272c29'
    for (let i = 0; i < 12; i++) c.fillRect(i * 59, 0, 31, 96)
  })
  sign(rack, caution, 0.09, -0.026, 0.59, 1.31, 0.038, 0, quarter)
  const carriage = group(turret)
  const ap = shell(f, carriage, 0, 0, 0, true)
  const he = shell(f, carriage, 0, 0, 0, false)
  const grasp = group(carriage, 0, -0.059, 0)
  grasp.name = 'Prise du chargeur'
  const automatic = automaticLoader(f, turret, carriage, caution)
  let raised = 0
  return (s, dt, vacant) => {
    reserve.forEach((v, i) => {
      v.visible = i < s.ammo
    })
    const type = s.carried
    const loading = s.loading || 0
    raised = type ? Math.min(1, raised + dt * 3.64) : 0
    carriage.visible = Boolean(type || loading)
    ap.visible = type !== 'HE'
    he.visible = !ap.visible
    const a = raised
    const b = T.MathUtils.smoothstep(loading, 0.18, 0.81)
    const c = T.MathUtils.smoothstep(loading, 0.81, 1)
    carriage.position.set(
      -1.029 + 0.468 * a + 0.554 * b,
      2.105 + 0.11 * a - 0.042 * b,
      -1.168 + 0.021 * a + 1.425 * b - 0.231 * c,
    )
    carriage.rotation.x = -0.35 * a - 1.221 * b
    automatic(s)
    // Le berceau poursuit seul le transfert dès qu'il arrive à côté du siège.
    grasp.userData.weight =
      vacant || s.vehicle === 'belierA'
        ? 0
        : T.MathUtils.smoothstep(a, 0.08, 0.92) * (1 - T.MathUtils.smoothstep(loading, 0.23, 0.39))
    return grasp
  }
}

// Le verre et ses marques sont dans le monde, derrière les montants.
function windshield(f, parent, x, y, z, width) {
  const glass = paintSurface(512, 256, (c, w, h) => {
    const gradient = c.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, '#111e29ca')
    gradient.addColorStop(0.21, '#172e411c')
    gradient.addColorStop(0.61, '#5276760b')
    gradient.addColorStop(1, '#a2784969')
    c.fillStyle = gradient
    c.fillRect(0, 0, w, h)
    c.lineWidth = 1.1
    for (let i = 0; i < 870; i++) {
      const u = (i * 331) % w
      const v = ((i * 71) % (h - 1)) / h
      const dirt = v ** 4
      c.fillStyle = i % 2 ? '#f5ead12d' : '#2e2f2755'
      c.fillRect(u, h * (i % 5 === 0 ? 1 - dirt : dirt), 1.6, 1.6)
      if (i % 59 === 0) {
        c.strokeStyle = '#d9d3be22'
        c.beginPath()
        c.moveTo(u, v * h)
        c.lineTo(u + 10, v * h + 13)
        c.stroke()
      }
    }
  })
  const pane = f.sign(parent, glass, x, y, z, width, 0.433, 0, 0, true)
  pane.material.depthWrite = false
  pane.material.side = T.DoubleSide
}

function trim(f, parent, role, x, roof, z) {
  const { bevel: box, round, nut, cable } = f
  const driver = role === 'driver'
  const width = driver ? 0.69 : 0.334
  windshield(f, parent, x, roof - 0.233, z - 0.039, width * 2)
  // Trappe d'accès, durites et colliers de serrage.
  box(parent, panel, x, roof - 0.008, z + 0.099, 0.493, 0.073, 0.027)
  for (const k of [-1, 1]) {
    const end = x + k * (driver && k < 0 ? 0.863 : width - 0.057)
    nut(parent, paint, x + k * 0.233, roof - 0.008, z + 0.116, 0.008, 0.016, 0.008, quarter)
    round(parent, rubber, end, roof - 0.021, z + 0.296, 0.017, 0.645, 0.017, quarter)
    round(
      parent,
      k === 1 ? 0x805038 : steel,
      end - k * 0.031,
      roof - 0.019,
      z + 0.296,
      0.009,
      0.643,
      0.009,
      quarter,
    )
    for (let i = 0; i < 4; i++) {
      box(parent, dark, end - k * 0.011, roof - 0.004, z + 0.12 + i * 0.12, 0.077, 0.081, 0.023)
      box(parent, steel, end - k * 0.011, roof - 0.046, z + 0.12 + i * 0.12, 0.051, 0.009, 0.019)
    }
    // Deux faisceaux de part et d'autre du volet supérieur.
    const inset = x + k * (driver ? (k < 0 ? 0.862 : 0.481) : 0.296)
    for (let i = 0; i < 2; i++) {
      const px = inset - k * i * 0.017
      cable(
        parent,
        i ? steel : rubber,
        [
          [px, roof + 0.043, z + 0.592],
          [px, roof - 0.021, z + 0.431],
          [px, roof - 0.024, z + 0.182],
          [px, roof - 0.037, z + 0.093],
          [px, roof - 0.095, z + 0.072],
          [end + k * 0.058, roof - 0.123, z + 0.058],
        ],
        0.008,
      )
    }
    for (const nz of [0.158, 0.348]) {
      box(parent, panel, inset - k * 0.008, roof - 0.004, z + nz, 0.069, 0.089, 0.028)
      nut(parent, steel, inset - k * 0.026, roof - 0.053, z + nz, 0.009, 0.014, 0.009)
    }
    if (driver) {
      const dx = x + k * 0.369
      box(parent, dark, dx, roof - 0.008, z + 0.088, 0.211, 0.063, 0.045)
      for (let i = -3; i <= 3; i++) {
        box(parent, black, dx + i * 0.024, roof - 0.008, z + 0.116, 0.011, 0.041, 0.013, 0, 0, -0.33)
      }
    } else {
      const side = role === 'loader' ? -1 : 1
      if (k !== side) continue
      const dx = x + k * 0.376
      box(parent, panel, dx, roof - 0.223, z + 0.176, 0.077, 0.362, 0.31)
      for (let i = 0; i < 8; i++) {
        box(parent, black, dx - k * 0.041, roof - 0.117 - i * 0.018, z + 0.162, 0.007, 0.01, 0.183)
      }
      for (let i = 0; i < 3; i++) {
        round(
          parent,
          rubber,
          dx - k * 0.041,
          roof - 0.319,
          z + 0.11 + i * 0.072,
          0.029,
          0.047,
          0.029,
          0,
          0,
          quarter,
        )
        round(
          parent,
          i === 1 ? red : paint,
          dx - k * 0.068,
          roof - 0.319,
          z + 0.11 + i * 0.072,
          0.017,
          0.036,
          0.017,
          0,
          0,
          quarter,
        )
      }
    }
  }
}

function cabin(f, parent, role) {
  const { bevel: box, nut, round, sign } = f
  const { x, y, z, width, dash } = seats[role]
  const { animate, person, torso } = crew(f, parent, seats[role], role)
  const strap = cabinStrap(f, parent, role)
  const instruments = dashboard(f, parent, role, ...dash, width)
  const hands = []
  const plaques = []
  const short = role === 'commander'
  if (!short) {
    const center = { driver: 'PILOTAGE', gunner: 'POINTAGE', loader: 'MAGASIN' }[role]
    const notices = ['BL-04', 'BL-04 A'].map((id) =>
      paintSurface(768, 72, (c) => {
        c.fillStyle = '#161d1c'
        c.fillRect(0, 0, 768, 72)
        c.fillStyle = '#d5d3c7'
        c.textAlign = 'center'
        c.font = 'bold 42px monospace'
        c.fillText(id + '   /   ' + center, 384, 51)
      }),
    )
    const roof = role === 'driver' ? 1.71 : 2.447
    box(parent, black, x, roof, dash[2], width, 0.071, 0.121)
    trim(f, parent, role, x, roof, dash[2])
    // Plafonnier encastré et carter au-dessus du viseur.
    box(parent, panel, x, roof + 0.013, dash[2] + 0.281, 0.45, 0.046, 0.179)
    box(parent, black, x, roof - 0.011, dash[2] + 0.275, 0.301, 0.02, 0.121)
    ceilingLight(f, parent, role, x, roof, dash[2] + 0.275)
    for (let i = -3; i <= 3; i++)
      box(parent, steel, x + i * 0.038, roof - 0.028, dash[2] + 0.275, 0.008, 0.009, 0.107)
    for (const k of [-1, 1]) {
      nut(parent, steel, x + k * 0.204, roof - 0.012, dash[2] + 0.271, 0.011, 0.029, 0.011)
      box(parent, panel, x + k * (width / 2 + 0.033), dash[1] - 0.12, dash[2], 0.067, 0.32, 0.115)
    }
    for (const notice of notices)
      plaques.push(sign(parent, notice, x, roof - 0.008, dash[2] + 0.115, 0.452, 0.045))
    for (const side of [-1, 1]) {
      const wall = x + side * (role === 'driver' ? 0.69 : 0.334)
      box(parent, rubber, wall, y, dash[2], 0.064, 0.502, 0.156)
      box(parent, panel, wall + 0.009, y, dash[2] + 0.058, 0.059, 0.502, 0.061)
      for (let i = -2; i < 3; i++) {
        nut(parent, steelLight, wall + 0.01, y + 0.09 * i, dash[2] + 0.094, 0.009, 0.008, 0.009, quarter)
      }
    }
  }
  for (const side of [-1, 1]) {
    const dx = short ? 0.258 : role === 'driver' ? 0.385 : 0.284
    const arm = glove(
      f,
      parent,
      side,
      x + dx * side,
      y - (short ? 0.238 : 0.225),
      z - (short ? 0.271 : 0.384),
      seats[role],
    )
    hands.push(arm)
    if (!short) {
      const ax = x + side * (role === 'driver' ? (side < 0 ? 0.797 : 0.64) : 0.445)
      const depth = z - 0.213
      box(parent, panel, ax, y - 0.259, depth, 0.12, 0.176, 0.487)
      round(parent, rubber, ax, y - 0.164, depth, 0.023, 0.343, 0.023, quarter)
      for (const off of [-0.168, 0.168]) {
        round(parent, steel, ax, y - 0.183, depth + off, 0.021, 0.056, 0.021)
      }
    }
  }
  return (s, dt, active, steer, compact, vacant, grasp, sequence, beginner) => {
    if (plaques.length) {
      plaques[1].visible = s.vehicle === 'belierA'
      plaques[0].visible = !plaques[1].visible
    }
    person.visible = !vacant
    const lift = short && !sequence ? 0.715 * clamp((s.hatch - 0.34) / 0.66, 0, 1) : 0
    person.position.y = y + lift
    const action = strap(s, lift, sequence)
    if (!vacant) animate(s, active, lift / 0.715, steer, seatMotion(s, role))
    hands.forEach(({ control, grip, pose }, i) => {
      const angle = role === 'driver' ? 0.118 * clamp(s.speed / 7, -1, 1) + steer * (1 - 2 * i) : 0
      control.rotation.x = -angle - s.recoil * 0.07
      grip.visible = !vacant
      pose(
        grip,
        lift,
        action(i ? 1 : -1) ?? (role === 'loader' && i === 1 ? grasp : null),
        torso,
        sequence,
        s,
      )
    })
    instruments(s, dt, active, compact, beginner)
    return lift
  }
}

// Panier solidaire de la tourelle, appuis indépendants des glissières de culasse.
function basket(f, mechanism) {
  mechanism.name = 'Panier de tourelle'
  const { round, rim: hoop, bevel, nut, box } = f
  round(mechanism, panel, 0, 1.049, 0, 1.287, 0.038, 1.287)
  hoop(mechanism, rubber, 0, 1.085, 0, 1.205, 1.205, 0.214, quarter)
  for (const k of [-1, 1]) {
    const pad = group(mechanism, k * 0.55, k === 1 ? 1.21 : 1.16, -0.905)
    pad.rotation.y = -k * 0.6
    bevel(pad, rim, 0, -0.021, 0, 0.616, 0.026, 0.316)
    for (let i = 0; i < 14; i++) box(pad, steel, i * 0.043 - 0.28, -0.004, 0, 0.023, 0.008, 0.29)
    for (const u of [-1, 1]) {
      round(pad, panel, u * 0.213, -0.08, 0, 0.027, 0.136, 0.027)
      nut(pad, black, u * 0.213, -0.004, 0.126, 0.012, 0.009, 0.012)
    }
    // Patins de guidage sous la culasse, à sa hauteur d'origine.
    bevel(mechanism, rubber, k * 0.243, 1.825, -0.686, 0.322, 0.04, 0.049)
    for (let i = 0; i < 3; i++)
      nut(mechanism, steel, k * (0.117 + i * 0.113), 1.843, -0.686, 0.019, 0.016, 0.019)
    bevel(mechanism, rim, k * 0.291, 1.438, -0.686, 0.045, 0.749, 0.089)
  }
  for (const [z, y] of [
    [0.405, 1.79],
    [0.941, 2.073],
  ]) {
    bevel(mechanism, rim, 0.23, y - 0.033, z, 0.648, 0.042, 0.378)
    for (let i = 0; i < 8; i++)
      box(mechanism, steel, 0.23, y - 0.006, z - 0.147 + i * 0.042, 0.591, 0.012, 0.017)
    for (const side of [-1, 1])
      round(mechanism, panel, 0.23 + side * 0.264, (y + 1.01) / 2, z, 0.028, y - 1.11, 0.028)
  }
}

// Même châssis, mêmes axes et même trappe pour les transitions intérieur/extérieur.
// Seul le visage du joueur est caché depuis ses propres yeux.
export function createTank(scene, options = {}) {
  const root = group(scene)
  root.name = 'VBC Bélier 04'
  const turret = group(root)
  const f = forge(options)
  const tracks = makeHull(root, f)
  const rail = handholds(f, root)
  const updatePersonal = options.exterior ? null : personalize(f, root, turret)
  const { gun, pitch, hatch, markings } = makeTurret(turret, f)
  turret.userData.contactPart = 'Tourelle'
  gun.userData.contactPart = 'Tube'
  for (const item of turret.children)
    if (item.userData.armor && item.position.y === 0 && item.position.z > 0.7)
      item.userData.contactPart = 'Tourelleau'
  const march = crowd(f, root, scene, hatch, options.exterior)
  function park(s, t) {
    const weight = t == null ? parking(s) : 0
    const yaw = t == null ? T.MathUtils.lerp(-s.turret, -0.164, weight) : parkAngle(t)
    rail.rotation.y = t == null ? -0.164 * weight : yaw
    turret.rotation.y = yaw
    pitch.rotation.x = s.elevation * (1 - weight)
    animateSteps(rail.steps, s, t)
  }
  if (options.exterior) {
    f.finish()
    return {
      root,
      update(s) {
        root.position.set(s.x, s.y, s.z)
        root.rotation.set(s.pitch, -s.yaw, s.roll, 'YXZ')
        park(s, null)
        gun.position.z = 0.254 * s.recoil
        hatch.rotation.x = s.hatch * 1.965
        markings(s.vehicle === 'belierA')
        f.coating(s.livery)
        tracks(s, true)
        march(s, {}, terrainFor(s.mapId).height, null, turret.rotation.y)
      },
    }
  }
  const hands = signalHands(f, scene)
  const optics = sensor(f, turret)
  const mechanism = group(turret)
  basket(f, mechanism)
  mechanism.userData.contactPart = mechanism.name
  const load = loaderMechanism(f, mechanism)
  const cabins = Object.keys(seats).map((role) => {
    const station = group(role === 'driver' ? root : turret)
    station.name = role
    station.userData.contactPart = 'Poste ' + PROFILES[role].name
    return { role, station, update: cabin(f, station, role) }
  })
  f.finish()
  const lamp = options.low ? null : new T.PointLight(0xffcc88, 0.18, 1.28)
  if (lamp) {
    lamp.name = 'Éclairage de bord'
    scene.add(lamp)
  }
  const illuminate = serviceLighting(root, lamp)
  const pivot = new T.Object3D()
  const q = new T.Quaternion()
  const relative = new T.Euler()
  // Dans le repère du char, le décalage d’orbite reste constant, même
  // quand la caisse passe de +π à −π dans la bande de replay.
  function orbit(s, rotation) {
    return { heading: rotation + s.yaw, lead: 0.72 * Math.abs(Math.sin(rotation - s.turret)) }
  }

  function update(s, role, view, dt, camera) {
    f.coating(s.livery)
    optics(s)
    updatePersonal?.(s, role)
    markings(s.vehicle === 'belierA')
    root.position.set(s.x, s.y, s.z)
    root.rotation.set(s.pitch, -s.yaw, s.roll, 'YXZ')
    park(s, view.boarding)
    gun.position.z = 0.254 * s.recoil
    hatch.rotation.x = s.hatch * 1.965
    // Le simulateur filtre déjà le braquage. Inférer la consigne à partir du
    // dernier cap faisait bouger les mains du conducteur en pause et au rembobinage.
    const vacantRoles = march(s, view, terrainFor(s.mapId).height, camera, turret.rotation.y)
    const steer = 0.32 * clamp(s.steering ?? 0, -1, 1)
    const outside = role === 'outside' || !!march.eyes || !!view.diagnose
    hands(camera, outside && view.vacant && s.handSignal, s.time)
    const optic = !march.eyes && role === 'gunner' && view.optic
    tracks(s, outside)
    // Les cloisons isolent le conducteur et les postes de tourelle. Leur
    // intérieur reste visible à pied à travers les sabords et l'écoutille.
    const crewBay =
      !optic &&
      (role === 'gunner' ||
        role === 'loader' ||
        (role === 'commander' && view.pitch < -0.55) ||
        (outside && camera.position.distanceToSquared(root.position) < 70))
    mechanism.visible = crewBay
    const grasp = load(s, dt, view.vacant === 'loader' || vacantRoles.has('loader'))
    let lift = 0
    for (const cabin of cabins) {
      const active = cabin.role === (march.eyes ?? role)
      cabin.station.visible =
        cabin.role === 'driver'
          ? active || outside
          : cabin.role === 'commander'
            ? (outside || role !== 'driver') && !optic
            : crewBay
      if (cabin.role === 'loader' && s.vehicle === 'belierA') cabin.station.visible = false
      if (cabin.station.visible) {
        lift += cabin.update(
          s,
          dt,
          active && !view.portrait,
          steer,
          camera.aspect < 1,
          cabin.role === view.vacant || vacantRoles.has(cabin.role),
          grasp,
          march.sequence[cabin.role],
          view.beginner,
        )
      }
    }
    march.measure()
    const seat = seats[role]
    illuminate(s, role, seat && !optic && (role !== 'commander' || lift < 0.05))
    // La même source éclaire la main dans le hangar puis le poste.
    // On garde ainsi un nombre constant de lumières dans les shaders.
    if (lamp && march.lamp) {
      march.lamp.localToWorld(lamp.position.set(0, 0, 0.19))
      lamp.color.setHex(0xffdb9c)
      lamp.intensity = 0.23
    }
    if (!seat || march.eyes || view.diagnose) return
    const shake = view.shake || 0
    const jolt = view.stable ? 0 : (s.engine ? 0.0008 : 0) + Math.abs(s.speed) * 0.00029 + 0.012 * shake
    const bob = Math.sin(68 * s.time) * jolt
    const mount = optic ? pitch : role === 'driver' ? root : turret
    mount.updateWorldMatrix(true, false)
    q.setFromRotationMatrix(mount.matrixWorld)
    if (optic) {
      // La simulation garde le pivot optique sur la verticale de la caisse.
      pivot.position.set(0, 0, -5.65).applyQuaternion(q)
      camera.position.set(s.x, s.y + 2.23, s.z).add(pivot.position)
    } else {
      camera.position.set(seat.x, seat.y + bob + (role === 'commander' ? lift : 0), seat.z)
      camera.position.applyMatrix4(mount.matrixWorld)
    }
    if (role === 'commander' && lamp?.intensity)
      lamp.position.set(seat.x, seat.y + 0.134, seat.z - 0.183).applyMatrix4(mount.matrixWorld)
    if (view.portrait) {
      // The short arc stays between the visor and the crew member, even
      // while the commander's head rises through the hatch.
      const chief = role === 'commander'
      const distance = chief ? 0.372 : 0.49
      const angle = chief
        ? view.yaw
        : role === 'driver'
          ? view.yaw - 0.26
          : (role === 'gunner' ? 0.17 : -0.17) + view.yaw * 0.56
      relative.set(-0.15 + view.pitch, Math.PI - angle, 0, 'YXZ')
      camera.quaternion.copy(q).multiply(pivot.quaternion.setFromEuler(relative))
      camera.position.add(pivot.position.set(0, chief ? -0.013 : -0.067, 0.027).applyQuaternion(q))
      camera.position.add(pivot.position.set(0, 0, distance).applyQuaternion(camera.quaternion))
      return
    }
    const look = optic ? 0 : view.yaw
    const tilt = optic ? 0 : view.pitch
    relative.set(tilt + bob * 0.48, -look, Math.cos(s.time * 17) * jolt * 0.44, 'YXZ')
    camera.quaternion.copy(q).multiply(pivot.quaternion.setFromEuler(relative))
  }
  return { root, update, orbit, prepareBoarding: march.prepare }
}
