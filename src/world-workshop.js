import { lightCycle } from './sky-cycle.js'
import { baseRooms } from './base-rooms.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { grain, paint, rng } from './world-art.js'

// The floor has two sets of UVs. The paint, cracks and oil follow the room,
// while the aggregate repeats at its original physical scale.
export function slab(mesh, textures) {
  const { map } = mesh.material
  if (!textures.low) {
    mesh.material.dispose()
    mesh.material = new THREE.MeshStandardMaterial({
      map,
      normalMap: textures.concreteN,
      roughness: 0.71,
      normalScale: new THREE.Vector2(0.29, 0.29),
    })
  }
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.aggregate = { value: textures.concrete }
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_NORMALMAP
        vNormalMapUv=vMapUv*vec2(4.,6.);
      #endif
    `,
    )
    shader.fragmentShader =
      'uniform sampler2D aggregate;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
      vec3 aggregateColor=texture2D(aggregate,vMapUv*vec2(4.,6.)).rgb;
      float grit=dot(aggregateColor,vec3(.27,.65,.08));
      diffuseColor.rgb *= clamp(grit*13.4,.4,1.58);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      roughnessFactor = .46 + .4*smoothstep(.04,.18,grit);
    `,
        )
  }
}

function wires(scene, low) {
  const pieces = []
  function cable(points, r, color, segments) {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
    const g = new THREE.TubeGeometry(path, segments, r, low ? 5 : 9)
    const rgb = new THREE.Color(color),
      attr = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
    g.setAttribute('color', attr)
    pieces.push(g)
  }
  // Travelling crane, steel hook and rubber supply lines.
  cable(
    [
      [-4, 3.8, 825],
      [-4, 3.52, 825],
      [-3.83, 3.32, 825],
      [-3.88, 3.13, 825],
      [-4.12, 3.12, 825],
      [-4.24, 3.33, 825],
    ],
    0.063,
    0x444342,
    25,
  )
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const z = 805 + (29 / 6) * j
      cable(
        [
          [s * 9.31, 5.75, z],
          [s * 9.24, 5.38, z + 2.31],
          [s * 9.31, 5.75, z + 29 / 6],
        ],
        0.026,
        0x202327,
        9,
      )
    }
    for (const z of [809, 824.1]) {
      const points = [
        [s * 9.5, 0.27, z - 0.71],
        [s * 9.5, 1.37, z - 0.69],
      ]
      for (let i = 0; i < 44; i++) {
        const a = (i / 11) * Math.PI * 2
        points.push([s * (9.53 - i * 0.006), 1.58 + Math.sin(a) * 0.56, z - 0.41 * Math.cos(a)])
      }
      points.push([s * 9.41, 0.7, z - 0.22], [s * 9.42, 0.51, z + 0.05])
      cable(points, 0.028, z === 809 ? 0x9a4222 : 0x28251e, 62)
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = -9.2 + i * 0.74
    cable(
      [
        [x, 5.5, 824.52],
        [x + 0.34, 4.7, 824.51],
        [x + 0.74, 5.5, 824.52],
      ],
      0.038,
      0x202327,
      12,
    )
  }
  const lines = new THREE.Mesh(mergeGeometries(pieces), new THREE.MeshLambertMaterial({ vertexColors: true }))
  lines.receiveShadow = true
  scene.add(lines)
  return lines
}

function dustBeams(scene) {
  // Wide strips of softly scattered sunlight originating at the high windows.
  const shafts = paint(256, 256, (c, w, h) => {
    const rand = rng(8925)
    const falloff = c.createLinearGradient(0, 0, 0, h)
    falloff.addColorStop(0, '#ffdea6cb')
    falloff.addColorStop(0.58, '#ffebb351')
    falloff.addColorStop(1, '#fff0ce00')
    c.fillStyle = falloff
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'destination-in'
    const edge = c.createLinearGradient(0, 0, w, 0)
    edge.addColorStop(0, '#fff0')
    edge.addColorStop(0.17, '#ffff')
    edge.addColorStop(0.92, '#fffc')
    edge.addColorStop(1, '#fff0')
    c.fillStyle = edge
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 58; i++) {
      c.fillStyle = 'rgba(0,0,0,' + rand() * 0.65 + ')'
      c.fillRect(rand() * w, 0, rand() * 8, h)
    }
  })
  const geometry = new THREE.BufferGeometry()
  const vertices = [],
    uv = [],
    indices = []
  for (let j = 0; j < 5; j++) {
    const z = 805.2 + (j * 29) / 6
    for (const y of [5.26, 5.95, 6.32]) {
      const k = vertices.length / 3
      vertices.push(-9.83, y, z, -9.83, y, z + 4.4, -1.32, -0.07, z + 7.86, -1.32, -0.07, z + 13.2)
      uv.push(0, 1, 1, 1, 0, 0, 1, 0)
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  const shaftsMesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      map: shafts,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.117,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  shaftsMesh.material.forceSinglePass = true
  scene.add(shaftsMesh)
  return shaftsMesh
}

// Schéma de liaison du garage, une bande par halte pour garder lisibles
// les quatre premières stations rapprochées. Le kilométrage est mesuré
// le long de la chaussée principale et ne dépend pas de cet espacement.
function routeBoard({ name, roadX, route, branches, garage, bounds }) {
  return paint(1024, 640, (c, w, h) => {
    c.fillStyle = '#192e2a'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#395148'
    c.lineWidth = 1
    for (let i = 0; i < 12; i++) {
      c.beginPath()
      c.moveTo(32 + i * 43, 114)
      c.lineTo(32 + i * 43, 589)
      c.moveTo(32, 114 + i * 43)
      c.lineTo(505, 114 + i * 43)
      c.stroke()
    }
    function text(t, x, y, size, color, limit = 440) {
      c.fillStyle = color
      c.font = 'bold ' + size + 'px sans-serif'
      c.fillText(t, x, y, limit)
    }
    text('SECTEUR   /   ' + name.toUpperCase(), 35, 68, 46, '#ffecbc', 730)
    text(
      (bounds.maxX - bounds.minX) / 1000 + ' × ' + (bounds.maxZ - bounds.minZ) / 1000 + ' km',
      774,
      68,
      40,
      '#efaa5a',
      224,
    )
    const sites = [garage, ...route]
    const X = (x) => 265 + x * 0.08
    const Y = (i) => 563 - i * 53
    const distances = [0]
    for (let i = 1; i < sites.length; i++) {
      const a = sites[i - 1].z,
        b = sites[i].z
      const line = (from, to, xAt, color) => {
        let metres = 0
        c.strokeStyle = color
        c.lineWidth = 7
        c.beginPath()
        let x = xAt(from)
        for (let z = from; z >= to; z--) {
          const next = xAt(z)
          if (z !== from) metres += Math.hypot(1, next - x)
          c.lineTo(X(next), Y(i - 1 + (a - z) / (a - b)))
          x = next
        }
        c.stroke()
        return metres
      }
      for (const fork of branches.filter((p) => p.start <= a && p.end >= b))
        line(fork.start, fork.end, fork.xAt, '#efa342')
      distances.push(distances.at(-1) + line(a, b, roadX, '#ecede0'))
    }
    for (const [i, p] of sites.entries()) {
      c.beginPath()
      c.arc(X(p.x), Y(i), 18, 0, Math.PI * 2)
      c.fillStyle = '#b9592a'
      c.fill()
      text(i, X(p.x) - 8, Y(i) + 10, 28, '#ffefcc')
      text('0' + i, 534, 151 + 53 * i, 28, '#efaa5a')
      text(i ? p.label : 'Départ atelier', 590, 151 + 53 * i, 32, '#f1e5c4', 291)
      text((distances[i] / 1000).toFixed(1).replace('.', ',') + ' km', 893, 151 + 53 * i, 26, '#b8d7ce', 110)
    }
    text('N ↑', 43, 151, 28, '#c7ccb5')
    text('SCHÉMA   /   DÉTOURS EN ORANGE', 35, 617, 24, '#efaa5a')
    grain(c, w, h, 18)
  })
}

// Les deux cartes partagent une texture dynamique. Une seule réécriture lors
// d’un changement de destination, y compris au retour en arrière d’un replay.
function itinerary(map, terrain) {
  let previous = '',
    blank
  return (state) => {
    const selected = state.visit && state.visit !== 'range' && terrain.route[state.visit]
    const key = selected ? state.visit + '/' + state.branch : ''
    if (previous === key) return
    const canvas = map.image
    const c = canvas.getContext('2d')
    if (!blank) {
      blank = document.createElement('canvas')
      blank.width = canvas.width
      blank.height = canvas.height
      blank.getContext('2d').drawImage(canvas, 0, 0)
    }
    c.drawImage(blank, 0, 0)
    if (selected) {
      const i = Number(state.visit) + 1
      c.save()
      c.strokeStyle = '#ffcb6e'
      c.lineWidth = 5
      c.strokeRect(526, 118 + i * 53, 481, 47)
      c.beginPath()
      c.arc(265 + selected.x * 0.08, 563 - i * 53, 25, 0, Math.PI * 2)
      c.stroke()
      c.fillStyle = '#192e2a'
      c.fillRect(25, 590, 534, 46)
      c.fillStyle = '#ffcf81'
      c.font = 'bold 23px sans-serif'
      c.fillText(state.branch ? 'TRACÉ   /   VOIES SECONDAIRES' : 'TRACÉ   /   ROUTE PRINCIPALE', 35, 617)
      c.restore()
    }
    map.needsUpdate = true
    previous = key
  }
}

export function workshop(scene, { detail, drum, light, box, plaque, textures }, tape, terrain) {
  box(-9.56, 2.52, 821.83, 0.16, 2.34, 3.8, 0x927951)
  const map = routeBoard(terrain)
  const mark = itinerary(map, terrain)
  plaque(-9.47, 2.52, 821.83, 3.62, 2.23, map, Math.PI / 2)
  const controls = baseRooms({ detail, drum, light, box, plaque }, map)
  const rand = rng(203)
  const lines = wires(scene, textures.low)
  const lightBeams = dustBeams(scene)
  const panes = []
  const moonlight = new THREE.Color(0x7794bc)
  const black = 0x232524,
    steel = 0x424e4b,
    iron = 0x827c69
  const windows = paint(2048, 128, (c, w, h) => {
    const light = c.createLinearGradient(0, 0, 0, h)
    light.addColorStop(0, '#342b30db')
    light.addColorStop(0.12, '#ffc58682')
    light.addColorStop(0.65, '#efdbc37b')
    light.addColorStop(1, '#363737de')
    c.fillStyle = light
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 380; i++) {
      c.fillStyle = 'rgba(70,50,21,' + rand() * 0.25 + ')'
      c.fillRect(rand() * w, 0, rand() * 4, rand() * h)
    }
    grain(c, w, h, 34)
  })
  for (const s of [-1, 1]) {
    const face = (-s * Math.PI) / 2
    const glass = plaque(s * 9.984, 5.7, 819.5, 28.96, 1.68, windows, face)
    Object.assign(glass.material, {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      emissive: s < 0 ? new THREE.Color(0xefbd73) : new THREE.Color(0x858f97),
    })
    panes.push([glass.material, glass.material.emissive.clone()])
    for (let j = 0; j < 7; j++) {
      const z = 805 + (29 / 6) * j
      for (const d of [-1, 1]) {
        detail(s * 9.73, 3.76, z + d * 0.195, 0.46, 7.53, 0.042, steel)
        for (const y of [0.15, 0.34, 2.93, 3.33, 4.32, 5.66, 6.83]) {
          detail(s * 9.493, y, z + 0.112 * d, 0.054, 0.072, 0.077, iron)
        }
      }
      detail(s * 9.47, 6.83, z, 0.07, 0.63, 0.54, 0x596161)
      if (j < 6) {
        detail(s * 9.85, 5.94, z + 2.42, 0.13, 0.048, 4.83, steel)
        detail(s * 9.36, 5.45, z + 2.42, 0.083, 0.061, 4.83, black)
        // Eye bolts, access plates, and contact shadows around the footing.
        detail(s * 9.57, 0.14, z + 2.42, 0.39, 0.2, 4.76, black)
      }
    }
    // Suspended power rails and cable guides.
    for (const x of [1.73, 3.9, 6.1, 8.52]) {
      detail(s * x, 9.44 - 0.203 * x, 819.5, 0.16, 0.13, 29.3, steel)
    }
    for (const y of [2.91, 3.14]) detail(s * 9.73, y, 824.3, 0.11, 0.08, 18.3, iron)
    for (const z of [809, 824.1]) {
      detail(s * 9.61, 1.92, z, 0.27, 0.68, 0.48, steel)
      detail(s * 9.4, 2.1, z, 0.46, 0.075, 0.41, iron)
      detail(s * 9.4, 0.49, z + 0.05, 0.084, 0.22, 0.07, 0xbe8633)
    }
    // Pegboard with wrenches and hand tools above the workbench.
    detail(s * 9.65, 2.05, 812.35, 0.17, 1.36, 3.16, 0x203134)
    for (let i = 0; i < 13; i++) {
      const z = 810.98 + i * 0.224
      const h = 0.31 + rand() * 0.36
      detail(s * 9.53, 2.42 - h * 0.5, z, 0.063, h, 0.052, iron)
      detail(s * 9.52, 2.4, z, 0.067, 0.13, 0.135, iron)
      detail(s * 9.51, 2.44, z, 0.086, 0.091, 0.072, black)
      detail(s * 9.53, 2.47 - h, z, 0.078, 0.164, 0.073, i % 3 === 0 ? 0xaa3e14 : black)
    }
    box(s * 9.53, 2.73, 812.35, 0.38, 0.081, 3.26, steel)
    light(s * 9.4, 2.68, 812.35, 0.09, 0.04, 3.1, 0xffefbb)
    for (let i = 0; i < 4; i++) {
      const y = 0.18 + 0.338 * i
      drum(s * 9.114, y, 807.06, 1.07, 0.329, 1.07, 0x2a2926)
      for (const d of [-1, 1]) drum(s * 9.114, y + d * 0.076, 807.06, 1.097, 0.064, 1.097, 0x343330)
    }
    drum(s * 9.114, 1.358, 807.06, 0.63, 0.03, 0.63, 0x141512)
    // Door runners, diagonal braces and lock bars on the rear sliding doors.
    for (const y of [0.18, 1.82, 5.64]) detail(s * 2.83, y, 833.42, 5.68, 0.17, 0.082, steel)
    detail(s * 2.83, 3.74, 833.43, 6.43, 0.135, 0.071, steel, 0, 0, s * 0.608)
    for (const x of [0.13, 5.58]) detail(s * x, 2.93, 833.42, 0.135, 5.86, 0.122, steel)
    detail(s * 0.24, 1.19, 833.31, 0.067, 0.57, 0.13, iron)
    for (let j = 0; j < 21; j++)
      for (const y of [1.81, 5.64]) {
        detail(s * (0.19 + j * 0.26), y, 833.367, 0.05, 0.058, 0.046, iron)
      }
    plaque(s * 4.44, 1.46, 833.36, 1.73, 0.34, tape, Math.PI)
    for (let j = 0; j < 3; j++) {
      const x = -4 + s * (0.1 + j * 0.16)
      drum(x, 5.3, 824.485, 0.21, 0.091, 0.21, iron, Math.PI / 2)
      drum(x, 5.3, 824.423, 0.134, 0.061, 0.134, black, Math.PI / 2)
    }
    for (const x of [2.33, 4.86, 7.31]) plaque(x * s, 5.74, 824.72, 1.12, 0.224, tape, Math.PI)
  }
  plaque(-4, 3.9, 824.78, 1.06, 0.34, tape, Math.PI)
  return (camera, state) => {
    controls(state)
    mark(state)
    const { x, z } = camera.position
    lines.visible = Math.abs(x) < 60 && Math.abs(z - 820) < 65
    const { day, overcast, dusk, night } = lightCycle(state)
    for (const [mat, color] of panes)
      mat.emissive
        .copy(color)
        .lerp(moonlight, night)
        .multiplyScalar(day + 0.54 * overcast + 0.19 * dusk + 0.045 * night)
    lightBeams.material.opacity = 0.117 * day
    lightBeams.visible = lines.visible && Math.abs(x) < 10.35 && z > 799 && z < 834 && day > 0.01
  }
}
