import * as T from 'three'
import { colors } from './forge.js'

// Le ruban suit une paire de rouleaux de diamètres distincts. Trois
// bandes tissées partagent les mêmes normales et deux lisières jaunes.
export function strapWebbing(parent, role) {
  const edge = [-0.019, -0.016, 0.016, 0.019]
  const arc = 7,
    span = 12,
    rows = arc + span + arc + 1
  const geom = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(rows * 18), 3)
  const tint = new T.BufferAttribute(new Float32Array(rows * 18), 3)
  const faces = []
  const thread = new T.Color(colors.yellow),
    leather = new T.Color(colors.hide)
  pos.setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < 6; j++) {
      const n = i * 6 + j
      const color = j === 2 || j === 3 ? leather : thread
      tint.setXYZ(n, color.r, color.g, color.b)
      if (i && j % 2) faces.push(n - 7, n - 6, n - 1, n - 6, n, n - 1)
    }
  }
  geom.setIndex(faces)
  geom.setAttribute('position', pos)
  geom.setAttribute('color', tint)
  const cloth = new T.Mesh(geom, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  cloth.name = 'Sangle ' + role
  cloth.userData.contactPart = 'Sangle'
  cloth.frustumCulled = false
  parent.add(cloth)
  const row = (n, x, y, z) => {
    for (let j = 0; j < 6; j++) pos.setXYZ(6 * n + j, x + edge[(j + 1) >> 1], y, z)
  }
  return (head, grip, tension, sway) => {
    cloth.visible = grip.visible
    if (!cloth.visible) return
    const a = head.position,
      b = grip.position
    const elbow = b.y + 0.084
    for (let i = 0; i <= arc; i++) {
      const angle = (Math.PI * i) / arc
      row(i, a.x, a.y + 0.035 * Math.sin(angle), a.z - 0.035 * Math.cos(angle))
      row(arc + span + i, b.x, elbow - 0.012 * Math.sin(angle), b.z + 0.012 * Math.cos(angle))
    }
    for (let i = 1; i < span; i++) {
      const p = i / span
      const flex = Math.sin(Math.PI * p)
      const camber = (0.012 * (1 - tension) + 0.36 * sway) * flex
      row(
        arc + i,
        T.MathUtils.lerp(a.x, b.x, p),
        T.MathUtils.lerp(a.y, elbow, p),
        T.MathUtils.lerp(a.z + 0.035, b.z + 0.012, p) + camber,
      )
    }
    pos.needsUpdate = true
    geom.computeVertexNormals()
    geom.computeBoundingBox()
  }
}

// L'heure du lâcher vient de la simulation. La phase est reproductible
// en coopération et en relecture, même après un saut dans le temps.
export function strapSway(state, role, weight) {
  const release = state.access?.released?.[role]
  if (release == null) return 0
  const age = state.time - release
  if (age <= 0 || age > 2) return 0
  return (1 - weight) * 0.048 * Math.sin(age * 19) * Math.exp(-age * 3.9)
}
