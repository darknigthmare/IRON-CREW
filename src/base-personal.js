import { group, paintSurface, colors } from './forge.js'

// Tirage instantané d'un paysage fictif de l'académie, peint au chargement.
function lake(c) {
  c.fillStyle = '#efe5ca'
  c.fillRect(0, 0, 256, 320)
  c.fillStyle = '#e49a60'
  c.fillRect(12, 12, 232, 240)
  c.fillStyle = '#f9de8e'
  c.beginPath()
  c.arc(143, 106, 38, 0, Math.PI * 2)
  c.fill()
  for (let i = 0; i < 232; i++) {
    const y = 114 + 27 * Math.sin(i / 41 - 1.6) + 16 * Math.cos(i / 25) + 6 * Math.sin(i / 4)
    c.fillStyle = '#7d625f'
    c.fillRect(12 + i, y, 1, 160 - y)
    c.fillStyle = '#53777b'
    c.fillRect(12 + i, 160, 1, 92)
    c.fillStyle = '#f9c881'
    if (i % 4 === 0) c.fillRect(129 + Math.sin(i) * 17, 160 + i * 0.38, 5 + i * 0.12, 1.5)
  }
  for (let i = 0; i < 8; i++) {
    const x = i < 4 ? 30 + i * 15 : 143 + i * 12
    const y = 50 + 35 * Math.cos(i * 1.9)
    c.fillStyle = '#232b2e'
    c.fillRect(x, y + 5, 4, 191 - y)
    for (let k = 0; k < 8; k++) {
      c.beginPath()
      c.moveTo(x + 2, y + k * 10)
      c.lineTo(x - 3 - k * 1.8, y + 22 + k * 11)
      c.lineTo(x + 7 + k * 1.8, y + 22 + k * 11)
      c.fill()
    }
  }
  c.fillStyle = '#3c352b'
  c.font = 'italic 25px serif'
  c.fillText('Au lac   /   04', 43, 294)
}
function journal(c, w, h) {
  c.fillStyle = '#5e3827'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#c19b61'
  c.lineWidth = 4
  c.setLineDash([6, 3])
  c.strokeRect(17, 12, 222, 295)
  c.fillStyle = '#f0daae'
  c.font = 'bold 34px monospace'
  c.fillText('CARNET', 57, 121)
  c.font = '22px monospace'
  c.fillText('DE ROUTE', 63, 151)
  c.fillRect(73, 177, 96, 3)
  c.fillStyle = '#251f19'
  c.fillRect(204, 0, 18, 320)
}

export function personalize(f, root) {
  const plates = root.children.filter((m) => m.name === 'Plaque de caisse')
  const texture = plates[0]?.material.map
  const canvas = texture?.image
  let previous = 4
  const items = {}
  // Clip sur le cadre latéral, hors de la surface tactile et des graduations.
  for (const [key, draw] of Object.entries({ photo: lake, journal })) {
    const mount = group(root, -0.533, 1.385, -2.938)
    mount.name = 'Effet personnel · ' + key
    mount.rotation.y = 0.36
    mount.rotation.z = key === 'journal' ? 0.04 : -0.08
    mount.visible = false
    items[key] = mount
    const notebook = key === 'journal'
    const d = notebook ? 0.023 : 0.003
    const w = notebook ? 0.109 : 0.101
    const h = w * 1.25
    f.bevel(mount, colors.cream, 0, 0, -d * 0.5, w, d === 0.003 ? h : h * 0.96, d)
    if (notebook) {
      for (const side of [-1, 1])
        f.bevel(mount, colors.hide, 0, 0, -d * 0.5 + side * d * 0.5, w + 0.004, h, 0.003)
      f.bevel(mount, colors.hide, -w * 0.49, 0, -d * 0.5, 0.007, h, d)
      f.box(mount, colors.red, 0.014, -h * 0.5, -0.009, 0.008, 0.031, 0.001)
    }
    f.sign(mount, paintSurface(256, 320, draw), 0, 0, 0.002, w, h)
    f.bevel(mount, colors.steel, 0, h * 0.5, 0.004, 0.034, 0.016, 0.009)
    f.round(mount, colors.rim, 0, h * 0.5, 0.01, 0.006, 0.003, 0.006, Math.PI * 0.5)
  }
  return (s, role) => {
    for (const key of ['photo', 'journal'])
      items[key].visible = (role === 'driver' || role === 'outside') && s.personal?.object === key
    const n = s.personal?.number
    const number = Number.isInteger(n) && n > 0 && n <= 99 ? n : 4
    if (!canvas || number === previous) return
    const c = canvas.getContext('2d')
    c.fillStyle = '#181a16'
    c.fillRect(99, 0, 413, 96)
    c.fillStyle = '#ecead5'
    c.font = 'bold 73px monospace'
    c.fillText('IC-' + String(number).padStart(3, '0') + '-BL', 107, 74)
    texture.needsUpdate = true
    previous = number
  }
}
