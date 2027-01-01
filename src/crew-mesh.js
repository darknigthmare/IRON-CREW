import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { colors, group, paintSurface, quarter } from './forge.js'
import { bodyScale, restingFoot } from './crew-fit.js'
import { PROFILES, posture } from './crew-profiles.js'

const { cloth, hide, rubber, steel, black, lens, rim, tire } = colors
const sources = {
  driver: new URL('./crew/driver.glb', import.meta.url).href,
  gunner: new URL('./crew/gunner.glb', import.meta.url).href,
  loader: new URL('./crew/loader.glb', import.meta.url).href,
  commander: new URL('./crew/commander.glb', import.meta.url).href,
  uniform: new URL('./crew/uniform.glb', import.meta.url).href,
}

const wardrobe = new WeakMap()
function piece(f, name) {
  if (!wardrobe.has(f)) wardrobe.set(f, new Map())
  const cache = wardrobe.get(f)
  if (!cache.has(name))
    cache.set(
      name,
      new GLTFLoader().loadAsync(sources[name]).then(({ scene }) => {
        scene.traverse((part) => {
          if (!part.isMesh) return
          const mat = part.material
          part.receiveShadow = !f.low
          mat.map.anisotropy = f.low ? 1 : 4
          // Ombres portées locales du casque et de la sangle sur le visage.
          if (part.name === 'Face') {
            const points = part.geometry.attributes.position
            const shade = new Float32Array(points.count * 3)
            for (let i = 0; i < points.count; i++) {
              const x = Math.abs(points.getX(i)),
                y = points.getY(i),
                z = points.getZ(i)
              // Rentrez le cou dans le col, même quand le menton pivote.
              const neck = T.MathUtils.smoothstep(-y, 0.114, 0.155)
              points.setX(i, points.getX(i) * (1 - 0.48 * neck))
              points.setZ(i, T.MathUtils.lerp(z, 0.082, neck * 0.65))
              const brim = T.MathUtils.smoothstep(y, -0.008, 0.026)
              const side = T.MathUtils.smoothstep(x, 0.044, 0.077)
              const beard = T.MathUtils.smoothstep(-y, 0.07, 0.12)
              const crease = T.MathUtils.smoothstep(z, -0.008, 0.034)
              const level = (1 - 0.48 * brim) * (1 - 0.34 * side) * (1 - 0.58 * beard) * (1 - 0.34 * crease)
              shade.set([level, level * 0.964, level * 0.95], 3 * i)
            }
            part.geometry.setAttribute('color', new T.BufferAttribute(shade, 3))
            mat.vertexColors = true
          }
          if (part.name === 'Eyes') mat.color.setRGB(0.73, 0.8, 0.82)
          if (part.name === 'Coverall') mat.color.setRGB(0.6, 0.64, 0.54)
          if (part.name === 'Brows') {
            mat.transparent = true
            mat.alphaTest = 0.074
            mat.opacity = name === 'commander' ? 0.62 : 0.79
            mat.depthWrite = false
          }
          if (f.low) {
            part.material = new T.MeshLambertMaterial({
              map: mat.map,
              alphaTest: mat.alphaTest,
              side: mat.side,
              color: mat.color,
              opacity: mat.opacity,
              transparent: mat.transparent,
              depthWrite: mat.depthWrite,
              vertexColors: mat.vertexColors,
            })
          } else {
            mat.envMapIntensity = part.name === 'Eyes' ? 1.1 : 0.37
            if (part.name === 'Coverall') mat.normalScale.set(0.66, 0.66)
            if (part.name === 'Face') {
              mat.bumpMap = mat.map
              mat.bumpScale = 0.00018
            }
          }
        })
        return scene
      }),
    )
  return cache.get(name).then((model) => model.clone())
}

function helmet(f, mount) {
  const { turn, cable, ball, round, bevel, nut } = f
  const head = group(mount, 0, 0, 0.084)
  // Coque profilée avec nuquière et visière relevée.
  const bowl = group(head)
  bowl.scale.z = 1.21
  turn(
    bowl,
    0x53583d,
    0,
    0,
    0,
    [
      [0.089, 0.024],
      [0.107, 0.023],
      [0.108, 0.04],
      [0.104, 0.068],
      [0.092, 0.094],
      [0.066, 0.116],
      [0.033, 0.125],
      [0, 0.128],
    ],
    0,
    0,
    38,
  )
  turn(
    bowl,
    rubber,
    0,
    0,
    0,
    [
      [0.084, 0.019],
      [0.108, 0.019],
      [0.11, 0.023],
      [0.108, 0.028],
      [0.095, 0.032],
    ],
    0,
    0,
    36,
  )
  const cover = group(head)
  cover.name = 'Housse de pluie'
  cover.scale.z = 1.21
  turn(
    cover,
    cloth,
    0,
    0,
    0,
    [
      [0.105, 0.056],
      [0.114, 0.054],
      [0.112, 0.068],
      [0.099, 0.098],
      [0.077, 0.122],
      [0.052, 0.133],
      [0, 0.141],
    ],
    0,
    0,
    34,
  )
  for (const k of [-1, 1])
    cable(
      cover,
      hide,
      [
        [0.039 * k, 0.056, 0.106],
        [0.036 * k, 0.12, 0.075],
        [0.03 * k, 0.141, 0],
        [0.036 * k, 0.12, -0.075],
        [0.039 * k, 0.056, -0.106],
      ],
      0.0025,
    )
  const band = group(head)
  band.scale.z = 1.205
  turn(
    band,
    cloth,
    0,
    0,
    0,
    [
      [0.109, 0.035],
      [0.111, 0.036],
      [0.108, 0.052],
      [0.104, 0.053],
    ],
    0,
    0,
    38,
  )
  for (const z of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const a = i * 0.19 + 0.33
      bevel(head, rubber, z * 0.107 * Math.cos(a), 0.045, 0.139 * Math.sin(a), 0.008, 0.02, 0.012, 0, -z * a)
    }
  }
  ball(head, cloth, 0, -0.013, 0.064, 0.091, 0.115, 0.056)
  ball(head, rubber, 0, -0.063, 0.08, 0.09, 0.062, 0.047)
  for (const k of [-1, 1]) {
    cable(
      head,
      rubber,
      [
        [k * 0.082, 0.065, -0.104],
        [k * 0.113, 0.058, 0.013],
        [k * 0.094, 0.054, 0.084],
        [0, 0.05, 0.13],
      ],
      0.012,
    )
    ball(head, tire, k * 0.048, 0.06, -0.113, 0.054, 0.034, 0.02, -0.32, -k * 0.25)
    ball(head, lens, k * 0.048, 0.06, -0.121, 0.047, 0.027, 0.014, -0.32, -k * 0.25)
    cable(
      head,
      black,
      [
        [k * 0.005, 0.037, -0.14],
        [k * 0.026, 0.028, -0.138],
        [k * 0.075, 0.029, -0.124],
        [k * 0.096, 0.053, -0.108],
        [k * 0.075, 0.085, -0.107],
        [k * 0.013, 0.085, -0.129],
        [0, 0.068, -0.137],
      ],
      0.004,
    )
    // Jugulaire, sangle de retenue arrière et écouteur suspendu.
    cable(
      head,
      rubber,
      [
        [k * 0.091, -0.011, -0.019],
        [k * 0.071, -0.079, -0.036],
        [k * 0.044, -0.111, -0.051],
        [0, -0.12, -0.065],
      ],
      0.008,
    )
    cable(
      head,
      cloth,
      [
        [k * 0.08, -0.028, 0.051],
        [k * 0.069, -0.088, 0.022],
        [k * 0.05, -0.105, -0.039],
      ],
      0.008,
    )
    bevel(head, rim, k * 0.06, -0.092, -0.041, 0.014, 0.028, 0.025, 0.5, 0, -k * 0.45)
    round(head, rubber, k * 0.087, -0.02, 0.007, 0.054, 0.03, 0.046, 0, 0, quarter)
    ball(head, 0x404539, k * 0.105, -0.02, 0.009, 0.023, 0.052, 0.044)
    ball(head, tire, k * 0.126, -0.021, 0.009, 0.006, 0.029, 0.021)
    for (const j of [-1, 1]) {
      cable(
        head,
        steel,
        [
          [k * 0.084, 0.084, 0.013],
          [k * 0.108, 0.051, j * 0.018],
          [k * 0.12, -0.015, j * 0.04 + 0.008],
        ],
        0.0033,
      )
      nut(head, steel, k * 0.122, -0.015, j * 0.04 + 0.008, 0.006, 0.008, 0.006, 0, 0, quarter)
    }
    bevel(head, tire, k * 0.102, 0.057, 0.012, 0.02, 0.032, 0.03, 0, 0, -k * 0.42)
  }
  cable(
    head,
    black,
    [
      [0.116, -0.047, -0.019],
      [0.11, -0.046, -0.074],
      [0.077, -0.058, -0.12],
      [0.024, -0.067, -0.145],
    ],
    0.0034,
  )
  ball(head, rubber, 0.023, -0.067, -0.144, 0.021, 0.011, 0.012)
  round(head, tire, 0.036, -0.067, -0.144, 0.011, 0.004, 0.012, 0, 0, quarter)
  return cover
}

function harness(f, chest, role) {
  const { cable, bevel, round, nut } = f
  // Gilet matelassé. Les sections suivent la poitrine et se resserrent au col.
  const vest = group(chest, 0, 0, 0.098)
  vest.scale.z = 0.81
  f.turn(
    vest,
    cloth,
    0,
    0,
    0,
    [
      [0.139, -0.573],
      [0.168, -0.557],
      [0.163, -0.51],
      [0.17, -0.482],
      [0.168, -0.47],
      [0.178, -0.407],
      [0.181, -0.36],
      [0.179, -0.348],
      [0.183, -0.31],
      [0.18, -0.273],
      [0.163, -0.235],
      [0.139, -0.205],
      [0.102, -0.173],
      [0.055, -0.155],
    ],
    0,
    0,
    36,
  )
  const strap = group(chest)
  strap.scale.z = 0.82
  f.turn(
    strap,
    cloth,
    0,
    0,
    0.103,
    [
      [0.099, -0.225],
      [0.107, -0.191],
      [0.105, -0.161],
      [0.099, -0.151],
      [0.102, -0.145],
      [0.095, -0.123],
      [0.093, -0.117],
      [0.088, -0.111],
      [0.065, -0.113],
      [0.051, -0.215],
    ],
    0,
    0,
    28,
  )
  f.turn(
    strap,
    tire,
    0,
    0,
    0.114,
    [
      [0.081, -0.184],
      [0.078, -0.14],
      [0.074, -0.118],
      [0.067, -0.111],
      [0.057, -0.122],
    ],
    0,
    0,
    20,
  )
  for (const k of [-1, 1]) {
    const x = k * 0.115
    cable(
      chest,
      cloth,
      [
        [x, -0.492, -0.018],
        [x, -0.285, -0.029],
        [x, -0.191, 0.035],
        [x, -0.183, 0.143],
        [x, -0.253, 0.203],
      ],
      0.025,
    )
    for (let i = 0; i < 5; i++) {
      const y = -0.37 - i * 0.032
      bevel(chest, tire, k * 0.064, y, -0.041 + i * 0.0016, 0.091, 0.022, 0.006, 0, -k * 0.36)
      bevel(chest, cloth, k * 0.064, y, -0.045 + i * 0.0016, 0.09, 0.019, 0.005, 0, -k * 0.36)
      for (let j = 0; j < 3; j++)
        bevel(chest, hide, k * (0.03 + j * 0.029), y, -0.06 + j * 0.01 + i * 0.0016, 0.002, 0.021, 0.002)
    }
    bevel(chest, tire, x, -0.369, -0.045, 0.055, 0.228, 0.012)
    bevel(chest, cloth, x, -0.37, -0.053, 0.047, 0.236, 0.009)
    for (const dir of [-1, 1]) {
      bevel(chest, hide, x + dir * 0.018, -0.376, -0.059, 0.002, 0.209, 0.002)
      bevel(chest, rim, x + dir * 0.027, -0.316, -0.057, 0.006, 0.047, 0.011)
      bevel(chest, rim, x, -0.316 + dir * 0.021, -0.057, 0.059, 0.006, 0.011)
    }
    bevel(chest, steel, x, -0.317, -0.061, 0.05, 0.007, 0.007)
    bevel(chest, cloth, x, -0.485, -0.051, 0.086, 0.102, 0.069)
    bevel(chest, tire, x, -0.461, -0.088, 0.086, 0.053, 0.009)
    bevel(chest, cloth, x, -0.458, -0.096, 0.082, 0.051, 0.011)
    nut(chest, rim, x, -0.469, -0.104, 0.007, 0.005, 0.007, quarter)
  }
  // Passepoil et curseur de la fermeture.
  cable(
    chest,
    rubber,
    [
      [0, -0.186, 0.012],
      [0, -0.254, -0.052],
      [0, -0.378, -0.057],
      [0, -0.54, -0.04],
    ],
    0.005,
  )
  for (let i = 0; i < 18; i++) bevel(chest, rim, 0, -0.277 - i * 0.007, -0.06, 0.008, 0.002, 0.003)
  bevel(chest, rim, 0, -0.282, -0.061, 0.011, 0.026, 0.004)
  const patch = paintSurface(384, 94, (ctx, w, h) => {
    ctx.fillStyle = '#353b2a'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#88886c'
    ctx.lineWidth = 3
    ctx.setLineDash([6, 4])
    ctx.strokeRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#dad3b5'
    ctx.textAlign = 'center'
    ctx.font = 'bold 59px monospace'
    ctx.fillText(PROFILES[role].name.split(' ')[1].toUpperCase(), w / 2, 67)
  })
  const tag = f.sign(chest, patch, -0.053, -0.338, -0.061, 0.081, 0.02, 0, Math.PI + 0.24)
  tag.material.color.setScalar(0.54)
  // Boîtier d'interphone avec sélecteur cranté, fiche et cordon spiralé.
  bevel(chest, rubber, 0.114, -0.244, -0.049, 0.064, 0.089, 0.038, 0.34)
  bevel(chest, rim, 0.114, -0.247, -0.069, 0.048, 0.067, 0.006, 0.34)
  for (let i = 0; i < 5; i++)
    bevel(chest, black, 0.114, -0.25 + i * 0.005, -0.075 + i * 0.0016, 0.038, 0.002, 0.003, 0.34)
  round(chest, tire, 0.111, -0.266, -0.081, 0.011, 0.013, 0.011, quarter + 0.34)
  cable(
    chest,
    tire,
    [
      [0.115, -0.217, -0.04],
      [0.148, -0.178, -0.02],
      [0.14, -0.121, 0.064],
      [0.105, -0.046, 0.107],
    ],
    0.004,
  )
}

function boots(f, parent, k, driver) {
  const foot = group(parent)
  foot.name = k < 0 ? 'Botte gauche' : 'Botte droite'
  f.ball(foot, rubber, 0, 0, -0.054, 0.066, 0.059, 0.144)
  const shaft = group(foot)
  shaft.name = 'Tige'
  shaft.rotation.x = driver ? 0.76 : 0
  f.turn(
    shaft,
    hide,
    0,
    0,
    0,
    [
      [0.055, -0.034],
      [0.073, 0],
      [0.069, 0.046],
      [0.076, 0.071],
      [0.075, 0.122],
      [0.08, 0.133],
      [0.081, 0.157],
      [0.044, 0.159],
    ],
    0,
    0,
    24,
  )
  f.round(shaft, tire, 0, 0.144, 0, 0.082, 0.021, 0.082)
  f.bevel(foot, tire, 0, -0.046, -0.053, 0.134, 0.023, 0.269)
  for (let i = -4; i <= 4; i++) f.bevel(foot, black, 0, -0.059, -0.052 + i * 0.029, 0.12, 0.009, 0.019)
  for (let i = 0; i < 5; i++)
    f.cable(
      shaft,
      rubber,
      [
        [-0.032, 0.05 + i * 0.012, -0.055],
        [0, 0.042 + i * 0.012, -0.072],
        [0.032, 0.046 + i * 0.012, -0.052],
      ],
      0.003,
      5,
    )
  foot.rotation.y = -k * 0.064
  return foot
}

export function crew(f, parent, { x, y, z }, role, walking = false) {
  const person = group(parent, x, y, z)
  person.name = 'crew-' + role
  const torso = group(person)
  torso.userData.bodyScale = bodyScale(role)
  const head = group(torso, 0, 0, 0.081)
  const mount = group(head, 0, 0, -0.081)
  const gear = group(torso)
  const profile = PROFILES[role]
  const inward = role === 'gunner' ? -1 : role === 'loader' ? 1 : 0
  const scale = walking ? 1 : profile.height / 1.75
  // Les GLB de tête sont en mètres. L'échelle du parent varie à pied,
  // celle du casque, des écouteurs et du visage reste identique au siège.
  if (walking) head.scale.setScalar(1 / bodyScale(role))
  else gear.scale.setScalar(bodyScale(role))
  const cover = helmet(f, mount)
  cover.visible = false
  harness(f, gear, role)
  const shoes = [
    boots(f, person, -1, !walking && role === 'driver'),
    boots(f, person, 1, !walking && role === 'driver'),
  ]
  if (!walking) {
    for (const shoe of shoes) shoe.scale.setScalar(bodyScale(role))
    const cushion = group(parent)
    cushion.name = cushion.userData.contactPart = 'Siège ' + profile.name
    f.bevel(cushion, rubber, x, y - 0.415 * scale, z + 0.292, 0.406, 0.565, 0.075)
    const depth = inward || role === 'commander' ? 0.308 : 0.41
    f.bevel(cushion, rubber, x, y - 0.857 * scale, z + 0.264 - depth / 2, 0.418, 0.081, depth)
  }
  // Doublure et cagoule restent disponibles pendant le décodage ou hors WebGL.
  const liner = group(torso)
  f.ball(liner, cloth, 0, -0.433, 0.103, 0.192, 0.315, 0.109)
  const hood = group(mount)
  f.ball(hood, rubber, 0, -0.032, 0.079, 0.084, 0.113, 0.113)
  f.ball(hood, lens, 0, 0.001, -0.017, 0.079, 0.027, 0.03)
  const suit = group(torso)
  suit.scale.set(1, scale, 1)
  let face, coverall
  const ready =
    typeof window === 'undefined'
      ? Promise.resolve(false)
      : Promise.all([
          piece(f, role).then((model) => {
            face = model.getObjectByName('Face')
            mount.add(model)
            hood.visible = false
          }),
          piece(f, 'uniform').then((model) => {
            coverall = model.getObjectByName('Coverall')
            suit.add(model)
            liner.visible = false
          }),
        ])
          .then(() => true)
          .catch((err) => {
            console.warn('Chargement de la tenue', role, err.message)
            return false
          })
  function animate(s, active, standing = 0, steer = 0, load = null) {
    head.visible = !active
    cover.visible = s.weather === 'rain'
    const pose = posture(s, role, steer)
    head.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ')
    if (face) {
      face.morphTargetInfluences[0] = pose.blink
      face.morphTargetInfluences[1] = pose.mouth
    }
    if (coverall && !walking) {
      coverall.morphTargetInfluences[0] = standing
      coverall.morphTargetInfluences[1] = role === 'driver' ? 1 : 0
      coverall.morphTargetInfluences[2] = inward < 0 ? 1 : 0
      coverall.morphTargetInfluences[3] = inward > 0 ? 1 : 0
    }
    torso.rotation.z = pose.roll * 0.24
    torso.position.z = s.recoil * 0.015
    gear.position.z = -pose.breathing * 0.003
    gear.position.y = pose.breathing * 0.003
    head.position.y = gear.position.y
    if (walking) return
    // Rotation autour du bassin, appuis indépendants du haut du corps.
    torso.rotation.x = load?.pitch ?? 0
    torso.rotation.z += load?.roll ?? 0
    torso.position.set(0, 0.63, 0).applyQuaternion(torso.quaternion)
    torso.position.y += (load?.bounce ?? 0) - 0.63
    torso.position.z += s.recoil * 0.015
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const foot = restingFoot(role, side, standing)
      shoes[i].position.set(foot.x, foot.y, foot.z)
      const pedal = role === 'driver' ? Math.min(0.11, Math.abs(s.speed) * 0.009) + steer * side * 0.11 : 0
      shoes[i].rotation.set(foot.roll + pedal, foot.yaw, 0, 'YXZ')
    }
  }
  return { person, head, animate, ready, shoes, torso, suit, gear, cover }
}
