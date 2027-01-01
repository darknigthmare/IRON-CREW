import { powertrain } from './mobility.js'
import { warningPulse } from './base-warning.js'
// Instruments embarqués, texturés sur des pupitres 3D. Aucune superposition écran.
import { remainingMetres } from './missions.js'
import { terrainFor } from './terrain.js'
import { routeX } from './crew-ai.js'
import { colors, group, paintSurface, quarter } from './armor.js'
const { dark, panel, rubber, steel, steelLight, paint, black, yellow, red } = colors
const PI = Math.PI
const amber = '#ffd083'
const ink = '#dad9ca'
const mint = '#96ebbf'
const orange = '#fa8653'

function label(c, text, x, y, size, color = ink, align = 'center') {
  c.textAlign = align
  c.fillStyle = color
  c.font = 'bold ' + size + 'px monospace'
  c.fillText(text, x, y)
}

function rect(c, color, x, y, w, h) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

function dot(c, color, x, y, r) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, 2 * PI)
  c.fill()
}

function gauge(c, x, y, name, value, max, digits) {
  dot(c, '#181d1b', x, y + 6, 125)
  dot(c, '#626861', x, y, 122)
  dot(c, '#262c2a', x, y, 118)
  dot(c, '#a7aea6', x, y, 111)
  dot(c, '#151c1b', x, y, 108)
  c.save()
  c.translate(x, y)
  for (let i = 0; i <= 30; i++) {
    const a = (i * PI) / 20 - 0.75 * PI
    const major = i % 5 === 0
    const color = i >= 26 ? orange : ink
    c.save()
    c.rotate(a)
    rect(c, color, major ? -2.5 : -1, -101, major ? 5 : 2, major ? 14 : 8)
    c.restore()
    if (major)
      label(c, String(Math.round((max * i) / 30)), Math.sin(a) * 70, -Math.cos(a) * 70 + 7, 20, color)
  }
  label(c, name, 0, -26, 19)
  const reflection = c.createLinearGradient(-64, -94, 56, 94)
  reflection.addColorStop(0, '#b8d7e513')
  reflection.addColorStop(0.45, '#d1e9ff08')
  reflection.addColorStop(0.5, '#14180511')
  reflection.addColorStop(1, '#01020933')
  dot(c, reflection, 0, 0, 108)
  c.save()
  c.rotate((Math.min(value / max, 1) - 0.5) * 1.5 * PI)
  rect(c, '#fb7641', -3, -95, 6, 112)
  c.restore()
  dot(c, '#a9aaa2', 0, 0, 10)
  dot(c, '#313633', 0, 0, 7)
  rect(c, '#0b1310', -39, 38, 78, 40)
  label(c, digits, 0, 70, 32, amber)
  c.restore()
}

function monitor(c, x, y, w, h) {
  rect(c, '#797c6c', x - 9, y - 9, w + 18, h + 18)
  rect(c, '#111412', x - 8, y - 8, w + 16, h + 16)
  rect(c, '#495144', x - 3, y - 3, w + 6, h + 6)
  rect(c, '#0d2019', x, y, w, h)
  for (let i = 0; i < h; i += 4) rect(c, '#183026', x, y + i, w, 2)
}

// Fenêtres de totalisateurs et niveau mécanique. Seules les mesures du
// châssis arrivent au tableau de bord en simulation, jamais le but du trajet.
function drum(c, x, y, value, size = 34) {
  const count = value.length
  const w = size * 0.79
  const left = x - (w * count) / 2
  rect(c, '#7a7b70', left - 4, y - size * 0.68, count * w + 8, size * 1.36)
  rect(c, '#101312', left - 2, y - size * 0.66, count * w + 4, size * 1.27)
  for (let i = 0; i < count; i++) {
    const gloss = c.createLinearGradient(0, y - size * 0.6, 0, y + size * 0.6)
    gloss.addColorStop(0, '#151719')
    gloss.addColorStop(0.35, '#373c3b')
    gloss.addColorStop(1, '#161918')
    rect(c, gloss, left + i * w, y - size * 0.57, w - 2, size * 1.14)
    label(c, value[i], left + (i + 0.5) * w, y + size * 0.36, size)
  }
}

function counter(c, s, x, driver) {
  rect(c, '#1b1f1e', x, 47, 300, 203)
  label(c, driver ? 'TOTAL   •   m' : 'TEMPS DE MARCHE', x + 150, 79, 24)
  const time = Math.floor(s.time)
  const digits = (n) => String(n % 60).padStart(2, '0')
  drum(
    c,
    x + 150,
    120,
    driver
      ? String(Math.floor(s.distance % 1e6)).padStart(6, '0')
      : digits(Math.floor(time / 3600)) + ':' + digits(Math.floor(time / 60)) + ':' + digits(time),
    39,
  )
  if (driver) {
    label(c, 'RAPPORT', x + 90, 211, 27)
    drum(c, x + 222, 201, String(powertrain(s).gear).padStart(2), 42)
  } else {
    label(c, 'ROULIS', x + 150, 186, 20)
    rect(c, '#888e7b', x + 22, 202, 256, 21)
    for (let i = -4; i <= 4; i++) rect(c, '#212321', x + 149 + i * 30, 200, 3, 25)
    dot(c, '#ede4ac', x + 150 + Math.max(-118, Math.min(118, s.roll * 340)), 212, 9)
  }
}

function mechanical(c, s, role) {
  rect(c, '#1a1e1b', 21, 33, 432, 234)
  label(c, s.vehicle === 'belierA' ? 'CONVOYEUR' : 'CULASSE', 237, 82, 32)
  drum(c, 237, 137, s.round || s.carried || '—', 51)
  for (const [i, name] of ['VIDE', 'CYCLE', 'PRÊT'].entries()) {
    const lit = i === (s.loading ? 1 : s.round ? 2 : 0)
    dot(c, lit ? (i === 2 ? mint : amber) : '#4d514b', 88 + i * 146, 200, 12)
    label(c, name, 88 + i * 146, 242, 22)
  }
  lights(c, 498, [
    ['RÉSERVE', s.ammo > 0 && mint],
    s.vehicle === 'belierA' ? ['SUIVANT ' + s.nextRound, amber] : ['RECUL', s.recoil > 0.1 && orange],
    diagnostic(s),
  ])
  if (role === 'gunner') {
    rect(c, '#202421', 752, 33, 295, 234)
    label(c, 'HAUSSE   •   °', 899, 83, 25)
    drum(c, 899, 142, ((s.elevation * 180) / PI).toFixed(1), 44)
    label(c, 'POINTAGE', 899, 233, 26)
  }
}

function navigation(c, s, x) {
  monitor(c, x, 47, 300, 203)
  const { goal } = s
  const heading = Math.round((s.yaw * 180) / PI + 3600) % 360
  const via = goal && (s.mode === 'mission' || s.visit)
  const d = goal && Math.round(via ? remainingMetres(s) : Math.hypot(s.x - goal.x, s.z - goal.z))
  const z = via ? s.z + Math.max(-35, Math.min(35, goal.z - s.z)) : goal?.z
  const guideX = via && z !== goal.z ? routeX(s, terrainFor(s.mapId), z) : goal?.x
  const bearing = goal ? Math.atan2(guideX - s.x, s.z - z) - s.yaw : 0
  label(c, 'CAP ' + String(heading).padStart(3, '0') + '°', x + 150, 85, 32, mint)
  rect(c, '#719a82', x + 18, 97, 264, 1)
  if (goal) {
    c.save()
    c.translate(x + 70, 170)
    c.rotate(bearing)
    c.beginPath()
    c.moveTo(0, -54)
    c.lineTo(32, 38)
    c.lineTo(0, 16)
    c.lineTo(-32, 38)
    c.fillStyle = amber
    c.fill()
    c.restore()
    const value = d < 1000 ? d + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'
    label(c, value, x + 192, 177, value.length > 6 ? 33 : 39, ink)
    const link = s.dispatched ? 'AUR ' + Math.round(s.truckGap) + ' m' : via ? 'PISTE' : 'DIRECT'
    label(c, link, x + 192, 217, 21, s.separated ? orange : mint)
  } else label(c, 'LIBRE', x + 150, 190, 41, ink)
}

function lights(c, x, rows) {
  rows.forEach(([msg, color], i) => {
    const y = 81 + i * 70
    if (color) {
      const aura = c.createRadialGradient(x + 14, y, 4, x + 14, y, 37)
      aura.addColorStop(0, color + '64')
      aura.addColorStop(1, color + '00')
      dot(c, aura, x + 14, y, 37)
    }
    dot(c, '#0c1110', x + 14, y, 18)
    dot(c, color || '#3f4b47', x + 14, y, 13)
    if (color) dot(c, '#ffffff70', x + 10, y - 5, 6)
    label(c, msg, x + 51, y + 10, 26, ink, 'left')
  })
}

function diagnostic(s) {
  if (s.incident && s.repair) return ['RÉP. ' + Math.round(100 * s.repair) + '%', amber]
  if (s.incident)
    return [
      { engine: 'MOTEUR', tracks: 'CHENILLE', radio: 'RADIO' }[s.fault] || 'DÉFAUT',
      warningPulse(s) >= 0 ? orange : '#7d3424',
    ]
  const systems = s.systems || {}
  for (const [k, name] of [
    ['engine', 'MOTEUR'],
    ['tracks', 'CHENILLE'],
    ['radio', 'RADIO'],
  ]) {
    if (systems[k] < 0.6) return [name, amber]
  }
  return ['DÉFAUT', false]
}

function status(c, s) {
  const { carried, round, loading } = s
  const msg = loading ? 'CYCLE' : round ? 'PRÊT' : carried ? 'EN MAIN' : 'VIDE'
  const color = loading || !round ? amber : mint
  monitor(c, 21, 33, 432, 234)
  label(c, s.vehicle === 'belierA' ? 'AUTO · 04 A' : 'CULASSE', 238, 83, 29, mint)
  label(c, msg + (round || carried ? ' · ' + (round || carried) : ''), 238, 162, 51, color)
  rect(c, '#2f473c', 46, 202, 380, 19)
  rect(c, color, 46, 202, 380 * (loading || (round ? 1 : 0)), 19)
  lights(c, 498, [
    ['RÉSERVE ' + (s.mode === 'training' ? '∞' : s.ammo), s.ammo > 0 && mint],
    s.vehicle === 'belierA'
      ? ['SUIVANT ' + (s.nextRound || 'AP'), amber]
      : [
          carried && round ? 'EN MAIN ' + carried : 'RECUL',
          carried && round ? amber : s.recoil > 0.1 && orange,
        ],
    diagnostic(s),
  ])
}

function drawPanel(s, role, { ctx: c, w, h }, compact, beginner) {
  const steel = c.createLinearGradient(0, 0, 0, h)
  steel.addColorStop(0, '#232825')
  steel.addColorStop(0.24, '#4b5048')
  steel.addColorStop(0.87, '#343937')
  steel.addColorStop(1, '#282b27')
  rect(c, steel, 0, 0, w, h)
  // Satinage du métal et traces d'usure sous les instruments.
  for (let i = 0; i < 128; i++) {
    rect(c, i % 2 ? '#f5ebc40d' : '#0b0c0b21', (i * 977) % w, (i * 31) % h, 2 + ((i * 137) % 57), 1)
  }
  for (const x of [10, w - 10]) {
    for (const y of [10, h - 10]) {
      dot(c, '#171715', x, y, 9)
      dot(c, '#929484', x, y, 6)
      rect(c, '#262726', x - 6, y - 2, 12, 4)
    }
  }
  if (role === 'driver') {
    const kmh = Math.abs(s.speed) * 3.6
    gauge(c, compact ? 337 : 145, 150, 'km/h', kmh, 90, Math.round(kmh))
    const rpm = powertrain(s).rpm / 100
    if (!compact) gauge(c, 420, 150, '×100', rpm, 30, Math.round(rpm))
    if (beginner) navigation(c, s, compact ? 503 : 597)
    else counter(c, s, compact ? 503 : 597, true)
    lights(c, compact ? 845 : 957, [
      [s.engine ? 'CONTACT' : 'ARRÊT', s.engine ? mint : amber],
      [s.speed < -0.1 ? 'RECUL' : 'MARCHE', Math.abs(s.speed) > 0.1 && amber],
      diagnostic(s),
    ])
  } else if (role === 'commander') {
    if (beginner) navigation(c, s, 49)
    else counter(c, s, 49, false)
    lights(c, 414, [
      [s.hold ? 'HALTE' : s.slow ? 'RALENTI' : 'EN ROUTE', s.hold || s.slow ? amber : mint],
      ['TRAPPE', s.hatch > 0.1 && amber],
      diagnostic(s)[1] ? diagnostic(s) : s.holdFire ? ['TIR BLOQUÉ', amber] : ['PRÊT', s.round && mint],
    ])
  } else if (!beginner) mechanical(c, s, role)
  else {
    status(c, s)
    if (role === 'gunner') {
      monitor(c, 752, 33, 295, 234)
      label(c, 'TOURELLE', 898, 85, 30, mint)
      label(c, (Math.round((s.turret * 180) / PI + 3600) % 360) + '°', 898, 155, 54, ink)
      label(c, 'ÉL. ' + ((s.elevation * 180) / PI).toFixed(1) + '°', 898, 225, 33, amber)
    }
  }
  const falloff = c.createLinearGradient(0, 0, w, 0)
  falloff.addColorStop(0, '#15151160')
  falloff.addColorStop(0.27, '#13181200')
  falloff.addColorStop(0.72, '#11181300')
  falloff.addColorStop(1, '#0f100f5f')
  rect(c, falloff, 0, 0, w, h)
}

// Couronnes et cadres à la même échelle que les glyphes du pupitre. Leur
// parent suit l'inclinaison de la face avant, même après redimensionnement.
function hardware(f, face, role, pixels, width, compact = false) {
  const scale = width / pixels
  const dx = (pixel) => (pixel - pixels * 0.5) * scale
  const dy = (pixel) => (150 - pixel) * scale
  const { bevel, rim } = f
  function screen(x, y, w, h) {
    for (const k of [-1, 1]) {
      bevel(
        face,
        black,
        dx(x + w * 0.5),
        dy(y + h * 0.5) + k * (h / 2 + 6) * scale,
        0.003,
        (w + 18) * scale,
        0.009,
        0.014,
      )
      bevel(
        face,
        panel,
        dx(x + w * 0.5),
        dy(y + h * 0.5) + k * (h / 2 + 7) * scale,
        0.01,
        (w + 15) * scale,
        0.004,
        0.004,
      )
      bevel(
        face,
        black,
        dx(x + w * 0.5) + k * (w / 2 + 6) * scale,
        dy(y + h * 0.5),
        0.003,
        0.009,
        h * scale,
        0.014,
      )
      bevel(
        face,
        panel,
        dx(x + w * 0.5) + k * (w / 2 + 7) * scale,
        dy(y + h * 0.5),
        0.01,
        0.004,
        h * scale,
        0.004,
      )
    }
  }
  if (role === 'driver') {
    for (const cx of compact ? [337] : [145, 420]) {
      const r = scale * 117
      rim(face, rubber, dx(cx), 0, 0.003, r, r, 0.117)
      rim(face, steel, dx(cx), 0, 0.01, r * 0.967, r * 0.967, 0.044)
      rim(face, panel, dx(cx), 0, 0.012, r * 0.993, r * 0.993, 0.038)
    }
    screen(compact ? 503 : 597, 47, 300, 203)
  } else if (role === 'commander') {
    screen(49, 47, 300, 203)
  } else {
    screen(21, 33, 432, 234)
    if (role === 'gunner') screen(752, 33, 295, 234)
  }
  const lamp = { driver: compact ? 845 : 957, commander: 414, loader: 498, gunner: 498 }[role]
  for (let i = 0; i < 3; i++) {
    rim(face, steel, dx(lamp + 14), dy(81 + i * 70), 0.002, 0.012, 0.012, 0.028)
  }
}

// Ce poussoir est solidaire de la face avant. Sa course et sa lampe sont
// répliquées depuis l'état du poste, indépendamment des aides d'interface.
function callSwitch(f, parent, role, width, height) {
  const mount = group(parent, width * (role === 'driver' ? -0.433 : -0.413), height * 0.406, 0.018)
  mount.name = 'Appel · ' + role
  const size = Math.min(0.038, height * 0.176)
  const w = Math.min(width * 0.162, size * 2.7)
  const offset = w * 0.24
  f.bevel(mount, rubber, 0, 0, -0.008, w + 0.004, size + 0.004, 0.019)
  f.bevel(mount, panel, 0, 0, 0.002, w, size, 0.006)
  f.round(mount, steel, -offset, 0, 0.007, size * 0.47, 0.009, size * 0.47, quarter)
  f.round(mount, black, -offset, 0, 0.012, size * 0.395, 0.008, size * 0.395, quarter)
  const button = group(mount, -offset, 0, 0.014)
  button.name = 'Poussoir Y'
  f.round(button, yellow, 0, 0, 0, size * 0.35, 0.011, size * 0.35, quarter)
  const glyph = paintSurface(64, 64, (c) => {
    rect(c, '#f3bf52', 0, 0, 64, 64)
    label(c, 'Y', 32, 55, 64, '#201e15')
  })
  f.sign(button, glyph, 0, 0, 0.0056, size * 0.46, size * 0.46)
  const lamp = paintSurface(96, 96, () => {})
  f.round(mount, black, offset, 0, 0.008, size * 0.408, 0.006, size * 0.408, quarter)
  f.sign(mount, lamp, offset, 0, 0.0112, size * 0.68, size * 0.68, 0, 0, true)
  let previous
  return (s) => {
    const call = s.cabinCall?.seats[role]
    const age = s.time - (call?.pressed ?? -2)
    button.position.z = 0.016 - 0.0045 * Math.max(0, 1 - Math.abs(age - 0.11) / 0.11)
    const lit = !!call?.lit
    if (lit === previous) return
    previous = lit
    const c = lamp.ctx
    c.clearRect(0, 0, 96, 96)
    dot(c, lit ? '#338c5b' : '#1a251e', 48, 48, 48)
    dot(c, lit ? '#84fbb0' : '#303e34', 48, 48, 40)
    dot(c, lit ? '#d7ffe0' : '#66716b', 36, 32, 12)
    lamp.map.needsUpdate = true
  }
}

function callStrip(f, parent, role, width, height) {
  // L'afficheur du relais a sa propre horloge. Un changement de voyant ne
  // dépend ni du taux de rafraîchissement des cadrans ni du débit du GPU.
  // Le bord inférieur du pupitre du chef tombe sous le champ de vision.
  const chief = role === 'commander'
  const plate = group(parent, chief ? width * 0.065 : 0, height * (chief ? 0.413 : -0.486), 0.022)
  const w = Math.min(width * (chief ? 0.676 : 0.82), 0.425)
  const h = w / 11.9
  f.bevel(plate, black, 0, 0, -0.006, w + 0.011, h + 0.01, 0.011)
  const screen = paintSurface(600, 50, () => {})
  const c = screen.ctx
  f.sign(plate, screen, 0, 0, 0, w, h)
  let previous
  return (s, beginner) => {
    const d = s.silentDrill
    const call = s.cabinCall?.seats
    const phase = s.wheel?.phase
    let text = '',
      tint = amber,
      hand = false
    const chief = role === 'commander' || !s.commanderPresent
    if (d?.active) {
      if (d.stage === 'running') text = chief ? 'INTERPHONE HS · G / HALTE' : 'INTERPHONE HS'
      if (d.stage === 'braking' || d.stage === 'stopped') {
        hand = true
        text = d.stage === 'stopped' && chief ? 'ARRÊT · G / REPRISE' : 'HALTE'
        tint = orange
      }
      if (d.stage === 'green') {
        text = 'VOIE LIBRE · REPRISE'
        tint = mint
      }
    } else if (d?.stage === 'complete' && s.time - d.end < 3) {
      text = 'REPRISE · INTERPHONE OK'
      tint = mint
    } else if (call?.[role]?.confirmed === false) {
      text = call[role].recalled ? 'RAPPEL · Y / CONFIRMER' : 'APPEL · Y / CONFIRMER'
    } else if (phase === 'offered') {
      text = role === 'driver' ? 'Y / ACCORD   M / REFUS' : 'RELÈVE PROPOSÉE'
    } else if (phase === 'accepted') {
      text = role === 'driver' ? 'Y / PRENDRE LES LEVIERS' : 'ACCORD · PILOTE IA'
    } else if (call) {
      const seats = Object.values(call)
      text =
        s.cabinCall.requireOrder && seats.every((p) => p.lit)
          ? chief
            ? 'O / CONFIRMER LE DÉPART'
            : 'ATTENTE DU CHEF'
          : 'APPEL · ' + seats.filter((p) => p.lit).length + ' / ' + seats.length
      tint = call[role]?.lit ? mint : amber
    } else if (phase === 'ai') {
      text = s.wheel.reason === 'declined' ? 'RELÈVE REFUSÉE · IA' : 'PILOTE IA'
    } else if (phase === 'manual' && s.time - s.wheel.at < 4) {
      text = 'LEVIERS EN MAIN'
      tint = mint
    }
    if (!beginner) {
      // Les signaux de panne et les appels restent des voyants de bord.
      text = d?.active
        ? d.stage === 'green'
          ? 'REPRISE'
          : hand
            ? 'HALTE'
            : 'INTERPHONE'
        : call?.[role]?.confirmed === false
          ? 'APPEL'
          : phase === 'offered'
            ? 'RELÈVE'
            : ''
    }
    if (s.micFault?.signal) {
      text = 'RELAIS · MICRO'
      tint = orange
      hand = true
    }
    plate.visible = !!text
    if (!text || previous === text + tint) return
    previous = text + tint
    rect(c, '#0e1513', 0, 0, 600, 50)
    rect(c, tint, 0, 0, 6, 50)
    label(c, text, 324, 37, 35, tint)
    if (hand) {
      rect(c, tint, 20, 20, 24, 18)
      for (let i = 0; i < 4; i++) rect(c, tint, 20 + i * 6, 7 + Math.abs(i - 1) * 3, 5, 16)
      rect(c, tint, 15, 23, 6, 9)
    } else dot(c, tint, 30, 25, 11)
    screen.map.needsUpdate = true
  }
}

export function dashboard(f, parent, role, x, y, z, width) {
  const { bevel: box, round, nut, sign } = f
  const pixels = { driver: 1200, gunner: 1080, loader: 760, commander: 690 }[role]
  const height = (width * 300) / pixels
  const surface = paintSurface(pixels, 300, () => {})
  const tilt = -0.19
  box(parent, rubber, x, y, z, width + 0.044, height + 0.051, 0.098, tilt)
  box(parent, dark, x, y, z + 0.032, width + 0.024, height + 0.025, 0.074, tilt)
  const display = sign(parent, surface, x, y + 0.014, z + 0.069, width, height, tilt)
  display.userData.console = role
  const front = group(parent, x, y + 0.014, z + 0.069)
  front.rotation.x = tilt
  hardware(f, front, role, pixels, width)
  const portrait = role === 'driver' && group(parent, x, y + 0.014, z + 0.069)
  if (portrait) {
    portrait.rotation.x = tilt
    hardware(f, portrait, role, pixels, width, true)
    portrait.visible = false
  }
  for (const side of [-1, 1]) {
    const bx = x + side * (width * 0.5 + 0.012)
    for (const k of [-1, 1]) {
      nut(
        parent,
        steelLight,
        bx,
        y + k * height * 0.48 + 0.013,
        z + 0.073 - k * height * 0.09,
        0.01,
        0.012,
        0.01,
        quarter + tilt,
      )
    }
    const cx = x + side * (width * 0.5 + 0.121)
    if (role !== 'driver') continue
    box(parent, panel, cx, y - 0.005, z, 0.168, 0.254, 0.119, tilt)
    for (let i = 0; i < 3; i++) {
      const cy = y + 0.077 - 0.068 * i
      round(parent, black, cx - 0.034, cy, z + 0.07 + i * 0.013, 0.023, 0.034, 0.023, quarter + tilt)
      round(
        parent,
        i === 0 ? red : steel,
        cx - 0.034,
        cy,
        z + 0.09 + i * 0.013,
        0.015,
        0.034,
        0.015,
        quarter + tilt,
      )
      box(parent, paint, cx + 0.034, cy, z + 0.07 + i * 0.012, 0.045, 0.023, 0.01, tilt)
      const shield = i === 0 ? red : panel
      for (const side of [-1, 1]) {
        box(parent, shield, cx - 0.034 + side * 0.029, cy, z + 0.081 + i * 0.013, 0.006, 0.056, 0.054, tilt)
      }
      f.rim(parent, steel, cx - 0.034, cy, z + 0.09 + i * 0.013, 0.02, 0.02, 0.034, tilt)
      for (let line = 0; line < 2; line++)
        f.box(
          parent,
          black,
          cx + 0.031,
          cy + 0.005 - 0.008 * line,
          z + 0.077 + i * 0.012,
          0.025 + i * 0.004,
          0.002,
          0.001,
          tilt,
        )
    }
    box(parent, yellow, cx, y - 0.111, z + 0.092, 0.127, 0.011, 0.009)
  }
  const control = group(parent, x, y + 0.014, z + 0.069)
  control.rotation.x = tilt
  const push = callSwitch(f, control, role, width, height)
  const message = callStrip(f, control, role, width, height)
  let elapsed = 1
  let mode
  return (s, dt, visible, compact, beginner = false) => {
    if (mode !== beginner) {
      mode = beginner
      elapsed = 1
      display.userData.navigation = beginner ? 'gps' : 'mechanical'
    }
    push(s)
    message(s, beginner)
    if (portrait && portrait.visible !== !!compact) {
      portrait.visible = !!compact
      front.visible = !compact
      elapsed = 1
    }
    elapsed += dt
    if (visible && elapsed > 1 / 12) {
      drawPanel(s, role, surface, compact, beginner)
      surface.map.needsUpdate = true
      elapsed = 0
    }
  }
}
