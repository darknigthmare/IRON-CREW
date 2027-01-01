import * as T from 'three'
import { crew } from './crew-mesh.js'
import { models } from './crew-hands.js'
import { PROFILES } from './crew-profiles.js'
import { group, colors } from './forge.js'
import { seats } from './seats.js'
import { rolesFor } from './crew-roles.js'

const { lerp, smoothstep } = T.MathUtils
const up = new T.Vector3(0, 1, 0),
  down = up.clone().negate()
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const sides = [-1, 1]
const TAU = Math.PI * 2
const ramp = (t, a, b) => smoothstep(t, a, b)

// Intersection de deux sphères. La direction de flexion choisit le demi-plan
// du coude ou du genou. Le segment distal ne peut pas se détacher du premier.
export function bendJoint(a, b, pole, upper, lower) {
  const axis = b.clone().sub(a)
  const d = T.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + 0.0001, upper + lower - 0.0001)
  axis.normalize()
  b.copy(a).addScaledVector(axis, d)
  const along = (upper * upper - lower * lower + d * d) / (2 * d)
  const bend = pole.clone().addScaledVector(axis, -axis.dot(pole))
  if (bend.lengthSq() < 1e-8) bend.crossVectors(axis, Math.abs(axis.x) < 0.8 ? vec(1) : up)
  return a
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, upper * upper - along * along)))
}

// Patron debout de la combinaison GLB. Les deux os par jambe sont liés en
// espace local afin de partager l'animation entre le hangar et les joueurs.
function skinLegs(suit) {
  const source = suit.getObjectByName('Coverall')
  if (!source) return []
  const g = source.geometry.clone()
  const pos = g.attributes.position
  const stand = g.morphAttributes.position[0]
  const weights = [],
    indices = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + stand.getX(i),
      y = pos.getY(i) + stand.getY(i),
      z = pos.getZ(i) + stand.getZ(i)
    pos.setXYZ(i, x, y, z)
    const hip = ramp(-y, 0.592, 0.869) * ramp(Math.abs(x), 0.008, 0.073)
    const knee = ramp(-y, 1.08, 1.257),
      j = x < 0 ? 1 : 3
    indices.push(0, j, j + 1, 0)
    weights.push(1 - hip, hip * (1 - knee), hip * knee, 0)
  }
  g.morphAttributes = {}
  g.computeVertexNormals()
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  const mesh = new T.SkinnedMesh(g, source.material)
  mesh.frustumCulled = false
  const pelvis = new T.Bone()
  pelvis.position.set(0, -0.714, 0.108)
  mesh.add(pelvis)
  const bones = [pelvis]
  const legs = sides.map((k) => {
    const thigh = new T.Bone(),
      shin = new T.Bone()
    thigh.position.set(k * 0.126, -0.714, 0.108)
    shin.position.set(0, -0.455, 0)
    mesh.add(thigh)
    thigh.add(shin)
    bones.push(thigh, shin)
    return { thigh, shin }
  })
  mesh.bind(new T.Skeleton(bones))
  mesh.castShadow = mesh.receiveShadow = source.receiveShadow
  source.parent.add(mesh)
  source.removeFromParent()
  return { legs, spine: pelvis }
}

export function createWalker(f, parent, role) {
  const root = group(parent),
    body = group(root)
  root.name = 'À pied · ' + PROFILES[role].name
  const scale = PROFILES[role].eyes / 1.64
  body.scale.setScalar(scale)
  const actor = crew(f, body, { x: 0, y: 1.64, z: -0.108 }, role, true)
  const { person, head, torso, gear, shoes } = actor
  let legs = [],
    spine
  const ready = actor.ready.then((ok) => {
    if (ok) ({ legs, spine } = skinLegs(actor.suit))
    return ok
  })
  const kit = models(f)
  const arms = sides.map((k) => {
    const upper = kit.upper.clone(),
      lower = kit.lower.clone(),
      hand = kit.grasp.clone()
    hand.scale.x = k
    person.add(upper, lower, hand)
    return { upper, lower, hand }
  })
  const wrench = group(arms[1].hand)
  f.bevel(wrench, colors.steel, 0, -0.045, 0, 0.022, 0.28, 0.018)
  for (const k of sides) f.bevel(wrench, colors.rim, k * 0.022, 0.106, 0, 0.016, 0.06, 0.02, 0, 0, -k * 0.3)
  const state = { time: 0, recoil: 0, radio: [] }
  const talk = { role, time: 0, text: 'En place à mon poste.' }
  function update(
    t,
    {
      stride = 0,
      motion = 'idle',
      talking = false,
      feet = null,
      lean = 0,
      reach = 0,
      crouch = 0,
      grip = 0,
      rim = 0,
      tool,
    } = {},
  ) {
    const moving = motion === 'walk',
      working = motion === 'repair'
    const cycle = (stride * TAU) / 1.24
    state.time = t
    state.radio.length = 0
    if (talking) {
      talk.time = t - (t % 0.96)
      state.radio.push(talk)
    }
    actor.animate(state, false)
    const dip = crouch + (working ? 0.38 : 0) + (moving ? 0.043 + 0.023 * Math.cos(cycle * 2) : 0.009)
    person.position.y = 1.64 - dip
    torso.rotation.x = -lean - (working ? 0.43 : moving ? 0.093 : 0)
    // L'axe du dos passe par les hanches. Le squelette des jambes garde
    // son repère même quand les épaules basculent vers le blindage.
    if (spine) {
      torso.position.copy(spine.position).applyQuaternion(torso.quaternion).negate().add(spine.position)
      spine.quaternion.copy(torso.quaternion)
      actor.suit.quaternion.copy(torso.quaternion).invert()
      actor.suit.position.copy(torso.position).negate().applyQuaternion(actor.suit.quaternion)
    }
    head.rotation.x += lean * 0.45 + 0.06 * Math.sin(t * 0.92)
    head.rotation.y += 0.105 * Math.sin(t * 1.6)
    gear.rotation.y = moving ? 0.064 * Math.sin(cycle) : 0
    wrench.visible = working || tool === 'wrench'
    sides.forEach((k, i) => {
      const swing = moving ? k * Math.cos(cycle) : 0
      const lift = moving ? 0.107 * Math.max(0, -k * Math.sin(cycle)) : 0
      const foot = feet?.[i]
      const ankle = vec(
        k * (0.139 + (foot?.spread ?? 0) / scale),
        -1.575 + dip + (foot ? foot.height / scale : lift),
        0.108 + (foot ? foot.offset / scale : swing * 0.299),
      )
      const hip = vec(k * 0.126, -0.714, 0.108)
      const knee = bendJoint(hip, ankle, vec(0.16 * k, 0, -1), 0.455, 0.421)
      if (legs[i]) {
        const { thigh, shin } = legs[i]
        thigh.quaternion.setFromUnitVectors(down, knee.clone().sub(hip).normalize())
        shin.quaternion
          .setFromUnitVectors(down, ankle.clone().sub(knee).normalize())
          .premultiply(thigh.quaternion.clone().invert())
      }
      shoes[i].position.copy(ankle)
      shoes[i].rotation.x = -lift * 1.7
      const { upper, lower, hand } = arms[i]
      const shoulder = vec(k * 0.192, -0.212, 0.106)
        .applyQuaternion(torso.quaternion)
        .add(torso.position)
      const wrist = vec(k * 0.232, -0.742 + 0.054 * Math.abs(swing), 0.023 - 0.226 * swing)
      if (working) wrist.set(k * 0.17, -0.482 + k * 0.08 * Math.sin(6 * t), -0.45)
      else if (motion === 'stop' || motion === 'forward')
        wrist.set(k * 0.358, motion === 'stop' ? 0.187 : 0.075 + 0.175 * Math.sin(4 * t), -0.201)
      else if (motion === 'left' || motion === 'right') {
        if (k === (motion === 'right' ? 1 : -1)) wrist.set(k * 0.74, -0.16 + 0.12 * Math.sin(3 * t), 0.01)
        else wrist.set(k * 0.21, 0.187, -0.177)
      }
      if (reach > 0)
        wrist.lerp(
          vec(k * 0.192, -0.317 + 0.216 * k * Math.sin(4.58 * t), -0.445 + 0.051 * k * Math.cos(4.58 * t)),
          reach,
        )
      if (grip > 0)
        wrist.lerp(
          vec(k * 0.375, Math.min(0.08, (rim - person.position.y * scale + 0.04) / scale), 0.007),
          grip,
        )
      const elbow = bendJoint(shoulder, wrist, vec(k * 0.45, -0.66, 0.47), 0.309, 0.273)
      upper.position.copy(shoulder)
      lower.position.copy(elbow)
      upper.quaternion.setFromUnitVectors(up, elbow.clone().sub(shoulder).normalize())
      lower.quaternion.setFromUnitVectors(up, wrist.clone().sub(elbow).normalize())
      hand.quaternion.setFromUnitVectors(vec(0, 0, -1), wrist.clone().sub(elbow).normalize())
      hand.position.copy(wrist).sub(vec(k * 0.044, -0.026, 0.109).applyQuaternion(hand.quaternion))
      for (const mesh of hand.children)
        if (mesh.morphTargetInfluences)
          mesh.morphTargetInfluences[0] = 0.24 + 0.62 * (motion === 'stop' ? 1 : reach)
    })
  }
  return { root, update, ready }
}

// Le guide au sol voit ses deux manches et le mouvement qu'interprète l'IA.
export function signalHands(f, scene) {
  let pair
  return (camera, signal, time) => {
    if (!signal && !pair) return
    if (!pair)
      pair = sides.map((k) => {
        const root = group(scene),
          palm = models(f).grasp.clone(),
          sleeve = models(f).lower.clone()
        palm.scale.x = k
        root.add(palm, sleeve)
        return { root, palm, sleeve, k }
      })
    for (const { root, palm, sleeve, k } of pair) {
      root.visible = !!signal
      if (!signal) continue
      root.quaternion.copy(camera.quaternion)
      root.position.copy(camera.position)
      const moving = signal === 'forward',
        angle = moving ? 0.45 + 0.73 * Math.sin(5.1 * time) : 1.24
      const elbow = sleeve.position.set(0.248 * k, -0.345, -0.211)
      const axis = vec(0.04 * k, 0.75 + 0.24 * Math.sin(angle), -0.64 + 0.24 * Math.sin(angle)).normalize()
      sleeve.quaternion.setFromUnitVectors(up, axis)
      palm.rotation.set(angle, 0, -0.17 * k)
      palm.position
        .copy(elbow)
        .addScaledVector(axis, 0.273)
        .sub(vec(k * 0.044, -0.026, 0.109).applyQuaternion(palm.quaternion))
      for (const mesh of palm.children)
        if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = moving ? 0.46 : 1
    }
  }
}

export const boardingDuration = 17.4
const routes = {
  driver: [-1, -2.445, 0.45, 1.915, 0],
  loader: [-1, -0.78, 0.748, 2.67, 1.5],
  gunner: [1, -0.78, 0.748, 2.67, 0.75],
  commander: [1, 0.767, 0.23, 3.39, 3.05],
}
export function boardingPose(role, time) {
  const [side, z, x, roof, delay] = routes[role]
  const t = time - delay,
    chief = role === 'commander',
    driver = role === 'driver'
  const approach = T.MathUtils.clamp(t / 3, 0, 1)
  const stride = approach * 2.15
  // Coordonnées des semelles au moment de la prise d'appui, en mètres.
  const path = [
    [2.24, 0],
    [1.97, 0.46],
    [1.92, 0.93],
    [1.68, 1.42],
  ]
  if (driver) path.push([1.22, 1.56], [0.827, roof])
  else {
    path.push([1.71, 1.84], [1.63, 2.267], [1.255, 2.658])
    if (chief) path.push([0.823, 2.8], [0.662, roof])
  }
  path.push([x, roof], [x, roof])
  const phase = Math.min(path.length - 1, Math.max(0, (t - 3) / 0.686))
  const progress = Math.floor(phase),
    u = phase - progress
  const sole = [0, 1].map((i) => {
    const n = progress - ((progress + i) % 2)
    const a = path[Math.max(0, n)]
    const b = path[Math.min(path.length - 1, n + 2)]
    const p = n === progress ? 0 : ramp(u, 0.04, 0.96)
    return [lerp(a[0], b[0], p), lerp(a[1], b[1], ramp(p, 0, 0.79)) + 0.129 * Math.sin(Math.PI * p)]
  })
  const along = (sole[0][0] + sole[1][0]) * 0.5
  const height = (sole[0][1] + sole[1][1]) * 0.5
  const stop = 3 + (path.length - 1) * 0.686
  const downAt = stop + 0.41
  const lower = ramp(t, downAt, downAt + 2.84)
  const turn = ramp(t, stop - 1.42, stop + 0.1)
  const reaching = ramp(t, 2.76, 3.42) * (1 - ramp(t, stop - 2.53, stop - 1.42))
  const lid = ramp(t, stop - 2.43, stop - 1.35) * (1 - ramp(t, downAt + 2.7, downAt + 3.68))
  const seated = downAt + 2.84
  const sink = roof + PROFILES[role].eyes - seats[role].y
  const tuck = 0.32 * Math.sin(Math.PI * lower)
  const squat = ramp(t, stop - 1.25, downAt + 0.16) * (1 - ramp(lower, 0.1, 0.48))
  const brace = ramp(t, stop - 1.65, stop - 0.18)
  const offset = driver ? ramp(lower, 0.73, 1) * 0.45 : 0
  return {
    x: side * (along - offset + (2.15 - stride)),
    y: height - sink * lower,
    z,
    yaw: ((side * Math.PI) / 2) * (1 - turn),
    lid,
    visible: t < seated,
    step: Math.floor(stride / 0.62) + progress,
    lower,
    stride,
    motion: t > 0 && t < 3 ? 'walk' : 'idle',
    reach: reaching,
    grip: brace * (1 - ramp(lower, 0.67, 0.91)),
    rim: roof - height + sink * lower,
    lean: reaching * 0.24 + tuck + 0.42 * squat,
    crouch: Math.abs(sole[0][1] - sole[1][1]) * 0.325 + 0.33 * squat + tuck * 0.34,
    feet:
      t < 3
        ? null
        : sole.map(([a, b], i) => {
            const slide = ramp(t, downAt - 0.38 + i * 0.39, downAt + 0.31 + i * 0.39)
            return {
              height: b - height + 0.122 * Math.sin(Math.PI * slide),
              spread: 0.288 * brace * (1 - slide),
              offset: (a - along) * (1 - turn) - 0.08 * Math.sin(Math.PI * slide),
            }
          }),
  }
}

export function handholds(f, root) {
  for (const [role, [side, z]] of Object.entries(routes)) {
    for (const y of [0.46, 0.93, 1.42, 1.84, 2.267]) {
      if (role === 'driver' && y > 1.42) continue
      const outer = (y < 1 ? 1.98 : y > 2 ? 1.66 : 1.74) * side
      const inner = (y < 1 ? 1.785 : 1.43) * side
      f.cable(
        root,
        colors.rim,
        [
          [inner, y - 0.1, z - 0.177],
          [outer, y - 0.027, z - 0.177],
          [outer, y - 0.027, z + 0.177],
          [inner, y - 0.1, z + 0.177],
        ],
        0.024,
      )
      f.bevel(root, colors.steel, outer, y - 0.021, z, 0.092, 0.035, 0.29)
    }
  }
}

export function boardCamera(camera, s, t) {
  const views = [
    [0, [7.1, 2.32, -8.7], [0.3, 1.25, -0.61]],
    [3.42, [5.45, 1.49, -6.2], [1, 1.22, -0.64]],
    [3.43, [-4.8, 1.08, -4.47], [-1.81, 1.58, -2.23]],
    [6.43, [-4.23, 3.1, -4.18], [-1.24, 2.32, -1.89]],
    [6.44, [4.44, 4.87, -3.93], [1, 2.94, -0.56]],
    [9.56, [3.32, 5.24, -3.02], [0.42, 2.88, -0.62]],
    [9.57, [-3.19, 5.86, -2.6], [-0.61, 3.05, -0.56]],
    [11.77, [-3.25, 5.89, -1.18], [-0.31, 2.92, -0.27]],
    [11.78, [3.16, 4.72, -0.83], [0.4, 4.15, 0.74]],
    [14.86, [2.16, 4.75, -0.56], [0.29, 3.27, 0.82]],
    [17.4, [1.34, 4.79, -0.62], [0.25, 3.3, 0.77]],
  ]
  if (s.vehicle === 'belierA') {
    views[6] = [9.57, [2.97, 5.86, -2.36], [0.66, 3.05, -0.56]]
    views[7] = [11.77, [2.43, 5.71, -1.67], [0.42, 3.02, -0.27]]
  }
  const n = views.findIndex((v) => v[0] >= t)
  const [end, b, d] = views[n < 1 ? 1 : n],
    [start, a, c] = views[n < 1 ? 0 : n - 1]
  const p = end - start < 0.05 ? 0 : ramp(t, start, end)
  const mix = (a, b) =>
    vec(...a)
      .lerp(vec(...b), p)
      .add(vec(s.x, s.y, s.z))
  camera.position.copy(mix(a, b))
  camera.lookAt(mix(c, d))
}

export const dialogue = [
  [0, 'commander', 'Équipage, à vos postes.'],
  [3.6, 'driver', 'Je prends la conduite.'],
  [7.4, 'gunner', 'Je descends en tourelle.'],
  [10.8, 'loader', 'Chargeur en place.'],
  [13.32, 'commander', 'Fermez les trappes.'],
  [16.12, 'commander', 'Tout le monde à bord.'],
]
export function boardingLine(t, vehicle) {
  return dialogue.findLast(([at, role]) => t >= at && rolesFor(vehicle).includes(role))
}

// Les acteurs extérieurs sont créés uniquement lorsqu'ils sont visibles.
// Pendant l'intro ils sont dans le repère du char, sinon dans le repère monde.
export function crowd(f, root, scene, hatch) {
  const walkers = new Map()
  const lids = { commander: hatch }
  for (const role of ['driver', 'gunner', 'loader']) lids[role] = root.getObjectByName('Accès ' + role)
  function ensure(key, role, parent) {
    if (!walkers.has(key)) {
      const actor = createWalker(f, parent, role)
      f.finish()
      actor.root.traverse((o) => {
        if (o.isMesh) o.castShadow = !f.low
      })
      walkers.set(key, actor)
    }
    return walkers.get(key)
  }
  function show(key, role, parent, x, y, z, yaw, t, pose) {
    const actor = ensure(key, role, parent)
    if (actor.root.parent !== parent) parent.add(actor.root)
    actor.root.visible = true
    actor.root.position.set(x, y, z)
    actor.root.rotation.y = yaw
    actor.update(t, pose)
  }
  const update = (s, view, height) => {
    for (const actor of walkers.values()) actor.root.visible = false
    const missing = new Set()
    const t = view.boarding
    const remote = (walkers, peer) => {
      for (const [role, w] of Object.entries(walkers || {})) {
        if (!peer) missing.add(role)
        if (!peer && view.vacant === role) continue
        if (Math.hypot(w.x - s.x, w.z - s.z) < 160)
          show((peer ? 'B' : 'A') + role, role, scene, w.x, height(w.x, w.z), w.z, -w.yaw, s.time, w)
      }
    }
    for (const [role, lid] of Object.entries(lids)) {
      if (role !== 'commander') lid.rotation.x = 0
      if (t == null || !rolesFor(s.vehicle).includes(role)) continue
      const pose = boardingPose(role, t)
      lid.rotation.x = pose.lid * (role === 'commander' ? 1.965 : -1.84)
      if (pose.visible) {
        missing.add(role)
        show('A' + role, role, root, pose.x, pose.y, pose.z, pose.yaw, t, {
          ...pose,
          talking: boardingLine(t, s.vehicle)?.[1] === role,
        })
      }
    }
    if (t == null) {
      remote(s.walkers, false)
      remote(s.platoon?.other?.walkers, true)
      const g = s.guide
      if (g) show('guide', 'loader', scene, g.x, g.y ?? height(g.x, g.z), g.z, -g.yaw, s.time, g)
    }
    return missing
  }
  update.prepare = (vehicle) =>
    Promise.all(rolesFor(vehicle).map((role) => ensure('A' + role, role, root).ready))
  return update
}
