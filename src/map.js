import { height, buildings, garage, route, roadX, trainingGoal } from './terrain.js'

let relief
const cx = (x) => 255 + x * 0.49
const cy = (z) => 320 + z * 0.327

// Topographie au lavis sur papier. L'échelle longitudinale de la route
// est comprimée pour conserver la lisibilité des étapes.
function chart() {
  const page = document.createElement('canvas')
  page.width = 510
  page.height = 640
  const c = page.getContext('2d')
  const im = c.createImageData(510, 640)
  for (let j = 0; j < 640; j++) {
    for (let i = 0; i < 510; i++) {
      const x = (i - 255) / 0.49,
        z = (j - 320) / 0.327
      const h = height(x, z)
      const contour = (h + 250) % 5 < 0.33
      const shade = (height(x - 5, z - 5) - h) * 9 + Math.random() * 14 - (contour ? 23 : 0)
      const v = 202 + shade
      const p = 4 * (510 * j + i)
      im.data[p] = v - 32 * Math.max(0, Math.sin(z / 60) * Math.cos(x / 53))
      im.data[p + 1] = v - 6
      im.data[p + 2] = v - 36
      im.data[p + 3] = 255
    }
  }
  c.putImageData(im, 0, 0)
  c.fillStyle = '#5046339e'
  for (const b of buildings) c.fillRect(cx(b.x) - 4, cy(b.z) - 3, b.w * 0.48, b.d * 0.42)
  c.strokeStyle = '#493d3647'
  c.lineWidth = 1
  for (let i = 15; i < 640; i += 60) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i, 640)
    c.moveTo(0, i)
    c.lineTo(510, i)
    c.stroke()
  }
  c.strokeStyle = '#3c4338'
  c.lineWidth = 2
  c.strokeRect(12, 12, 486, 616)
  c.fillStyle = c.strokeStyle
  c.font = 'bold 17px monospace'
  c.fillText('N', 48, 47)
  c.fillText('VAL D’ORNE   /   04', 30, 610)
  c.beginPath()
  c.moveTo(53, 53)
  c.lineTo(45, 85)
  c.lineTo(53, 77)
  c.lineTo(61, 85)
  c.fill()
  c.beginPath()
  for (let z = 820; z >= -820; z -= 2) c.lineTo(cx(roadX(z)), cy(z))
  c.lineWidth = 8
  c.stroke()
  c.lineWidth = 4
  c.strokeStyle = '#f9edc9'
  c.stroke()
  return page
}

export function drawMap(canvas, mode, s, path = s?.route || route) {
  const c = canvas.getContext('2d')
  relief ??= chart()
  c.drawImage(relief, 0, 0)
  const points = [{ ...garage, label: 'Garage' }, ...(mode === 'training' ? [trainingGoal] : path)]
  for (const [i, p] of points.entries()) {
    const x = cx(p.x),
      y = cy(p.z)
    const visits = points.flatMap((point, n) => (point.x === p.x && point.z === p.z ? [n] : []))
    if (i !== visits[0]) continue
    const active = visits.includes((s?.stage ?? 0) + 1)
    c.fillStyle = active ? '#a13220' : '#30392c'
    c.beginPath()
    c.arc(x, y, 8, 0, Math.PI * 2)
    c.fill()
    c.font = 'bold 18px monospace'
    const label = (i ? visits.map((n) => '0' + n).join('/') + ' ' : '') + p.label.toUpperCase()
    const width = c.measureText(label).width + 18
    const l = Math.min(495 - width, Math.max(14, x < 280 && i > 0 ? x + 18 : x - 18 - width))
    c.fillRect(l, y - 15, width, 30)
    c.fillStyle = '#fff5d5'
    c.fillText(label, l + 9, y + 6)
  }
  if (s) {
    const x = cx(s.x),
      y = cy(s.z)
    c.save()
    c.translate(Math.max(20, Math.min(x, 490)), Math.max(20, Math.min(620, y)))
    c.rotate(s.yaw)
    c.lineWidth = 3
    c.strokeStyle = '#f5ecd4'
    c.fillStyle = '#124774'
    c.beginPath()
    c.moveTo(0, -17)
    c.lineTo(12, 12)
    c.lineTo(0, 6)
    c.lineTo(-12, 12)
    c.closePath()
    c.stroke()
    c.fill()
    c.restore()
  }
}
