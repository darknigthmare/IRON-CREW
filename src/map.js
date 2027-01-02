import { terrainFor } from './terrain.js'
import { relief } from './highlands.js'
import { routeMetres } from './missions.js'
import { emptied, opened, roadSites } from './road-events.js'

// Une feuille par secteur et une seule fenêtre agrandie, même en exploration.
const sheets = new Map()
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
function projection(t, focus) {
  const size = focus ? 2000 : t.bounds.maxX - t.bounds.minX
  const { minX, maxX, minZ, maxZ } = t.bounds
  const left = focus ? clamp(focus.x - size / 2, minX, maxX - size) : minX
  const top = focus ? clamp(focus.z - size / 2, minZ, maxZ - size) : minZ
  const scale = 600 / size
  return { left, top, size, scale, cx: (x) => 20 + (x - left) * scale, cy: (z) => 56 + (z - top) * scale }
}
const ink = '#26382d',
  paper = '#f4ecd3',
  red = '#9d361d'

function hillshade(t, frame) {
  const size = 480
  const step = frame.size / size
  const buffer = document.createElement('canvas')
  buffer.width = buffer.height = size
  const c = buffer.getContext('2d')
  const im = c.createImageData(size, size)
  const alpine = t.id === 'cimes' || t.id === 'chaine',
    coast = t.id === 'delta'
  const above = new Float32Array(size)
  let seed = 217
  for (let j = 0; j < size; j++) {
    const z = frame.top + (j + 0.5) * step
    const centre = t.roadX(z),
      alternate = t.alternateX(z)
    let previous
    for (let i = 0; i < size; i++) {
      const x = frame.left + (i + 0.5) * step
      const h = t.height(x, z, centre, alternate)
      const water = coast && h < t.waterLevel
      const slope = i && j ? previous + above[i] - 2 * h : 0
      const spacing = (alpine ? 20 : 5) * (step > 10 ? 2 : 1)
      const contour =
        !water && i && j && Math.floor(h / spacing) !== Math.floor((above[i] + previous) / 2 / spacing)
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const v =
        Math.max(-48, Math.min(31, (slope * (alpine ? 4 : 9) * 5) / step)) +
        (seed >>> 28) -
        7 -
        (contour ? 32 : 0)
      const p = 4 * (size * j + i)
      const forest = alpine ? Math.max(0, 1 - Math.abs(h - 79) / 38) : Math.max(0, relief(z * 2.7, x * 2.7))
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
function road(c, { cx, cy, top, size }, xAt, from, to, color, width) {
  const start = Math.min(from, top + size)
  const end = Math.max(to, top)
  c.beginPath()
  for (let z = start; z >= end; z -= 3) c.lineTo(cx(xAt(z)), cy(z))
  c.lineTo(cx(xAt(end)), cy(end))
  c.lineWidth = width
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color
  c.stroke()
}
function chart(t, frame) {
  const { cx, cy, scale, size } = frame
  const page = document.createElement('canvas')
  page.width = 640
  page.height = 732
  const c = page.getContext('2d')
  c.fillStyle = paper
  c.fillRect(0, 0, 640, 732)
  c.drawImage(hillshade(t, frame), 20, 56, 600, 600)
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
  c.fillText(size === 2000 ? '250 m' : size / 8000 + ' km', 553, 36)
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
  c.save()
  c.beginPath()
  c.rect(20, 56, 600, 600)
  c.clip()
  c.fillStyle = '#504633a6'
  for (const b of [...t.buildings, ...t.outposts])
    c.fillRect(cx(b.x - b.w / 2), cy(b.z - b.d / 2), b.w * scale, b.d * scale)
  for (const [color, width] of [
    [ink, 9],
    [paper, 4],
  ]) {
    road(c, frame, t.roadX, t.garage.z, t.route.at(-1).z, color, width)
    for (const b of t.branches) road(c, frame, b.xAt, b.start, b.end, color, width)
  }
  c.restore()
  return page
}

function base(t, frame) {
  const key = frame.size !== 2000 ? t.id : 'zoom'
  const stamp = [t.id, frame.left, frame.top].join('/')
  if (sheets.get(key)?.stamp !== stamp) sheets.set(key, { stamp, page: chart(t, frame) })
  return sheets.get(key).page
}

function dot(c, x, y, color, radius) {
  c.fillStyle = color
  c.strokeStyle = paper
  c.lineWidth = 3
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.fill()
  c.stroke()
}

function caption(c, x, y, text, color, used) {
  c.font = 'bold 22px "Barlow Condensed",sans-serif'
  const w = Math.min(229, c.measureText(text).width + 23)
  // Les haltes proches du garage n'ont que 26 pixels d'écart sur la feuille
  // de 8 km. Décaler les étiquettes, jamais les coordonnées des fanions.
  const sides = x > 320 ? [-1, 1] : [1, -1]
  for (const dy of [0, -25, 25, -49, 49, -73, 73]) {
    const top = clamp(y + dy, 76, 636)
    for (const dir of sides) {
      const l = dir > 0 ? x + 23 : x - w - 23
      if (l < 24 || l + w > 616) continue
      if (used.some((b) => Math.abs(b.top - top) < 37 && b.l < l + w + 4 && b.l + b.w + 4 > l)) continue
      used.push({ l, top, w })
      c.strokeStyle = c.fillStyle = color
      c.lineWidth = 3
      line(c, [x, y], [dir > 0 ? l : l + w, top])
      c.fillRect(l, top - 16, w, 32)
      c.fillStyle = paper
      c.fillText(text, l + 11, top + 8, w - 22)
      return
    }
  }
}

export function drawMap(
  canvas,
  mode,
  s,
  path = s?.route,
  mapId = s?.mapId || 'orne',
  alternate = s?.branch,
  surveyed = [],
  beginner = false,
) {
  const t = terrainFor(mapId)
  const side = t.bounds.maxX - t.bounds.minX,
    areaKm2 = side ** 2 / 1e6
  const sector = canvas.parentElement.querySelector('[data-scale="sector"]')
  if (sector) sector.textContent = 'Secteur · ' + side / 1000 + ' km'
  const c = canvas.getContext('2d')
  const pair = mode === 'floodPair' || s?.floodExercise
  const training = mode === 'training' && !pair
  const stops = training ? [s?.goal ?? t.trainingGoal] : (path ?? t.route)
  const points = pair ? stops : [{ ...t.garage, label: 'Garage' }, ...stops]
  const origin = points[0]
  const activeStage = (s?.stage ?? 0) + (pair ? 0 : 1)
  const tracking = !!s && beginner
  const current = tracking ? t.branchAt(s.z) : null
  const xAt = (z) => {
    const b = t.branchAt(z)
    return b && (b === current ? s.branchActive : alternate) ? b.xAt(z) : t.roadX(z)
  }
  const last = Math.min(...points.map((p) => p.z))
  const buttons = canvas.parentElement.querySelectorAll('[data-scale]')
  // Le zoom papier prend pour origine la dernière halte inscrite au carnet.
  const position = tracking ? s : (stops[(s?.stage ?? 0) - 1] ?? origin)
  canvas.dataset.navigation = tracking ? 'gps' : 'paper'
  const local = canvas.parentElement.querySelector('[data-scale="local"]')
  if (local && s && !tracking) local.textContent = 'Départ d’étape · 2 km'

  const page = { paint }
  if (s) editors.set(canvas, page)
  function paint(focus) {
    const frame = projection(t, focus)
    page.focus = focus
    page.frame = frame
    const { cx, cy } = frame
    const used = []
    const visible = (x, y) => x >= 20 && x <= 620 && y >= 56 && y <= 656
    canvas.dataset.local = String(!!focus)
    for (const button of buttons)
      button.setAttribute('aria-pressed', String(!!focus === (button.dataset.scale === 'local')))
    c.save()
    c.scale(canvas.width / 640, canvas.height / 732)
    c.drawImage(base(t, frame), 0, 0)
    c.save()
    c.beginPath()
    c.rect(20, 56, 600, 600)
    c.clip()
    if (tracking && training && s.visit)
      road(c, frame, xAt, Math.max(s.z, s.goal.z), Math.min(s.z, s.goal.z), red, 5)
    else road(c, frame, xAt, origin.z, last, red, 5)
    if (!training) {
      for (const p of t.route) if (!points.some((q) => q.z === p.z)) dot(c, cx(p.x), cy(p.z), ink, 5)
    }
    const symbols = []
    for (const [i, p] of points.entries()) {
      const x = cx(p.x),
        y = cy(p.z)
      if (!visible(x, y)) continue
      if (training && i && t.outposts.some((o) => o.label === p.label)) {
        dot(c, x, y, red, 9)
        continue
      }
      const visits = points.flatMap((point, n) => (point.z === p.z && point.x === p.x ? [n] : []))
      if (i !== visits[0]) continue
      const color = visits.includes(activeStage) ? red : i && visits.at(-1) < activeStage ? '#47604b' : ink
      const title =
        (i ? visits.map((n) => String(n).padStart(2, '0')).join('/') + '   ' : '') + p.label.toUpperCase()
      caption(c, x, y, title, color, used)
      symbols.push([x, y, color, focus ? 10 : 7])
    }
    if (training) {
      for (const p of t.survey) {
        const x = cx(p.x),
          y = cy(p.z)
        if (!visible(x, y)) continue
        const color = surveyed.includes(p.kind) ? '#2e7158' : red
        caption(c, x, y, p.label.toUpperCase(), color, used)
        symbols.push([x, y, color, focus ? 10 : 7])
      }
    }
    for (const args of symbols) dot(c, ...args)
    if (focus) hamletNames(c, frame, t, used)
    if (s?.road) roadside(c, frame, t, s)
    if (s) {
      const current = page.state?.() || s
      const paths = current.sketch || []
      marks(c, frame, page.draft ? [...paths, page.draft] : paths, current.notes || [])
    }
    if (tracking) {
      c.save()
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
      c.restore()
    }
    c.restore()
    c.font = 'bold 22px "Barlow Condensed",sans-serif'
    c.fillStyle = ink
    c.fillText(
      training
        ? 'RELEVÉS   ' + surveyed.length + ' / ' + t.survey.length
        : alternate
          ? 'VOIES SECONDAIRES'
          : 'ROUTE PRINCIPALE',
      20,
      702,
      275,
    )
    c.textAlign = 'right'
    const metres = Math.round(routeMetres(stops, mapId, !!alternate, origin.z))
    c.fillText(
      tracking
        ? 'E ' + Math.round(s.x - t.bounds.minX) + '  /  N ' + Math.round(t.bounds.maxZ - s.z) + ' m'
        : metres.toLocaleString('fr-FR') + ' m   ·   ' + areaKm2 + ' km²',
      620,
      702,
      310,
    )
    c.restore()
  }
  for (const button of buttons)
    button.onclick = () => {
      if (!page.draft) paint(button.dataset.scale === 'local' ? position : null)
    }
  canvas.onclick = (e) => {
    if (page.drawing) return
    if (canvas.dataset.local === 'true') return paint()
    // La carte est affichée en object-fit:contain sur mobile et en format
    // paysage. Ramener le toucher aux coordonnées du dessin, marges exclues.
    const rect = canvas.getBoundingClientRect()
    const scale = Math.min(rect.width / 640, rect.height / 732)
    const x = (e.clientX - rect.left - rect.width / 2) / scale + 300
    const z = (e.clientY - rect.top - rect.height / 2) / scale + 310
    if (Math.min(x, z) < 0 || Math.max(x, z) > 600) return
    paint({ x: t.bounds.minX + (x * side) / 600, z: t.bounds.minZ + (z * side) / 600 })
  }
  canvas.setAttribute('aria-label', t.name + ' · ' + points.map((p) => p.label).join(' → '))
  paint()
}

// Lieux-dits de la feuille à 2 km : un losange et le nom de la pancarte.
function hamletNames(c, { cx, cy }, t, used) {
  for (const p of t.places) {
    const x = cx(p.x),
      y = cy(p.z)
    if (x < 26 || x > 614 || y < 62 || y > 650) continue
    c.fillStyle = ink
    c.beginPath()
    c.moveTo(x, y - 7)
    c.lineTo(x + 7, y)
    c.lineTo(x, y + 7)
    c.lineTo(x - 7, y)
    c.fill()
    c.font = 'italic bold 18px "Barlow Condensed",sans-serif'
    const w = c.measureText(p.label).width
    const right = p.side > 0 ? x + w + 12 < 616 : x - w - 12 < 24
    const l = right ? x + 11 : x - w - 11
    if (used.some((b) => Math.abs(b.top - y) < 25 && b.l < l + w && b.l + b.w > l)) continue
    used.push({ l, top: y, w })
    c.fillText(p.label, l, y + 6)
  }
}

// L'équipage reporte seulement ce qu'il a déjà rencontré. Le triangle signale
// les ornières à retrouver au retour, le carré une réserve encore pleine.
function roadside(c, { cx, cy }, t, s) {
  for (const site of roadSites(t)) {
    if (site.kind === 'knock') continue
    const met = ['n', 's'].some((d) => s.road.seen[site.id + d])
    // Un fanion relevé annonce le lieu avant la rencontre.
    if (!met && s.road.notice !== site.id) continue
    if (site.kind === 'herd' && met) continue
    if (site.kind === 'cache' && emptied(s, site)) continue
    if (site.kind === 'tree' && opened(s, site)) continue
    const x = cx(t.roadX(site.z)),
      y = cy(site.z)
    c.fillStyle = site.kind === 'cache' ? '#47604b' : '#d98a12'
    c.strokeStyle = ink
    c.lineWidth = 2
    c.beginPath()
    if (site.kind !== 'cache') {
      c.moveTo(x, y - 11)
      c.lineTo(x + 11, y + 8)
      c.lineTo(x - 11, y + 8)
    } else c.rect(x - 8, y - 8, 16, 16)
    c.closePath()
    c.fill()
    c.stroke()
  }
}

// Les coordonnées des traits restent métriques quand on change d’échelle.
const editors = new WeakMap()
const colors = { commander: '#633579', gunner: '#a93c16', driver: '#0c598d', loader: '#225a36' }

function marks(c, frame, lines, notes) {
  const { cx, cy } = frame
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.font = 'bold 17px monospace'
  for (const { points, label, role } of lines) {
    c.beginPath()
    for (const [x, z] of points) c.lineTo(cx(x), cy(z))
    c.lineWidth = 6
    c.strokeStyle = '#fff5cfbf'
    c.stroke()
    c.lineWidth = 3.1
    c.strokeStyle = colors[role] || ink
    c.stroke()
    if (!label) continue
    const [x, z] = points.at(-1)
    const w = c.measureText(label).width + 14
    const left = clamp(cx(x) + 6, 21, 618 - w),
      top = clamp(cy(z) - 23, 58, 629)
    if (cx(x) < 20 || cx(x) > 620 || cy(z) < 56 || cy(z) > 656) continue
    c.fillStyle = c.strokeStyle
    c.fillRect(left, top, w, 24)
    c.fillStyle = paper
    c.fillText(label, left + 7, top + 18)
  }
  c.textAlign = 'center'
  for (const [i, n] of notes.entries()) {
    const x = cx(n.x) - 14,
      y = cy(n.z) - 12
    c.fillStyle = n.kind === 'barrier' ? '#a93c16' : '#15445a'
    c.strokeStyle = paper
    c.lineWidth = 2
    c.fillRect(x - 13, y - 12, 26, 24)
    c.strokeRect(x - 13, y - 12, 26, 24)
    c.fillStyle = paper
    c.fillText(String(i + 1), x, y + 6)
  }
  c.restore()
}

export function bindSketch(canvas, getState, onStroke, maxPoints) {
  const page = editors.get(canvas)
  if (!page) return
  let pointer, raw
  function tap(e) {
    const r = canvas.getBoundingClientRect()
    const scale = Math.min(r.width / 640, r.height / 732)
    const x = (e.clientX - r.left - r.width / 2) / scale + 300
    const z = (e.clientY - r.top - r.height / 2) / scale + 310
    if (Math.min(x, z) < 0 || Math.max(x, z) > 600) return
    const f = page.frame
    return [f.left + x / f.scale, f.top + z / f.scale]
  }
  const redraw = () => page.paint(page.focus)
  function finish() {
    pointer = null
    raw = null
    page.draft = null
    redraw()
  }
  canvas.onpointerdown = (e) => {
    if (!page.drawing || pointer != null || e.button !== 0) return
    const p = tap(e)
    if (!p) return
    e.preventDefault()
    pointer = e.pointerId
    canvas.setPointerCapture(pointer)
    raw = [p]
    page.draft = { points: raw, role: page.role }
  }
  function extend(e) {
    if (pointer !== e.pointerId) return
    const p = tap(e)
    if (!p) return
    const [x, z] = raw.at(-1)
    if (Math.hypot(p[0] - x, p[1] - z) * page.frame.scale < 2) return
    raw.push(p)
    // Décimer plutôt que de tronquer l'arrivée d'un trait long.
    if (raw.length > 1024) raw = raw.filter((_, i) => !(i % 2))
    page.draft.points =
      raw.length <= maxPoints
        ? raw
        : Array.from(
            { length: maxPoints },
            (_, i) => raw[Math.round((i * (raw.length - 1)) / (maxPoints - 1))],
          )
    redraw()
  }
  canvas.onpointermove = extend
  canvas.onpointerup = (e) => {
    if (pointer !== e.pointerId) return
    extend(e)
    if (page.draft.points.length > 1) onStroke(page.draft.points)
    finish()
  }
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (pointer === e.pointerId) finish()
  }
  page.state = getState
  return {
    locate(point) {
      if (!page.draft && point) page.paint(point)
    },
    toggle(role) {
      page.role = role
      page.drawing = !!role
      canvas.dataset.drawing = String(page.drawing)
      if (!role) finish()
    },
    redraw,
  }
}
