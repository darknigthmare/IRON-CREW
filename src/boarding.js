import * as T from 'three'
import { crew } from './crew-mesh.js'
import { models } from './crew-hands.js'
import { PROFILES } from './crew-profiles.js'
import { group, colors } from './forge.js'
import { approachLength, approachPose, walkingFeet } from './footwork.js'
import { seats } from './seats.js'
import { inspectorAccess } from './interventions.js'
import { rolesFor } from './crew-roles.js'

const { lerp, smoothstep } = T.MathUtils
const up = new T.Vector3(0, 1, 0),
  down = up.clone().negate()
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const sides = [-1, 1]
const soleDepth = 0.0635
const thighLength = 0.455,
  shinLength = 0.421
const ramp = (t, a, b) => smoothstep(t, a, b)

// Intersection de deux sphères. La direction de flexion choisit le demi-plan
// du coude ou du genou. Le segment distal ne peut pas se détacher du premier.
export function bendJoint(a, b, pole, upper, lower) {
  const axis = b.clone().sub(a)
  const d = T.MathUtils.clamp(axis.length(), Math.abs(upper - lower) + 0.0001, upper + lower - 0.0001)
  if (axis.lengthSq() < 1e-14) axis.copy(down)
  else axis.normalize()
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
  if (!source) return { legs: [] }
  const g = source.geometry.clone()
  const pos = g.attributes.position
  const stand = g.morphAttributes.position[0]
  const weights = [],
    indices = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + stand.getX(i),
      y = pos.getY(i) + stand.getY(i),
      z = pos.getZ(i) + stand.getZ(i)
    // La forme debout de la tenue écarte les mollets. Recentrer le tissu
    // sur les os au repos (genou à 0,156 m, bas du pantalon à 0,188 m).
    const spread = 0.03 * ramp(-y, 0.92, 1.169) + 0.032 * ramp(-y, 1.169, 1.527)
    pos.setXYZ(i, x - Math.sign(x) * spread, y, z)
    const hip = ramp(-y, 0.592, 0.869) * Math.max(ramp(Math.abs(x), 0.008, 0.073), ramp(-y, 0.822, 0.936))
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
  const shafts = shoes.map((shoe) => shoe.getObjectByName('Tige'))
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
      steps: stepCount,
      stepLength,
      walkWeight = 1,
      holds,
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
    const steps = feet ?? (moving ? walkingFeet(stride, stepCount, stepLength) : null)
    const swing = steps && moving ? (steps[1].offset - steps[0].offset) / 0.62 : 0
    state.time = t
    state.radio.length = 0
    if (talking) {
      talk.time = talking === true ? t - (t % 0.96) : talking[0]
      talk.text = talking === true ? 'En place à mon poste.' : talking[2]
      state.radio.push(talk)
    }
    actor.animate(state, false)
    let dip = crouch + (working ? 0.38 : 0) + 0.009 + 0.045 * swing * swing
    // Si la jambe d'appui est en extension, abaisser le bassin avant de
    // résoudre les genoux. Sinon le solveur décolle la semelle du barreau.
    const rest = 1.64 - 0.714 - soleDepth
    for (const foot of steps ?? []) {
      const dx = 0.013 + (foot.spread ?? 0) / scale
      const dz = foot.offset / scale
      const reachY = Math.sqrt(Math.max(0, (thighLength + shinLength - 0.006) ** 2 - dx * dx - dz * dz))
      dip = Math.max(dip, rest - foot.height / scale - reachY)
    }
    person.position.y = 1.64 - dip
    torso.rotation.x = -lean - (working ? 0.43 : moving ? 0.093 * walkWeight : 0)
    // L'axe du dos passe par les hanches. Le squelette des jambes garde
    // son repère même quand les épaules basculent vers le blindage.
    const pelvis = spine?.position ?? vec(0, -0.714, 0.108)
    torso.position.copy(pelvis).applyQuaternion(torso.quaternion).negate().add(pelvis)
    if (spine) {
      spine.quaternion.copy(torso.quaternion)
      actor.suit.quaternion.copy(torso.quaternion).invert()
      actor.suit.position.copy(torso.position).negate().applyQuaternion(actor.suit.quaternion)
    }
    head.rotation.x += lean * 0.45 + 0.06 * Math.sin(t * 0.92)
    head.rotation.y += 0.105 * Math.sin(t * 1.6)
    gear.rotation.y = 0.064 * swing
    wrench.visible = working || tool === 'wrench'
    sides.forEach((k, i) => {
      const foot = steps?.[i]
      const ankle = vec(
        k * (0.139 + (foot?.spread ?? 0) / scale),
        soleDepth - 1.64 + dip + (foot?.height ?? 0) / scale,
        0.108 + (foot?.offset ?? 0) / scale,
      )
      const hip = vec(k * 0.126, -0.714, 0.108)
      const knee = bendJoint(hip, ankle, vec(0.16 * k, 0, -1), thighLength, shinLength)
      if (legs[i]) {
        const { thigh, shin } = legs[i]
        thigh.quaternion.setFromUnitVectors(down, knee.clone().sub(hip).normalize())
        shin.quaternion
          .setFromUnitVectors(down, ankle.clone().sub(knee).normalize())
          .premultiply(thigh.quaternion.clone().invert())
      }
      shoes[i].position.copy(ankle)
      shoes[i].rotation.set(foot?.roll ?? 0, (foot?.yaw ?? 0) - k * 0.064, 0, 'YXZ')
      // La semelle garde son assiette sur l'appui. Le cuir et les lacets
      // suivent le tibia, même quand le genou se plie au-dessus du pied.
      const towardsKnee = knee
        .clone()
        .sub(ankle)
        .normalize()
        .applyQuaternion(shoes[i].quaternion.clone().invert())
      shafts[i].quaternion.setFromUnitVectors(up, towardsKnee)
      const { upper, lower, hand } = arms[i]
      const shoulder = vec(k * 0.192, -0.212, 0.106)
        .applyQuaternion(torso.quaternion)
        .add(torso.position)
      const wrist = vec(k * 0.232, -0.742 + 0.054 * Math.abs(swing), 0.023 - 0.226 * k * swing)
      if (working) wrist.set(k * 0.17, -0.482 + k * 0.08 * Math.sin(6 * t), -0.45)
      else if (motion === 'stop' || motion === 'forward')
        wrist.set(k * 0.358, motion === 'stop' ? 0.187 : 0.075 + 0.175 * Math.sin(4 * t), -0.201)
      else if (motion === 'left' || motion === 'right') {
        if (k === (motion === 'right' ? 1 : -1)) wrist.set(k * 0.74, -0.16 + 0.12 * Math.sin(3 * t), 0.01)
        else wrist.set(k * 0.21, 0.187, -0.177)
      }
      if (reach > 0) {
        const hold = holds?.[i]
        const target = hold
          ? vec((k * 0.132) / scale, hold.y / scale - person.position.y, 0.108 + hold.z / scale)
          : vec(k * 0.182, -0.43 + (k > 0 ? 0.065 * Math.sin(5.2 * t) : 0), -0.405)
        wrist.lerp(target, reach)
      }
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
          mesh.morphTargetInfluences[0] = motion === 'stop' ? 1 : 0.48 - 0.4 * Math.max(reach, grip)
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
  driver: [-1, -2.445, 0.45, 1.831, 0],
  loader: [-1, -0.78, 0.748, 2.61, 1.5],
  gunner: [1, -0.78, 0.748, 2.61, 0.75],
  commander: [1, 0.767, 0.23, 3.31, 3.05],
}
const stairs = [
  [1.98, 0.46],
  [1.98, 0.93],
  [1.74, 1.42],
  [1.74, 1.84],
  [1.66, 2.267],
]
const stepTime = 0.686
const lastRail = (role) => (role === 'driver' ? [1.459, 1.826] : [1.354, 2.669])
function accessPath(role) {
  const [, , x, roof] = routes[role]
  // La pointe dépasse du marchepied. Les crampons sous la voûte prennent
  // appui sur la face supérieure, 3,5 mm sous la cote de chaque poignée.
  const path = [[2.24, 0]]
  for (const [at, y] of stairs) {
    if (role === 'driver' && y > 1.42) break
    path.push([at + 0.058, y - 0.0035])
  }
  if (role === 'driver') path.push([1.22, 1.56], [0.869, roof])
  else {
    path.push([1.255, 2.61])
    if (role === 'commander') path.push([0.87, 2.8], [0.705, roof])
  }
  path.push([x, roof], [x, roof])
  return path
}
const paths = Object.fromEntries(Object.keys(routes).map((role) => [role, accessPath(role)]))

export function boardingPose(role, time) {
  const [side, z, x, roof, delay] = routes[role]
  const t = time - delay
  const approach = approachPose(t)
  const path = paths[role]
  const last = path.length - 1
  const phase = T.MathUtils.clamp((t - 3) / stepTime, 0, last)
  const progress = Math.floor(phase),
    u = phase - progress
  const stop = 3 + last * stepTime
  const downAt = stop + 0.41
  const lower = ramp(t, downAt, downAt + 2.84)
  const turn = ramp(t, stop - 1.42, stop)
  const yaw = ((side * Math.PI) / 2) * (1 - turn)
  const hipWidth = (0.139 * PROFILES[role].eyes) / 1.64
  const rimWidth = role === 'commander' ? 0.48 : 0.431

  // Les contacts sont dans le repère du char. Même pendant le pivot, le
  // pied porteur reste sur la tôle pendant que l'autre franchit l'ouverture.
  const contact = (index, k) => {
    const n = T.MathUtils.clamp(index, 0, last)
    const [a, y] = path[n]
    if (n >= last - 1) return [side * x + k * rimWidth, y, 0, 0]
    return [side * a, y, -side * k * hipWidth, (side * Math.PI) / 2]
  }
  const soles = sides.map((k) => {
    const parity = k === side ? last % 2 : 1 - (last % 2)
    const n = progress - ((progress + parity) % 2)
    const a = contact(n, k),
      b = contact(n + 2, k)
    const p = n === progress ? 0 : ramp(u, 0.04, 0.96)
    const lift = Math.sin(Math.PI * p)
    return {
      x: lerp(a[0], b[0], p) + side * 0.06 * lift * (1 - turn),
      y: lerp(a[1], b[1], ramp(p, 0, 0.84)) + 0.121 * lift,
      z: lerp(a[2], b[2], p),
      yaw: lerp(a[3], b[3], p),
    }
  })
  const along = (soles[0].x + soles[1].x) / 2
  const height = (soles[0].y + soles[1].y) / 2
  const centerZ = (soles[0].z + soles[1].z) / 2
  // Prises alternées. La main reste sur la même barre pendant la poussée,
  // puis rejoint la suivante. Lâcher la dernière prise avant de se relever.
  const handrails = [...stairs.slice(2, role === 'driver' ? 3 : undefined), lastRail(role)]
  const reaching = ramp(t, 2.61, 3.16) * (1 - ramp(phase, handrails.length - 0.33, handrails.length + 0.76))
  const holds = sides.map((k) => {
    const f = T.MathUtils.clamp(phase - 0.83 + k * 0.31, 0, handrails.length - 1)
    const n = Math.floor(f)
    const a = handrails[n],
      b = handrails[Math.min(n + 1, handrails.length - 1)]
    const p = ramp(f - n, 0.12, 0.83)
    return { y: lerp(a[1], b[1], p) - height + 0.01, z: lerp(a[0], b[0], p) + 0.073 - side * along }
  })
  const lid = ramp(t, stop - 2.43, stop - 1.35) * (1 - ramp(t, downAt + 2.7, downAt + 3.68))
  const seated = downAt + 2.84
  const sink = roof + PROFILES[role].eyes - seats[role].y
  const tuck = 0.32 * Math.sin(Math.PI * lower)
  const squat = ramp(t, stop - 1.25, downAt + 0.16) * (1 - ramp(lower, 0.1, 0.48))
  const brace = ramp(t, stop - 1.65, stop - 0.18)
  const sit = ramp(lower, 0.73, 1)
  return {
    x: lerp(along, seats[role].x, sit) + side * (approachLength - approach.stride),
    y: height - sink * lower,
    z: lerp(z + centerZ, seats[role].z, sit),
    yaw,
    lid,
    visible: t < seated,
    step: approach.step + progress,
    metal: progress > 0,
    lower,
    stride: approach.stride,
    motion: t > 0 && t < 3 ? 'walk' : 'idle',
    walkWeight: ramp(approach.stride, 0, 0.25) * (1 - ramp(approach.stride, 1.9, approachLength)),
    holds,
    reach: reaching,
    grip: brace * (1 - ramp(lower, 0.67, 0.91)),
    rim: roof - height + sink * lower,
    lean: reaching * 0.34 + tuck + 0.54 * squat + 0.17 * turn * (1 - ramp(lower, 0.01, 0.25)),
    crouch: Math.abs(soles[0].y - soles[1].y) * 0.325 + 0.33 * squat + tuck * 0.34,
    feet:
      t < 3
        ? approach.feet
        : soles.map((shoe, i) => {
            const dx = shoe.x - along,
              dz = shoe.z - centerZ
            const slide = ramp(t, downAt - 0.38 + i * 0.32, downAt + 0.18 + i * 0.32)
            return {
              height: shoe.y - height + 0.122 * Math.sin(Math.PI * slide),
              spread: (sides[i] * (Math.cos(yaw) * dx - Math.sin(yaw) * dz) - hipWidth) * (1 - slide),
              offset: Math.sin(yaw) * dx + Math.cos(yaw) * dz - 0.08 * Math.sin(Math.PI * slide),
              yaw: shoe.yaw - yaw,
            }
          }),
  }
}

export function handholds(f, root) {
  for (const [role, [side, z]] of Object.entries(routes)) {
    // Dernière poignée au-dessus du flanc, juste avant le toit.
    const [barX, barY] = lastRail(role)
    const anchor = role === 'driver' ? 1.14 : 1.29
    f.cable(
      root,
      colors.rim,
      [
        [anchor * side, barY - 0.21, z - 0.166],
        [barX * side, barY, z - 0.166],
        [barX * side, barY, z + 0.166],
        [anchor * side, barY - 0.21, z + 0.166],
      ],
      0.021,
    )
    for (const [at, y] of stairs) {
      if (role === 'driver' && y > 1.42) continue
      const outer = at * side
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
  [10.8, 'loader', 'Je passe la trappe.'],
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
    const line = t == null ? null : boardingLine(t, s.vehicle)
    const remote = (walkers, peer) => {
      for (const [role, w] of Object.entries(walkers || {})) {
        if (!peer) missing.add(role)
        if (!peer && view.vacant === role) continue
        if (Math.hypot(w.x - s.x, w.z - s.z) < 160)
          show(
            (peer ? 'B' : 'A') + role,
            role,
            scene,
            w.x,
            height(w.x, w.z),
            w.z,
            -(w.heading ?? w.yaw),
            s.time,
            w,
          )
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
          talking: line?.[1] === role && line,
        })
      }
    }
    if (t == null) {
      // Même acteur que dans l'introduction, en sens inverse à la sortie.
      // L'équipe au sol le reprend exactement au dernier appui du flanc.
      const access = inspectorAccess(s)
      if (access !== null) {
        const first = routes.gunner[4] + 3
        const closed = first + (paths.gunner.length - 1) * stepTime + 0.41 + 3.68
        const pose = boardingPose('gunner', lerp(closed, first, access))
        lids.gunner.rotation.x = -1.84 * pose.lid
        if (pose.visible) {
          missing.add('gunner')
          show('Agunner', 'gunner', root, pose.x, pose.y, pose.z, pose.yaw, s.time, pose)
        }
      } else if (s.truckFault && s.inspectorTime > 0) missing.add('gunner')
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
