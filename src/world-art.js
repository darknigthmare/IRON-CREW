// Generated textures for the fictional training ground. All dimensions in pixels.
import * as THREE from 'three'

export function rng(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

export function paint(width, height, draw, repeat = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  draw(ctx, width, height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

// Four channels of periodic smooth value noise. Also used for ground detail.
export function noiseMap() {
  const rand = rng(5789)
  const size = 256
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < data.length; i++) data[i] = rand() * 256
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

export function foliage(kind) {
  const rand = rng(kind === 'oak' ? 42 : 239)
  return paint(512, 512, (c) => {
    const tall = kind === 'poplar'
    const clusters = []
    function branch(x, y, ang, len, w, n) {
      const x2 = x + Math.cos(ang) * len
      const y2 = y + Math.sin(ang) * len
      c.lineWidth = w
      c.strokeStyle = '#584e3f'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x2, y2)
      c.stroke()
      if (n > 0) {
        for (const dir of [-1, 1]) {
          const a = ang + dir * (0.25 + 0.6 * rand())
          branch(x2, y2, a, len * (0.55 + rand() * 0.28), w * 0.6, n - 1)
        }
      }
      if (n <= 1 && x2 > 42 && x2 < 470 && y2 > 50 && y2 < 340) clusters.push([x2, y2])
    }
    branch(256, 512, -Math.PI / 2, 135, 17, 5)
    for (let i = 0; i < 17; i++) {
      const y = 380 - i * 16
      const dir = i % 2 ? -1 : 1
      branch(256, y, -Math.PI / 2 + dir * (0.35 + rand() * 0.95), 82 - i * 1.9, 7, 4)
    }
    // Painted sprays of leaves: darker undersides, gold sunlit crowns.
    clusters.sort((a, b) => b[1] - a[1])
    const palette = ['#353e2b', '#50572c', '#6a7239', '#838a44', '#9a9c46', '#b0ad55', '#c1bc60']
    for (const [x, y] of clusters) {
      const shade = Math.floor(rand() * 3) + (y < 145 ? 1 : 0)
      for (let i = 0; i < 55; i++) {
        const a = rand() * Math.PI * 2
        const r = Math.pow(rand(), 0.7) * (tall ? 28 : 35)
        const dy = Math.sin(a) * r
        const px = x + Math.cos(a) * r
        const py = y + dy
        const s = 1.7 + rand() * 3
        c.fillStyle = palette[Math.max(0, Math.min(6, Math.floor(shade + rand() * 2 - dy * 0.064)))]
        c.beginPath()
        c.ellipse(px, py, s, s * 0.66, a, 0, Math.PI * 2)
        c.fill()
      }
    }
  })
}

export function grass() {
  const rand = rng(4872)
  return paint(256, 128, (c) => {
    for (let i = 0; i < 370; i++) {
      const x = rand() * 222 + 17
      const y = 86 + rand() * 57 - Math.sin((x / 256) * Math.PI) * 70
      const lean = 30 * rand() - 11
      c.fillStyle = ['#667136', '#a2a349', '#cbbe6d', '#f1cd7b', '#808849'][i % 5]
      c.beginPath()
      c.moveTo(x, 128)
      c.lineTo(x - 3, 128)
      c.quadraticCurveTo(x, y + 17, x + lean, y)
      c.fill()
      if (rand() < 0.13) c.fillRect(x + lean, y, 2, 7)
    }
    c.globalCompositeOperation = 'source-atop'
    const shade = c.createLinearGradient(0, 0, 0, 128)
    shade.addColorStop(0.45, '#2e2c1500')
    shade.addColorStop(1, '#2e2c1599')
    c.fillStyle = shade
    c.fillRect(0, 0, 256, 128)
  })
}

export function grain(c, w, h, amount, seed = 1981) {
  const rand = rng(seed)
  const d = c.getImageData(0, 0, w, h)
  for (let i = 0; i < d.data.length; i += 4) {
    const v = (rand() - 0.5) * amount
    d.data[i] += v
    d.data[i + 1] += v
    d.data[i + 2] += v
  }
  c.putImageData(d, 0, 0)
}

export function sign(title, { bg = '#333d36', fg = '#fff4d3', border = true, font = 74 } = {}) {
  return paint(512, 128, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = c.strokeStyle = fg
    if (border) {
      c.lineWidth = 5
      c.strokeRect(8, 8, 496, 112)
    }
    c.font = 'bold ' + font + 'px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(title, 256, 68, 470)
    grain(c, w, h, 34)
  })
}
