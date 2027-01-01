import * as T from 'three'
import { crew } from './crew-mesh.js'
import { models, wrapFingers } from './crew-hands.js'
import { PROFILES } from './crew-profiles.js'
import { bodyScale, consoleArc, restingFoot, soleDepth } from './crew-fit.js'
import { group, colors } from './forge.js'
import { approachLength, approachPose, playerFeet, walkingFeet } from './footwork.js'
import { servicePose, serviceSockets } from './service-pose.js'
import { seats } from './seats.js'
import { inspectorAccess } from './interventions.js'
import { rolesFor } from './crew-roles.js'
import { ladderBase, routes, stepTime } from './access.js'
import { crossingPose, eyesCamera, eyePoint, followCamera, setActor, stepRig } from './access-rig.js'
import { boardingLamp } from './boarding-lamp.js'
import { boardingContacts, markerDisplay } from './boarding-contacts.js'

const { lerp, smoothstep } = T.MathUtils
const up = new T.Vector3(0, 1, 0),
  down = up.clone().negate()
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const sides = [-1, 1]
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
function skinLegs(suit, role, scale) {
  const source = suit.getObjectByName('Coverall')
  if (!source) return { legs: [] }
  const g = source.geometry.clone()
  const pos = g.attributes.position
  const stand = g.morphAttributes.position[0]
  const seated = pos.clone()
  const folded = g.morphAttributes.position[{ driver: 1, gunner: 2, loader: 3 }[role]]
  const weights = [],
    indices = []
  for (let i = 0; i < pos.count; i++) {
    seated.setXYZ(
      i,
      (pos.getX(i) + (folded?.getX(i) ?? 0)) / scale,
      ((pos.getY(i) + (folded?.getY(i) ?? 0)) * PROFILES[role].height) / (1.75 * scale),
      (pos.getZ(i) + (folded?.getZ(i) ?? 0)) / scale,
    )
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
  g.morphAttributes = { position: [seated] }
  g.morphTargetsRelative = false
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
  // Le GPU applique les formes avant les os. Ramener le patron assis
  // dans le repère de repos avec l’inverse pondéré de la pose finale.
  // Une seule conversion, lorsque les deux pieds ont rejoint le pédalier.
  let calibrated = false
  function settle(weight) {
    mesh.morphTargetInfluences[0] = weight
    if (!weight || calibrated) return
    mesh.updateWorldMatrix(true, true)
    const transforms = bones.map((bone, i) =>
      new T.Matrix4()
        .multiplyMatrices(mesh.matrixWorld.clone().invert(), bone.matrixWorld)
        .multiply(mesh.skeleton.boneInverses[i]),
    )
    const blend = new T.Matrix4(),
      pt = vec()
    for (let i = 0; i < pos.count; i++) {
      const n = 4 * i
      const a = transforms[0].elements,
        b = transforms[indices[n + 1]].elements,
        c = transforms[indices[n + 2]].elements
      for (let j = 0; j < 16; j++)
        blend.elements[j] = weights[n] * a[j] + weights[n + 1] * b[j] + weights[n + 2] * c[j]
      pt.fromBufferAttribute(seated, i).applyMatrix4(blend.invert())
      seated.setXYZ(i, pt.x, pt.y, pt.z)
    }
    seated.needsUpdate = true
    calibrated = true
  }
  return { legs, spine: pelvis, settle }
}

const workPoints = {
  engine: {
    target: { x: 0.16, y: 1.16, z: -0.65 },
    support: { x: -0.19, y: 1.26, z: -0.63 },
    dip: 0.12,
    bend: 0.38,
  },
  tracks: {
    target: { x: 0.13, y: 0.67, z: -0.62 },
    support: { x: -0.19, y: 0.88, z: -0.58 },
    dip: 0.48,
    bend: 0.68,
  },
  radio: {
    target: { x: 0.17, y: 1.43, z: -0.59 },
    support: { x: -0.22, y: 1.33, z: -0.61 },
    dip: 0.04,
    bend: 0.28,
  },
}

export function createWalker(f, parent, role) {
  const root = group(parent),
    body = group(root)
  root.name = 'À pied · ' + PROFILES[role].name
  const scale = bodyScale(role)
  body.scale.setScalar(scale)
  const actor = crew(f, body, { x: 0, y: 1.64, z: -0.108 }, role, true)
  const { person, head, torso, gear, shoes } = actor
  const shafts = shoes.map((shoe) => shoe.getObjectByName('Tige'))
  let legs = [],
    spine,
    settle
  const ready = actor.ready.then((ok) => {
    if (ok) {
      ;({ legs, spine, settle } = skinLegs(actor.suit, role, scale))
      // Calibrer avant le premier envoi de la texture des morphes au GPU.
      update(0, boardingPose(role, boardingDuration))
      update(0)
    }
    return ok
  })
  const kit = models(f)
  const knees = [vec(), vec()]
  const arms = sides.map((k) => {
    const upper = kit.upper.clone(),
      lower = kit.lower.clone(),
      hand = kit.articulated.clone()
    hand.name = k > 0 ? 'Gant droit' : 'Gant gauche'
    upper.name = 'Bras'
    lower.name = 'Avant-bras'
    hand.scale.x = k
    person.add(upper, lower, hand)
    return { upper, lower, hand }
  })
  head.name = 'Casque'
  const light = role === 'driver' ? boardingLamp(f, person, scale) : null
  const wrench = group(person)
  wrench.name = 'Clé à cliquet'
  wrench.scale.setScalar(1 / scale)
  f.round(wrench, colors.rim, 0, 0, 0, 0.039, 0.032, 0.039, Math.PI / 2)
  f.nut(wrench, colors.steel, 0, 0, -0.024, 0.026, 0.027, 0.026, Math.PI / 2)
  f.nut(wrench, colors.rubber, 0, 0, 0.019, 0.019, 0.008, 0.019, Math.PI / 2)
  f.round(wrench, colors.rubber, 0, -0.163, 0, 0.026, 0.13, 0.026)
  f.round(wrench, colors.rim, 0, -0.229, 0, 0.029, 0.012, 0.029)
  f.bevel(wrench, colors.steel, 0, -0.085, 0, 0.025, 0.157, 0.017)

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
      weather,
      lampTime,
      talking = false,
      feet = null,
      lean = 0,
      reach = 0,
      crouch = 0,
      grip = 0,
      rim = 0,
      firstPerson = false,
      tool,
      service,
      serviceKey,
      handle,
      clearance = 0,
      sit = 0,
      settleWeight = 0,
      climb = 0,
      lower: descent = 0,
      fold = 0,
    } = {},
  ) {
    const moving = motion === 'walk',
      working = motion === 'repair' || tool === 'wrench'
    const contact = service ? reach : working ? 1 : 0
    const station = service ?? workPoints[serviceKey] ?? workPoints.engine
    const toolAngle = 0.57 * Math.sin(t * 5.7) - 0.14
    const local = ({ x, y, z }) =>
      vec(x / scale, y / scale - person.position.y, z / scale - person.position.z)
    const steps = feet ?? (moving ? walkingFeet(stride, stepCount, stepLength) : null)
    const swing = steps && moving ? (steps[1].offset - steps[0].offset) / 0.62 : 0
    state.time = t
    state.weather = weather
    state.radio.length = 0
    if (talking) {
      talk.time = talking === true ? t - (t % 0.96) : talking[0]
      talk.text = talking === true ? 'En place à mon poste.' : talking[2]
      state.radio.push(talk)
    }
    actor.animate(state, firstPerson)
    head.userData.forward = Math.max(grip, clearance) * 0.04
    torso.visible = !firstPerson || !working
    gear.visible = !firstPerson
    let dip = crouch + contact * (station.dip ?? 0.014) + 0.045 * swing * swing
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
    person.position.z = -0.108 * (1 - sit)
    torso.rotation.x = -lean - contact * (station.bend ?? 0.31) - (moving ? 0.093 * walkWeight : 0)
    torso.rotation.z *= 1 - sit
    // L'axe du dos passe par les hanches. Le squelette des jambes garde
    // son repère même quand les épaules basculent vers le blindage.
    const pelvis = spine?.position ?? vec(0, -0.714, 0.108)
    torso.position.copy(pelvis).applyQuaternion(torso.quaternion).negate().add(pelvis)
    if (spine) {
      spine.quaternion.copy(torso.quaternion)
      actor.suit.quaternion.copy(torso.quaternion).invert()
      actor.suit.position.copy(torso.position).negate().applyQuaternion(actor.suit.quaternion)
    }
    head.rotation.x += lean * 0.45 + 0.06 * Math.sin(t * 0.92) - 0.32 * clearance
    head.rotation.y += 0.105 * Math.sin(t * 1.6)
    gear.rotation.y = 0.064 * swing
    const carrying = light?.update(lampTime, torso, swing)
    wrench.visible = working
    if (working) {
      wrench.position.copy(local(station.target))
      wrench.rotation.z = toolAngle
    }
    sides.forEach((k, i) => {
      const foot = steps?.[i]
      const ankle = vec(
        k * (0.139 + (foot?.spread ?? 0) / scale),
        soleDepth - 1.64 + dip + (foot?.height ?? 0) / scale,
        0.108 + (foot?.offset ?? 0) / scale,
      )
      const hip = vec(k * 0.126, -0.714, 0.108)
      // La couronne se resserre au-dessus du panier. Suivre la rotation
      // des mollets vers le centre avant de fléchir complètement le genou.
      const inward = role === 'gunner' ? -1 : role === 'loader' ? 1 : 0
      const foldLeg = ramp(descent, 0.44, 0.7)
      const pole = vec((0.16 + 0.91 * climb) * k, 0, -1)
      if (inward) pole.lerp(vec(inward * (k === inward ? 0.33 : 0.86), 0.53, -1), foldLeg)
      else if (role === 'commander') pole.x *= 1 - ramp(descent, 0, 0.13)
      else if (role === 'driver') pole.lerp(vec(0.026 * k + 0.36 * (1 - sit), 0.48, -1), foldLeg)
      const knee = bendJoint(hip, ankle, pole, thighLength, shinLength)
      knees[i].copy(knee)
      if (legs[i]) {
        const { thigh, shin } = legs[i]
        thigh.quaternion.setFromUnitVectors(down, knee.clone().sub(hip).normalize())
        shin.quaternion
          .setFromUnitVectors(down, ankle.clone().sub(knee).normalize())
          .premultiply(thigh.quaternion.clone().invert())
      }
      shoes[i].userData.sole = true
      shoes[i].userData.support = foot?.support ?? Math.abs(foot?.height ?? 0) < 0.004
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
      if (motion === 'stop' || motion === 'forward')
        wrist.set(k * 0.358, motion === 'stop' ? 0.187 : 0.075 + 0.175 * Math.sin(4 * t), -0.201)
      else if (motion === 'left' || motion === 'right') {
        if (k === (motion === 'right' ? 1 : -1)) wrist.set(k * 0.74, -0.16 + 0.12 * Math.sin(3 * t), 0.01)
        else wrist.set(k * 0.21, 0.187, -0.177)
      }
      if (reach > 0 && !working) {
        const hold = holds?.[i]
        const target = hold
          ? vec((hold.x ?? k * 0.132) / scale, hold.y / scale - person.position.y, 0.108 + hold.z / scale)
          : vec(k * 0.182, -0.43 + (k > 0 ? 0.065 * Math.sin(5.2 * t) : 0), -0.405)
        wrist.lerp(target, reach)
      }
      if (grip > 0)
        wrist.lerp(
          vec(k * 0.375, Math.min(0.08, (rim - person.position.y * scale + 0.04) / scale), 0.007),
          grip,
        )
      // Orienter le gant dans le repère du mécanisme, puis remonter au
      // poignet avant la résolution du coude. La main suit la pièce mobile.
      let locked = 0,
        close = motion === 'stop' ? 0 : 0.51 + 0.41 * Math.max(reach, grip)
      const frame = new T.Quaternion(),
        grasp = vec()
      if (carrying && k > 0) {
        locked = carrying
        frame.copy(light.grip.quaternion)
        grasp.copy(light.grip.position)
        close = ramp(carrying, 0.63, 1)
      } else if (handle?.weight > 0 && handle.side === k) {
        locked = handle.weight
        close = lerp(close, handle.close, locked)
        frame.copy(handle.orientation)
        grasp.copy(local(handle.point))
      } else if (handle?.weight > 0 && handle.support) {
        locked = handle.weight
        frame.setFromEuler(new T.Euler(-1.13, 0, -Math.PI / 2))
        grasp.copy(local(handle.support))
        close = lerp(close, 0.95, locked)
      } else if (working) {
        locked = contact
        if (k > 0) {
          frame.copy(wrench.quaternion)
          grasp
            .set(0, -0.165 / scale, 0)
            .applyQuaternion(frame)
            .add(wrench.position)
          close = 1
        } else {
          grasp.copy(local(station.support))
          if (station.handle) frame.setFromEuler(new T.Euler(-0.27, 0, -Math.PI / 2))
          close = station.handle ? 0.97 : 0.22
        }
      } else if (sit > 0) {
        locked = sit
        if (role !== 'driver' || k < 0) locked *= 1 - fold
        const short = role === 'commander'
        grasp.set(
          (k * (short ? 0.258 : role === 'driver' ? 0.385 : 0.284)) / scale,
          -(short ? 0.238 : 0.225) / scale,
          -(short ? 0.271 : 0.384) / scale,
        )
        if (role === 'driver' && k < 0) {
          const arc = consoleArc(fold)
          grasp.x += arc.x / scale
          grasp.z += arc.z / scale
        }
        close = lerp(close, 1, locked)
      }
      wrist.lerp(vec(k * 0.205, -0.5, -0.137), clearance)
      const cuff = vec(k * (0.044 + 0.015 * (1 - close)), -0.026, 0.109 + 0.014 * (1 - close))
      if (locked) wrist.lerp(grasp.add(cuff.clone().applyQuaternion(frame)), locked)
      const elbow = bendJoint(
        shoulder,
        wrist,
        vec(k * (0.45 - 0.82 * clearance), -0.66, 0.47 - 0.74 * clearance).lerp(
          vec((inward ? -0.37 : -0.15) * k, -1, 0.01),
          sit,
        ),
        0.309,
        0.273,
      )
      upper.position.copy(shoulder)
      lower.position.copy(elbow)
      upper.quaternion.setFromUnitVectors(up, elbow.clone().sub(shoulder).normalize())
      lower.quaternion.setFromUnitVectors(up, wrist.clone().sub(elbow).normalize())
      hand.quaternion.setFromUnitVectors(vec(0, 0, -1), wrist.clone().sub(elbow).normalize())
      if (locked) hand.quaternion.slerp(frame, locked)
      hand.position.copy(wrist).sub(cuff.applyQuaternion(hand.quaternion))
      if (working && k > 0 && contact < 1)
        wrench.position.copy(hand.position).sub(vec(0, -0.165 / scale, 0).applyQuaternion(wrench.quaternion))
      hand.userData.holding = locked > 0.98 && close > 0.79
      wrapFingers(hand, close)
    })
    settle?.(settleWeight)
  }
  function samples() {
    const points = []
    const world = (node, p = vec()) => p.applyMatrix4(node.matrixWorld)
    function bore(limb, r, a, b = a) {
      const n = a === b ? 0 : Math.max(1, Math.ceil(a.distanceTo(b) / (r * 1.24)))
      for (let j = 0; j <= n; j++)
        points.push({ limb, r: r * scale, point: a.clone().lerp(b, n ? j / n : 0) })
    }
    const equipment = (limb, r, pos) => points.push({ limb, r, point: world(head, vec(...pos)) })
    equipment('Casque', 0.137, [0, 0.01, 0])
    for (const side of sides) {
      equipment('Lunettes', 0.03, [0.054 * side, 0.06, -0.11])
      equipment('Écouteurs', 0.03, [0.105 * side, -0.021, 0.012])
    }
    equipment('Micro', 0.014, [0.023, -0.067, -0.141])
    if (actor.cover.visible) equipment('Housse', 0.052, [0, 0.092, 0])
    points.push({ limb: 'Yeux', r: 0.034, point: eyePoint(head, vec()) })
    bore('Bassin', 0.105, world(person, vec(-0.101, -0.715, 0.106)), world(person, vec(0.101, -0.715, 0.106)))
    bore('Torse', 0.142, world(torso, vec(0, -0.55, 0.105)), world(torso, vec(0, -0.239, 0.084)))
    sides.forEach((k, i) => {
      const side = k < 0 ? ' gauche' : ' droit'
      const { upper, lower, hand } = arms[i]
      const hip = world(person, vec(k * 0.126, -0.714, 0.108)),
        knee = world(person, knees[i].clone())
      const ankle = world(shoes[i]),
        elbow = world(lower)
      bore('Cuisse' + side + (k > 0 ? 'e' : ''), 0.083, hip, knee)
      bore('Tibia' + side, 0.057, knee, ankle)
      bore(
        'Botte' + side + (k > 0 ? 'e' : ''),
        0.06,
        world(shoes[i], vec(0, 0, 0.048)),
        world(shoes[i], vec(0, 0, -0.16)),
      )
      bore('Bras' + side, 0.063, world(upper), elbow)
      bore('Avant-bras' + side, 0.052, elbow, world(lower, vec(0, 0.273, 0)))
      // Deux volumes latéraux laissent libre l'axe du manche.
      bore('Gant' + side, 0.032, world(hand, vec(k * 0.045, 0, 0)), world(hand, vec(k * 0.043, 0, 0.069)))
      bore('Gant' + side, 0.022, world(hand, vec(-k * 0.037, 0, -0.012)))
    })
    return points
  }
  return { root, update, ready, head, arms, shoes, samples, role, light }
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
const stairs = [
  [2.164, 0.46],
  [2.164, 0.93],
  [1.935, 1.42],
  [1.925, 1.84],
  [1.837, 2.267],
]
const lastRail = (role) => (role === 'driver' ? [1.459, 1.826] : [1.354, 2.669])
function accessPath(role) {
  const [, , x, roof] = routes[role]
  // La pointe dépasse du marchepied. Les crampons sous la voûte prennent
  // appui sur la face supérieure, 3,5 mm sous la cote de chaque poignée.
  const path = [[ladderBase, 0]]
  for (const [at, y] of stairs) {
    if (role === 'driver' && y > 1.42) break
    path.push([at + (role === 'commander' && y === 1.42 ? 0.143 : 0.058), y - 0.0035])
  }
  if (role === 'driver') path.push([1.39, roof], [1.052, roof])
  else {
    // Prendre pied sur le sommet du dernier arceau avant de gagner la
    // couronne par le côté. La poignée reste utilisable pendant la montée.
    path.push(role === 'commander' ? [1.164, 2.61] : [1.377, 2.714])
    if (role === 'commander') path.push([0.91, 2.8], [0.849, roof])
  }
  path.push([x, roof], [x, roof])
  return path
}
const paths = Object.fromEntries(Object.keys(routes).map((role) => [role, accessPath(role)]))

// Position de la traverse dans le repère du gond. L'axe longitudinal
// suit le couvercle, y compris au retour de l'inspection.
const latches = {
  driver: [0.271, 0.138, 0.49, 1.839, -2.84],
  gunner: [0.312, 0.112, 0.772, 2.61, -1.384],
  loader: [0.312, 0.112, 0.772, 2.61, -1.384],
  commander: [0.313, 0.16, -0.508, 3.36, 1.275],
}
const lidAngle = (role) => (role === 'commander' ? 1.965 : -1.84)
function latchPose(role, lid, t, along, height) {
  const [side, z, x, roof] = routes[role]
  const [dx, dy, dz, y0, z0] = latches[role]
  const a = lid * lidAngle(role)
  const bar = vec(
    side * (x + dx),
    y0 + dy * Math.cos(a) - dz * Math.sin(a),
    z0 + dz * Math.cos(a) + dy * Math.sin(a),
  )
  const toBody = new T.Quaternion().setFromAxisAngle(up, (-side * Math.PI) / 2)
  const point = bar
    .clone()
    .sub(vec(along, height, z))
    .applyQuaternion(toBody)
  const orientation = toBody
    .multiply(new T.Quaternion().setFromAxisAngle(vec(1), a + Math.PI / 2))
    .multiply(new T.Quaternion().setFromAxisAngle(up, Math.PI * 0.79 * side))
  return {
    side: -side,
    bar,
    support: vec(side * 0.32, roof + 0.137 - height, x + 0.532 - side * along),
    point,
    orientation,
    weight: ramp(t, -2.47, -2.015) * (1 - ramp(t, -1.52, -1.372)),
    close: ramp(t, -2.015, -1.855) * (1 - ramp(t, -1.618, -1.52)),
    bolt: ramp(t, -1.84, -1.74),
  }
}

export function boardingPose(role, time) {
  const [side, z, x, roof, delay] = routes[role]
  const t = time - delay
  const approach = approachPose(t)
  const path = paths[role]
  const last = path.length - 1
  const stop = 3 + last * stepTime
  // Arrêt en double appui pour déverrouiller, avant de pivoter sur le toit.
  const phase =
    t < stop - 2 * stepTime
      ? (last - 2) * T.MathUtils.clamp((t - 3) / (stop - 2.125 - 3), 0, 1)
      : Math.min(last, (t - 3) / stepTime)
  const progress = Math.floor(phase),
    u = phase - progress
  const downAt = stop + 0.41
  const lower = ramp(t, downAt, downAt + 2.84)
  const turn = ramp(t, stop - 2 * stepTime, stop)
  const yaw = ((side * Math.PI) / 2) * (1 - turn)
  const hipWidth = (0.139 * PROFILES[role].eyes) / 1.64
  const rimWidth = role === 'commander' ? 0.48 : 0.431

  // Les contacts sont dans le repère du char. Même pendant le pivot, le
  // pied porteur reste sur la tôle pendant que l'autre franchit l'ouverture.
  const contact = (index, k) => {
    const n = T.MathUtils.clamp(index, 0, last)
    const [a, y] = path[n]
    if (n >= last - 1) return [side * x + k * rimWidth, y, 0, 0]
    // Présenter le flanc de la semelle au couvercle pendant son ouverture.
    if (role === 'driver' && n === last - 2) return [side * a, y, -side * k * hipWidth, side * 2.4]
    if (role === 'commander' && n === last - 2) return [side * a, y, -side * k * hipWidth, side * 2.99]
    return [side * a, y, -side * k * hipWidth, (side * Math.PI) / 2]
  }
  const soles = sides.map((k) => {
    const parity = k === side ? last % 2 : 1 - (last % 2)
    const n = progress - ((progress + parity) % 2)
    const a = contact(n, k),
      b = contact(n + 2, k)
    const p = n === progress ? 0 : ramp(u, 0.04, 0.96)
    const lift = Math.sin(Math.PI * p)
    // D'abord monter le bout de la botte, puis franchir le barreau.
    const offRung = n < 3 ? 0.156 : 0.082
    const rise = n === progress ? 0 : ramp(u, 0.04, n < 4 ? 0.887 : 0.96)
    const clear = n === progress ? 0 : ramp(u, 0.04, n < last - 2 ? 0.785 : 0.96)
    // Le bassin accompagne les appuis à cadence régulière. La cheville
    // peut reculer plus tôt et passer au-dessus de l’arceau avant de
    // reprendre la charge. Ces écarts s’annulent à chaque pose du pied.
    const upperRung = role !== 'driver' && n >= 3 && n <= 5
    const arc = n >= last - 2 ? 0.04 : upperRung && n === 5 ? 0.186 : 0.085
    return {
      draw: upperRung ? 0.146 * Math.sin(Math.PI * Math.sqrt(p)) : 0,
      lift: (b[1] - a[1]) * (clear - rise) + arc * lift,
      pitch: lift * (n < last - 2 ? 0.37 : 0),
      x: lerp(a[0], b[0], p) + side * offRung * lift * (1 - turn),
      y: lerp(a[1], b[1], rise) + (b[1] - a[1] > 0.6 ? 0.079 : 0.121) * lift,
      z: lerp(a[2], b[2], p),
      yaw: lerp(a[3], b[3], p),
      planted: lift < 0.001,
    }
  })
  // Le bassin reste en retrait de l'échelle. Seules les pointes des
  // bottes dépassent des barreaux. Les poignets et les pieds gardent
  // leurs coordonnées monde pendant le transfert du poids.
  const behind =
    0.268 *
      ramp(t, 3, 3.54) *
      (1 - ramp(phase, role === 'driver' ? 1.72 : 3.72, role === 'driver' ? 3.16 : 5.16)) +
    (role === 'commander'
      ? 0.3 * ramp(t, stop - 3.5, stop - 2.45) * (1 - ramp(t, stop - 1.42, stop - 0.82))
      : 0)
  const pilot = role === 'driver'
  const shift = pilot ? 0.147 * ramp(phase, 3.45, 4.93) * (1 - ramp(phase, 5, 6.6)) : 0
  const along = (soles[0].x + soles[1].x) / 2 + side * behind + shift
  const height = (soles[0].y + soles[1].y) / 2
  const centerZ = (soles[0].z + soles[1].z) / 2
  const kneeRoom = pilot ? 0.123 * ramp(t, downAt - 0.055, downAt + 0.31) * (1 - ramp(lower, 0.29, 0.57)) : 0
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
  const lid = ramp(t, stop - 1.73, stop - 0.92) * (1 - ramp(t, downAt + 2.7, downAt + 3.68))
  const seated = downAt + 2.84
  const sink = roof + PROFILES[role].eyes - seats[role].y
  const tuck = 0.11 * Math.sin(Math.PI * lower)
  const squat = ramp(t, stop - 1.25, downAt + 0.16) * (1 - ramp(lower, 0.1, 0.48))
  const brace = ramp(t, stop - 1.65, stop - 0.18)
  const handle = latchPose(role, lid, t - stop, along, height)
  const unlock = ramp(t, stop - 2.63, stop - 2.03) * (1 - ramp(t, stop - 1.59, stop - 1.06))
  const clearance = ramp(lower, 0.29, 0.51) * (1 - ramp(lower, 0.845, 0.967))
  const sit = ramp(lower, 0.863, 0.986)
  const scale = bodyScale(role)
  const settleWeight = ramp(lower, 0.987, 1)
  // Descendre d'abord jambes tendues, puis s'asseoir une fois sous le
  // rebord du puits. Le chef traverse deux anneaux concentriques.
  const chief = role === 'commander'
  const basket = !chief && !pilot
  const rear = ramp(lower, 0, 0.17) * (1 - ramp(lower, 0.829, 0.986))
  const slideZ = kneeRoom + (pilot ? 0 : chief ? 0.116 : role === 'loader' ? 0.145 : 0.067) * rear
  const xBody = lerp(along, seats[role].x, sit)
  const zBody = lerp(z + centerZ, seats[role].z, sit) + slideZ
  const yBody = height - sink * lower
  return {
    x: xBody + side * (approachLength - approach.stride),
    y: yBody,
    z: zBody,
    yaw,
    handle,
    // Interpoler la direction du regard indépendamment de la fermeture
    // instantanée du verrou. Le regard précède les poignets à la descente.
    lookDown:
      ramp(t, 2.38, 3.2) * (0.61 + 0.56 * ramp(t, stop - 3.17, stop - 2.25)) * (1 - ramp(lower, 0.72, 0.993)),
    clearance,
    sit,
    fold: chief ? 0 : ramp(lower, 0.02, 0.18) * (1 - ramp(lower, 0.93, 0.984)),
    settleWeight,
    climb: ramp(t, 2.7, 3.38) * (1 - turn),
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
    lean:
      (reaching * 0.126 +
        tuck +
        0.126 * squat +
        0.047 * turn * (1 - ramp(lower, 0.01, 0.25)) +
        0.6 * unlock) *
      (1 - 0.59 * clearance) *
      (1 - sit),
    crouch:
      Math.abs(soles[0].y - soles[1].y) * 0.325 +
      (pilot ? 0.154 : chief ? 0.102 : 0.17) * squat +
      tuck * 0.34 * (1 - sit) +
      (pilot ? 0.604 : 0.395) * unlock,
    feet:
      t < 3
        ? approach.feet
        : soles.map((shoe, i) => {
            const dx = shoe.x + side * shoe.draw - along,
              dz = shoe.z - centerZ
            const slide = ramp(t, downAt - 0.38 + i * 0.32, downAt + 0.18 + i * 0.32)
            const k = sides[i]
            const at = restingFoot(role, k)
            const place =
              role === 'driver'
                ? ramp(lower, 0.696 + i * 0.03, 0.965 + i * 0.025)
                : chief
                  ? ramp(lower, 0.74 + i * 0.038, 0.968 + i * 0.022)
                  : ramp(lower, 0.53 + i * 0.039, 0.906 + i * 0.026)
            const foot = {
              support: (!slide && shoe.planted) || sit === 1,
              height: lerp(
                shoe.y - height + shoe.lift + 0.122 * Math.sin(Math.PI * slide),
                (1.64 - soleDepth) * scale + at.y,
                place,
              ),
              spread:
                lerp(
                  (k * (Math.cos(yaw) * dx - Math.sin(yaw) * dz) - hipWidth) * (1 - slide),
                  k * at.x - hipWidth,
                  place,
                ) + (pilot ? k * 0.279 * ramp(lower, 0.59, 0.873) * (1 - sit) : 0),
              offset: lerp(
                Math.sin(yaw) * dx + Math.cos(yaw) * dz - 0.08 * Math.sin(Math.PI * slide),
                at.z - 0.108 * scale,
                place,
              ),
              yaw: lerp(shoe.yaw - yaw, at.yaw + k * 0.064, place),
              roll: at.roll * place + shoe.pitch,
            }
            if (pilot && lower > 0) {
              // Verrouiller le bout de la semelle en deçà du glacis,
              // ainsi que le talon au-dessus du plancher pendant le pivot.
              foot.height = Math.max(foot.height, 0.508 - soleDepth * scale - yBody)
              const front = -3.068 + 0.087 * (1 - ramp(lower, 0.945, 0.995))
              foot.offset = Math.max(foot.offset, front - zBody - 0.108 * scale * sit)
              foot.offset -= 0.232 * ramp(lower, 0.47, 0.63) * (1 - ramp(lower, 0.716, 0.828))
              if (k < 0) foot.spread -= 0.034 * ramp(lower, 0.29, 0.38) * (1 - ramp(lower, 0.61, 0.75))
            }
            if (basket)
              foot.offset -=
                (role === 'gunner' ? 0.157 : 0.191) * ramp(lower, 0.43, 0.644) * (1 - ramp(lower, 0.66, 0.91))
            if (chief) foot.offset -= 0.248 * ramp(lower, 0.398, 0.579) * (1 - ramp(lower, 0.716, 0.921))
            if (chief && lower > 0) foot.height = Math.max(foot.height, 1.79 - yBody)
            return foot
          }),
  }
}

// Position de parc pendant l'embarquement. Dégage le canon de la
// trappe avant jusqu'au retour du dernier couvercle en butée.
export function parkAngle(t) {
  return t == null ? 0 : -0.164 * (1 - ramp(t, 16.29, boardingDuration))
}

export function handholds(f, hull) {
  serviceSockets(f, hull)
  const rail = group(hull)
  rail.name = 'Échelles de tourelle'
  rail.userData.contactPart = rail.name
  const driverRail = group(hull)
  driverRail.name = driverRail.userData.contactPart = 'Échelle du conducteur'
  rail.steps = {}
  for (const [role, [side, z, x, roof]] of Object.entries(routes)) {
    const root = role === 'driver' ? driverRail : rail
    if (role === 'driver') {
      // La passerelle affleure le toit et franchit l'épaule inclinée.
      const platform = group(root, -1.18, roof - 0.024, z)
      platform.userData.contactPart = 'Passerelle conducteur'
      f.bevel(platform, colors.rim, 0, 0, 0, 0.564, 0.035, 0.438)
      for (let j = -5; j <= 5; j++)
        f.box(platform, colors.rubber, j * 0.049, 0.02075, 0, 0.018, 0.0065, 0.416)
      for (const dz of [-0.192, 0.192]) {
        f.bevel(platform, colors.steel, -0.08, -0.174, dz, 0.37, 0.036, 0.034, 0, 0, 0.86)
        f.nut(platform, colors.steel, -0.264, 0.014, dz, 0.014, 0.012, 0.014)
      }
    }
    // Point fixe pour la main libre pendant la poussée sur le verrou.
    const outside = side * (x + 0.532)
    f.cable(
      root,
      colors.rim,
      [
        [outside, roof - 0.08, z - 0.421],
        [outside, roof + 0.112, z - 0.4],
        [outside, roof + 0.137, z - 0.32],
        [outside, roof + 0.112, z - 0.24],
        [outside, roof - 0.08, z - 0.219],
      ],
      0.022,
    )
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
      const fold = y === stairs[0][1]
      const pivot = fold
        ? (rail.steps[role] = stepRig(f, root, role, inner, y - 0.1, z, outer - inner))
        : root
      if (fold) pivot.userData.contactPart = pivot.name
      const u = fold ? inner : 0,
        v = fold ? y - 0.1 : 0,
        d = fold ? z : 0
      f.cable(
        pivot,
        colors.rim,
        [
          [inner - u, y - 0.1 - v, z - d - 0.177],
          [outer - u, y - 0.027 - v, z - d - 0.177],
          [outer - u, y - 0.027 - v, z - d + 0.177],
          [inner - u, y - 0.1 - v, z - d + 0.177],
        ],
        0.024,
      )
      f.bevel(pivot, colors.steel, outer - u, y - 0.021 - v, z - d, 0.092, 0.035, 0.29)
    }
  }
  return rail
}

export function boardCamera(camera, s, t) {
  const views = [
    [0, [7.1, 2.32, -8.7], [0.3, 1.25, -0.61]],
    [3.42, [5.45, 1.49, -6.2], [1, 1.22, -0.64]],
    [3.43, [-4.8, 1.08, -4.47], [-1.81, 1.58, -2.23]],
    [6.43, [-1.85, 3.84, -4.43], [-0.91, 2.36, -2.37]],
    [6.44, [3.08, 4.69, 0.79], [1.16, 3.09, -0.61]],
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
export function crowd(f, root, scene, hatch, exterior = false) {
  const markers = markerDisplay(root)
  const walkers = new Map()
  const lids = { commander: hatch }
  for (const role of ['driver', 'gunner', 'loader']) lids[role] = root.getObjectByName('Accès ' + role)
  const catches = {}
  for (const [role, pivot] of Object.entries(lids)) {
    const [dx, dy, dz] = latches[role],
      side = routes[role][0]
    pivot.userData.contactPart = 'Trappe ' + PROFILES[role].name
    const bolt = group(pivot, side * dx, dy, dz)
    bolt.name = 'Verrou ' + role
    bolt.userData.contactPart = 'Verrou ' + PROFILES[role].name
    f.round(bolt, colors.steel, 0, 0, 0, 0.027, 0.136, 0.027, Math.PI / 2)
    f.bevel(bolt, colors.rim, 0, -0.027, 0, 0.037, 0.021, 0.111)
    catches[role] = bolt
  }
  function operate(role, pose) {
    lids[role].rotation.x = pose.lid * lidAngle(role)
    catches[role].rotation.z = routes[role][0] * 0.78 * pose.handle.bolt * (pose.visible ? 1 : pose.lid)
  }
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
    actor.root.rotation.set(0, yaw, 0)
    actor.update(t, pose)
  }
  const update = (s, view, height, camera, park) => {
    root.userData.contacts = null
    root.userData.landmarks = null
    markers(null)
    update.sequence = {}
    update.diagnostic = null
    update.eyes = null
    update.lamp = null
    for (const actor of walkers.values()) actor.root.visible = false
    const missing = new Set()
    const t = view.boarding
    const line = t == null ? null : boardingLine(t, s.vehicle)
    const remote = (walkers, peer) => {
      for (const [role, w] of Object.entries(walkers || {})) {
        if ((peer ? s.platoon?.other : s).access?.crossings?.[role]) continue
        if (!peer) missing.add(role)
        const local = !peer && view.vacant === role
        const work = peer ? s.platoon.other : s
        if (
          work.repairer === role &&
          work.repair > 0 &&
          work.incident &&
          Math.hypot(w.x - s.x, w.z - s.z) < 160
        ) {
          const pose = servicePose(work, w, work.fault, work.repair, height)
          if (pose) {
            const y = height(pose.x, pose.z)
            show((peer ? 'B' : 'A') + role, role, scene, pose.x, y, pose.z, pose.yaw, s.time, {
              ...pose,
              firstPerson: local,
            })
            if (local) {
              const aim = ramp(Math.min(work.repair, 1 - work.repair), 0, 0.3)
              const eyes = PROFILES[role].eyes
              const lift = eyes - pose.reach * (pose.service.dip + 0.08)
              // Suivre le buste en avant des épaules pour garder les
              // manches entières sans approcher la caméra du cliquet.
              const forward = pose.reach * pose.service.bend * 0.43
              camera.position.set(
                pose.x - Math.sin(pose.yaw) * forward,
                y + lift,
                pose.z - Math.cos(pose.yaw) * forward,
              )
              const frame = new T.Quaternion().setFromEuler(
                new T.Euler(
                  Math.atan2(pose.service.target.y - 0.106 - lift, 0.63 - forward),
                  pose.yaw,
                  0,
                  'YXZ',
                ),
              )
              camera.quaternion.slerp(frame, aim)
            }
            continue
          }
        }
        if (local) continue
        if (Math.hypot(w.x - s.x, w.z - s.z) < 160)
          show((peer ? 'B' : 'A') + role, role, scene, w.x, height(w.x, w.z), w.z, -w.yaw, s.time, {
            ...w,
            weather: s.weather,
            feet: playerFeet(w, role, height, s),
          })
      }
    }
    for (const [role, lid] of Object.entries(lids)) {
      if (role !== 'commander') lid.rotation.x = -1.84 * s.access?.lids?.[role] || 0
      catches[role].rotation.z = 0
      const crossing = s.access?.crossings?.[role]
      if ((t == null && !crossing) || !rolesFor(s.vehicle).includes(role)) continue
      const pose = t != null ? boardingPose(role, t) : crossingPose(s, role, crossing, boardingPose)
      operate(role, pose)
      const eyes = t != null ? view.boardEyes === role : view.accessRole === role
      const diagnosis = t != null && view.diagnose === role
      const tension = !pose.visible && pose.lid > 0 ? ramp(pose.lid, 0, 0.14) : 0
      update.sequence[role] = {
        lid: pose.lid,
        tension,
        fold: pose.fold,
        stow: 1 - ramp(pose.lower, 0.83, 0.98),
      }
      if (eyes) update.eyes = role
      if (pose.visible || eyes || diagnosis || crossing) {
        const actor = ensure('A' + role, role, root)
        if (actor.root.parent !== root) root.add(actor.root)
        actor.root.visible = pose.visible || diagnosis || !!crossing
        if (actor.root.visible) missing.add(role)
        setActor(actor, root, s, pose, role, park, height)
        const lantern = role === 'driver' && (s.night || s.weather === 'dusk') && pose.visible
        actor.update(t ?? s.time, {
          lampTime: lantern ? (t ?? 3) : undefined,
          ...pose,
          firstPerson: eyes,
          talking: line?.[1] === role && line,
          weather: diagnosis && view.fitCover != null ? (view.fitCover ? 'rain' : 'clear') : s.weather,
        })
        if (lantern) update.lamp = actor.light.glass
        if (diagnosis && !eyes) followCamera(root, actor, role, camera)
        if (eyes) eyesCamera(actor, pose, camera)
        if (diagnosis) update.diagnostic = actor
      }
    }
    if (exterior) return missing
    if (t == null) {
      // Même acteur que dans l'introduction, en sens inverse à la sortie.
      // L'équipe au sol le reprend exactement au dernier appui du flanc.
      const access = inspectorAccess(s)
      if (access !== null) {
        const first = routes.gunner[4] + 3
        const closed = first + (paths.gunner.length - 1) * stepTime + 0.41 + 3.68
        const pose = boardingPose('gunner', lerp(closed, first, access))
        operate('gunner', pose)
        if (pose.visible) {
          missing.add('gunner')
          show('Agunner', 'gunner', root, pose.x, pose.y, pose.z, pose.yaw, s.time, pose)
        }
      } else if (s.truckFault && s.inspectorTime > 0) missing.add('gunner')
      remote(view.mechanic ? { [view.vacant]: view.mechanic } : s.walkers, false)
      remote(s.platoon?.other?.walkers, true)
      const g = s.guide
      if (g) show('guide', 'loader', scene, g.x, g.y ?? height(g.x, g.z), g.z, -g.yaw, s.time, g)
    }
    return missing
  }
  update.measure = () => {
    if (update.diagnostic) {
      const actor = update.diagnostic
      root.userData.contacts = boardingContacts(root, actor)
      root.userData.landmarks = Object.fromEntries(
        [actor.head, ...actor.shoes].map((o) => [
          o.name,
          root.worldToLocal(o.getWorldPosition(vec())).toArray(),
        ]),
      )
      markers(root.userData.contacts)
    }
  }
  update.prepare = (vehicle) =>
    Promise.all(rolesFor(vehicle).map((role) => ensure('A' + role, role, root).ready))
  return update
}
