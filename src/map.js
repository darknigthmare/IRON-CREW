import { terrainFor } from './terrain.js'
import { routeMetres } from './missions.js'

// Un carreau de 250 mètres garde la même échelle dans les deux axes.
// Seul le fond topographique est mis en cache, une fois par secteur.
const sheets = new Map()
const cx = (x) => 320 + x * 0.3
const cy = (z) => 356 + z * 0.3
const ink = '#26382d',
  paper = '#f4ecd3',
  red = '#9d361d'

function hillshade(t) {
  const size = 400
  const buffer = document.createElement('canvas')
  buffer.width = buffer.height = size
  const c = buffer.getContext('2d')
  const im = c.createImageData(size, size)
  const alpine = t.id === 'cimes',
    coast = t.id === 'delta'
  const above = new Float32Array(size)
  let seed = 217
  for (let j = 0; j < size; j++) {
    const z = (j - size / 2) * 5 + 2.5
    const centre = t.roadX(z),
      alternate = t.branch.xAt(z)
    let previous
    for (let i = 0; i < size; i++) {
      const x = (i - size / 2) * 5 + 2.5
      const h = t.height(x, z, centre, alternate)
      const water = coast && h < t.waterLevel
      const slope = i && j ? previous + above[i] - 2 * h : 0
      const spacing = alpine ? 20 : 5
      const contour =
        !water && i && j && Math.floor(h / spacing) !== Math.floor((above[i] + previous) / 2 / spacing)
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const v = Math.max(-48, Math.min(31, slope * (alpine ? 4 : 9))) + (seed >>> 28) - 7 - (contour ? 32 : 0)
      const p = 4 * (size * j + i)
      const forest = alpine
        ? Math.max(0, 1 - Math.abs(h - 79) / 38)
        : Math.max(0, Math.sin(z / 65) * Math.cos(x / 56))
      im.data[p] = (water ? 113 : alpine ? 216 : 207) + v - forest * 31
      im.data[p + 1] = (water ? 162 : alpine ? 218 : 201) + v - forest * 11
      im.data[p + 2] = (water ? 172 : alpine ? 208 : 166) + v - forest * 19
      im.data[p + 3] = 255
      previous = above[i] = h
    }
  }
  c.putImageData(im, 0, 0)
  return buffer
}
function line(c, a, b) {
  c.beginPath()
  c.moveTo(...a)
  c.lineTo(...b)
  c.stroke()
}
function road(c, xAt, from, to, color, width) {
  c.beginPath()
  for (let z = from; z >= to; z -= 2) c.lineTo(cx(xAt(z)), cy(z))
  c.lineTo(cx(xAt(to)), cy(to))
  c.lineWidth = width
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color
  c.stroke()
}
function chart(t) {
  const page = document.createElement('canvas')
  page.width = 640
  page.height = 732
  const c = page.getContext('2d')
  c.fillStyle = paper
  c.fillRect(0, 0, 640, 732)
  c.drawImage(hillshade(t), 20, 56, 600, 600)
  c.strokeStyle = '#34433260'
  for (let i = 1; i < 8; i++) {
    line(c, [20 + i * 75, 56], [20 + i * 75, 656])
    line(c, [20, 56 + i * 75], [620, 56 + i * 75])
  }
  c.strokeStyle = ink
  c.lineWidth = 2
  c.strokeRect(20, 56, 600, 600)
  c.fillStyle = ink
  c.font = 'bold 27px "Barlow Condensed",sans-serif'
  c.fillText(t.name.toUpperCase(), 20, 38)
  c.font = 'bold 19px monospace'
  c.fillText('250 m', 553, 36)
  c.lineWidth = 5
  line(c, [462, 30], [537, 30])
  line(c, [462, 25], [462, 35])
  line(c, [537, 25], [537, 35])
  c.fillText('N', 51, 95)
  c.beginPath()
  c.moveTo(57, 100)
  c.lineTo(44, 144)
  c.lineTo(57, 134)
  c.lineTo(70, 144)
  c.fill()
  c.fillStyle = '#504633a6'
  for (const b of t.buildings) c.fillRect(cx(b.x - b.w / 2), cy(b.z - b.d / 2), b.w * 0.3, b.d * 0.3)
  for (const [color, width] of [
    [ink, 10],
    [paper, 5],
  ]) {
    road(c, t.roadX, t.garage.z, t.route.at(-1).z, color, width)
    road(c, t.branch.xAt, t.branch.start, t.branch.end, color, width)
  }
  for (const p of t.landmarks.slice(0, 2)) {
    const x = cx(p.x),
      y = cy(p.z)
    c.fillStyle = ink
    c.fillRect(x - 5, y - 5, 10, 10)
    // Sur la troisième halte le cartouche est toujours placé à gauche.
    const dy = p === t.landmarks[0] ? 0 : 18
    c.font = 'bold 19px "Barlow Condensed",sans-serif'
    c.strokeStyle = paper
    c.lineWidth = 4
    c.strokeText(p.label, x + 13, y + 6 + dy)
    c.fillText(p.label, x + 13, y + 6 + dy)
  }
  return page
}

export function drawMap(
  canvas,
  mode,
  s,
  path = s?.route,
  mapId = s?.mapId || 'orne',
  alternate = s?.branch,
  surveyed = [],
) {
  const t = terrainFor(mapId)
  if (!sheets.has(mapId)) sheets.set(mapId, chart(t))
  const c = canvas.getContext('2d')
  const training = mode === 'training'
  const stops = training ? [t.trainingGoal] : (path ?? t.route)
  const points = [{ ...t.garage, label: 'Garage' }, ...stops]
  const activeStage = (s?.stage ?? 0) + 1
  const inFork = s && s.z <= t.branch.start && s.z >= t.branch.end
  const secondary = !training && (inFork ? s.branchActive : alternate)
  const xAt = secondary ? t.branch.xAt : t.roadX
  c.save()
  c.scale(canvas.width / 640, canvas.height / 732)
  c.drawImage(sheets.get(mapId), 0, 0)
  road(c, xAt, t.garage.z, Math.min(...points.map((p) => p.z)), red, 5)
  for (const [i, p] of points.entries()) {
    const x = cx(p.x),
      y = cy(p.z)
    const visits = points.flatMap((point, n) => (point.z === p.z && point.x === p.x ? [n] : []))
    if (i !== visits[0]) continue
    const active = visits.includes(activeStage)
    const past = i && visits.at(-1) < activeStage
    const label = (i ? visits.map((n) => '0' + n).join('/') + '   ' : '') + p.label.toUpperCase()
    c.font = 'bold 23px "Barlow Condensed",sans-serif'
    const width = Math.min(226, c.measureText(label).width + 22)
    const right = i > 0 && p.z !== t.route[2].z && x <= 336
    const l = right ? x + 22 : x - 22 - width
    c.fillStyle = c.strokeStyle = active ? red : past ? '#47604b' : ink
    c.lineWidth = 3
    line(c, [x, y], [right ? l : l + width, y])
    c.fillRect(l, y - 17, width, 34)
    c.beginPath()
    c.arc(x, y, 10, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = c.strokeStyle = paper
    c.stroke()
    c.fillText(label, l + 11, y + 8, width - 22)
  }
  if (training) {
    for (const p of t.survey) {
      const x = cx(p.x),
        y = cy(p.z)
      c.lineWidth = 4
      c.fillStyle = surveyed.includes(p.kind) ? '#2e7158' : red
      c.strokeStyle = paper
      c.beginPath()
      c.arc(x, y, 10, 0, Math.PI * 2)
      c.fill()
      c.stroke()
      if (p.kind === 'fork') {
        c.font = 'bold 20px "Barlow Condensed",sans-serif'
        const left = p.x < t.roadX(p.z)
        c.textAlign = left ? 'right' : 'left'
        c.strokeText(p.label, x + (left ? -17 : 17), y + 7)
        c.fillText(p.label, x + (left ? -17 : 17), y + 7)
        c.textAlign = 'left'
      }
    }
  }
  c.font = 'bold 22px "Barlow Condensed",sans-serif'
  c.fillStyle = ink
  c.fillText(
    training
      ? 'RELEVÉS   ' + surveyed.length + ' / 3'
      : secondary
        ? t.branch.name.toUpperCase()
        : 'ROUTE PRINCIPALE',
    20,
    702,
    280,
  )
  c.textAlign = 'right'
  const metres = routeMetres(stops, mapId, secondary === true)
  c.fillText(
    s
      ? 'E ' + Math.round(s.x + 1000) + '  /  N ' + Math.round(1000 - s.z) + ' m'
      : Math.round(metres).toLocaleString('fr-FR') + ' m   ·   4 km²',
    620,
    702,
  )
  if (s) {
    c.translate(cx(s.x), cy(s.z))
    c.rotate(s.yaw)
    c.lineWidth = 4
    c.strokeStyle = paper
    c.fillStyle = '#124774'
    c.beginPath()
    c.moveTo(0, -19)
    c.lineTo(13, 13)
    c.lineTo(0, 7)
    c.lineTo(-13, 13)
    c.closePath()
    c.stroke()
    c.fill()
  }
  c.restore()
  canvas.setAttribute('aria-label', t.name + ' · ' + points.map((p) => p.label).join(' → '))
}
