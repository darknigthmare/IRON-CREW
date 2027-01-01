import { paint, rng } from './world-art.js'

// A tapered bough with drooping needle sprays and intermittent snow on top.
// It supplies both the near radial branches and their two distant cutouts.
export function bough() {
  const rand = rng(4844)
  return paint(256, 128, (c) => {
    c.lineCap = 'round'
    function line(x, y, u, v, size, color) {
      c.strokeStyle = color
      c.lineWidth = size
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(u, v)
      c.stroke()
    }
    const needles = ['#2d473c', '#4f6956', '#638573', '#3a5443']
    line(0, 63, 246, 64, 5, '#4e4932')
    for (let i = 0; i < 36; i++) {
      const x = i * 6.6
      const length = (1 - i / 43) * (0.6 + rand() * 0.45)
      for (const side of [-1, 1]) {
        const end = (29 + rand() * 36) * length
        const reach = (52 + rand() * 18) * length
        const loaded = rand() > 0.21
        const shade = needles[Math.floor(rand() * needles.length)]
        line(x, 64, x + reach, 64 + side * end, 3, shade)
        for (let j = 0; j < 20; j++) {
          const a = rand(),
            u = x + reach * a,
            y = 64 + side * end * a
          const snow = side < 0 && loaded && j > 7
          line(
            u,
            y,
            u + 7 + rand() * 14,
            y + side * (rand() - 0.21) * 9,
            snow ? 4.6 : 2.2,
            snow ? (j % 2 ? '#cfdee5' : '#b1c7d7') : shade,
          )
        }
      }
    }
  })
}

export function firCard(sprig, tall) {
  const rand = rng(tall ? 943 : 366)
  return paint(256, 512, (c) => {
    c.fillStyle = '#504638'
    c.fillRect(124, 48, 8, 464)
    for (let i = 0; i < 25; i++) {
      const y = 441 - i * 17
      const span = (23 + 98 * (1 - i / 24)) * (tall ? 0.84 : 1)
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          c.save()
          c.translate(128, y + rand() * 8)
          c.scale(side, 1)
          c.rotate(0.14 + rand() * 0.32 - (0.5 * i) / 24)
          const width = span * (1 - 0.18 * j)
          c.drawImage(sprig.image, 0, -width * 0.195, width, width * 0.38)
          c.restore()
        }
      }
    }
  })
}
