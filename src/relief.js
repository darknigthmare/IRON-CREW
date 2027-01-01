import { terrainFor } from './terrain.js'
import { trolleyHint } from './trolley.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// Les piquets, l'inspection à pied et la manœuvre emploient les mêmes
// coordonnées terrain. Le repère latéral est celui de chaque voie.
export function bridgeSite(terrain, alternate = false) {
  const b = terrain.branches[0],
    z = (b.start + b.end) / 2
  const at = alternate ? terrain.alternateX : terrain.roadX
  return { x: at(z), z, yaw: Math.atan2(at(z - 1) - at(z + 1), 2) }
}

export function verge(terrain, alternate, direction, along, side) {
  const site = bridgeSite(terrain, alternate)
  const at = alternate ? terrain.alternateX : terrain.roadX
  const z = site.z + direction * along * Math.cos(site.yaw)
  const yaw = Math.atan2(at(z - 1) - at(z + 1), 2)
  return {
    x: at(z) + side * direction * Math.cos(yaw),
    z: z + side * direction * Math.sin(yaw),
    yaw,
    direction,
  }
}

export function vergePair(terrain, alternate, direction) {
  const mud = verge(terrain, alternate, direction, 32, 9)
  for (const along of [32, 36, 27, 24]) {
    const firm = verge(terrain, alternate, direction, along, -9)
    if (!terrain.blocked(firm.x, firm.z, 4) && !terrain.blocked(mud.x, mud.z, 0.39))
      return { mud, firm, key: (alternate ? 'bis' : 'main') + direction }
  }
}

const lanes = new WeakMap()
function grounds(terrain) {
  if (!lanes.has(terrain))
    lanes.set(
      terrain,
      [false, true].flatMap((a) => [-1, 1].map((d) => vergePair(terrain, a, d))).filter(Boolean),
    )
  return lanes.get(terrain)
}
const coordinates = (p) => Math.round(p.x) + ' / ' + Math.round(p.z) + ' m'

// L'état réseau vient exclusivement de la position validée par le serveur.
// Les deux extrémités d'une même voie peuvent être reconnues séparément.
export function surveyGround(s, walker, role) {
  if (!s.platoon || s.phase !== 'playing' || walker !== s.walkers?.[role] || s.access?.crossings?.[role])
    return false
  const pair = grounds(terrainFor(s.mapId)).find(({ mud }) => distance(mud, walker) <= 2.6)
  if (!pair) return false
  const last = s.groundReports?.[pair.key]
  const rain = s.weather === 'rain' && s.time - (s.rainAt ?? 0) >= 30
  if (!last || last.rain !== rain) {
    const t = terrainFor(s.mapId)
    const lane = pair.key.startsWith('bis')
    let firm = pair.firm
    if (rain) {
      // S'éloigner du point bas par pas de quatre mètres en préservant
      // le dégagement réel de la caisse sur la nouvelle aire.
      for (const along of [44, 48, 52, 56]) {
        const p = verge(t, lane, firm.direction, along, -9)
        if (!t.blocked(p.x, p.z, 4) && distance(p, firm) > 6) {
          firm = p
          break
        }
      }
    }
    s.groundReports ??= {}
    s.groundReports[pair.key] = {
      ...pair,
      firm,
      team: s.platoon.team,
      role,
      time: s.time,
      rain,
      grip: rain ? 0.62 : 0.91,
    }
  }
  return true
}

export function exchangeSurvey(a, b, say) {
  for (const s of [a, b]) {
    const other = s === a ? b : a
    for (const key in s.groundReports) {
      if (other.groundReports?.[key]?.time >= s.groundReports[key].time) continue
      const record = s.groundReports[key]
      other.groundReports ??= {}
      other.groundReports[key] = record
      for (const vehicle of [s, other]) {
        const wait = vehicle.bridgeWait
        if (
          wait &&
          wait.direction === record.firm.direction &&
          !!vehicle.branchActive === key.startsWith('bis')
        )
          vehicle.bridgeWait = { ...record.firm, checked: true, parked: false }
      }
      const text =
        'Guide ' +
        record.team +
        (record.rain
          ? ' · sol détrempé. Repli déplacé au fanion vert, '
          : ' · sol meuble au piquet jaune. Repli au fanion vert, ') +
        coordinates(record.firm) +
        '.'
      say(s, record.role, text)
      say(other, 'radio', text)
    }
  }
}

export function surveyedTurnout(s, direction) {
  const report = s.groundReports?.[(s.branchActive ? 'bis' : 'main') + direction]
  return report && { ...report.firm, checked: true }
}

// La crue coupe la Digue est. La mesure de niveau démarre au point
// d'arrêt du convoi à l'Écluse, avant la fourche.
export function floodState() {
  return { flood: true, duty: null, water: 0, sampled: false, stakes: 0, transportReady: false }
}
export function lockSite() {
  const { x, z } = terrainFor('delta').route[0]
  return {
    mud: { x: x + 8.5, z: z - 7 },
    marks: [
      { x: x - 7.5, z: z - 7 },
      { x: x - 7.5, z: z + 6 },
    ],
    cargo: { x: x + 7, z: z + 6 },
  }
}
export const floodDepth = (s) => Math.max(0, Math.min(1, s.water / 24))
export function floodBlocked(s, x, z, radius) {
  if (!s.flood) return false
  if (radius < 1) {
    const porter = beaconPorter(s)
    if (porter && distance({ x, z }, porter) < 0.32 + radius) return true
  }
  if (floodDepth(s) < 0.35) return false
  const t = terrainFor('delta')
  const b = bridgeSite(t, true)
  return Math.abs(z - b.z) <= 29 + radius && Math.abs(x - t.alternateX(z)) <= 10 + radius
}
export function floodOrder(s) {
  if (!s.duty) return 'M · répartir balisage et transport entre le Bélier et Aurore'
  if (s.goal.task !== 'crossing') return
  if (!s.sampled) return 'E · sonder le sol au piquet jaune, à droite du fanion'
  if (!s.transportReady) return 'R · déposer le coffre du relais sur le socle bleu'
  if (s.stakes < 2)
    return s.duty === 'beacons'
      ? 'R · baliser les deux socles blancs à gauche du fanion · ' + s.stakes + '/2'
      : 'Aurore pose les feux de balisage · ' + s.stakes + '/2'
  if (!s.crossing) return 'M à bord pour confirmer le bac'
}
export function floodPoint(s) {
  if (!s.flood || s.goal.task !== 'crossing' || !s.arrived || !s.duty) return
  const site = lockSite()
  if (!s.sampled) return { ...site.mud, name: 'Sonder le sol · piquet jaune' }
  if (!s.transportReady) return { ...site.cargo, name: 'Déposer le relais · socle bleu' }
  if (s.duty === 'beacons' && s.stakes < 2)
    return { ...site.marks[s.stakes], name: 'Poser le feu ' + (s.stakes + 1) + ' · socle blanc' }
}
export function floodAction(s, w, act) {
  if (!s.flood || !w || !s.arrived || s.goal.task !== 'crossing') return
  const p = floodPoint(s)
  if (!p) return floodOrder(s)
  const d = distance(p, w)
  if (d > 1.75) return p.name + ' · ' + Math.ceil(d) + ' m'
  if (!act) return 'R · ' + p.name
  if (!s.sampled) {
    s.sampled = true
    s.sampleAt = s.time
    return 'Sol meuble. La digue est fermée. ' + floodOrder(s)
  }
  if (!s.transportReady) s.transportReady = true
  else s.stakes++
  return floodOrder(s)
}
export function floodTick(s, dt, say) {
  if (s.goal.task !== 'crossing' || (!s.arrived && !s.water)) return
  const before = s.water
  s.water = Math.min(24, before + dt)
  if (before < 8.4 && s.water >= 8.4)
    say(s, 'radio', 'Alerte de crue. Digue est submergée. Seule la liaison par bac reste ouverte.')
  if (s.duty === 'transport' && s.sampled && s.stakes < 2) {
    const elapsed = s.time - s.sampleAt
    if (elapsed >= placement[s.stakes]) {
      s.stakes++
      say(
        s,
        'radio',
        s.stakes === 1 ? 'Aurore. Premier feu en place.' : 'Balisage terminé. Les deux feux sont allumés.',
      )
    }
  }
}
export function validFlood(s) {
  if (s.flood === undefined) return true
  return (
    s.flood === true &&
    [null, 'beacons', 'transport'].includes(s.duty) &&
    (!s.stage || !!s.duty) &&
    Number.isFinite(s.water) &&
    s.water >= 0 &&
    s.water <= 24 &&
    Number.isInteger(s.stakes) &&
    s.stakes >= 0 &&
    s.stakes <= 2 &&
    typeof s.transportReady === 'boolean' &&
    typeof s.sampled === 'boolean' &&
    (!s.sampled || (Number.isFinite(s.sampleAt) && s.sampleAt <= s.time && s.sampleAt >= 0)) &&
    (!s.stakes || s.sampled) &&
    (!s.crossing || (s.crossing === 'bac' && s.stakes === 2 && s.transportReady)) &&
    (s.stage <= 1 || s.crossing === 'bac')
  )
}

export function reliefPanel(s, walker, beginner = true) {
  if (s.workshop && s.trolley)
    return '<h3>Freins et chargement de la desserte</h3><p>' + trolleyHint(s) + '</p>'
  if (s.platoon) {
    const spots = grounds(terrainFor(s.mapId))
    if (!spots.length) return ''
    const nearest = spots.reduce((a, b) => (distance(a.mud, s) < distance(b.mud, s) ? a : b))
    const reports = Object.values(s.groundReports ?? {})
    return (
      '<h3>Reconnaissance du pont</h3><p>À pied, R près du piquet jaune sur l’accotement droit, 32 m avant le centre du pont.' +
      (beginner ? ' Piquet le plus proche à ' + Math.ceil(distance(nearest.mud, s)) + ' m.' : '') +
      ' Après 30 s de précipitations, sondez à nouveau le sol pour vérifier l’aire de repli.</p>' +
      reports
        .map(
          (r) =>
            '<p>Guide ' +
            (r.team === 'A' ? 'A' : 'B') +
            ' · ' +
            (r.key.startsWith('bis') ? 'voie bis' : 'voie principale') +
            (r.rain ? ' · terrain détrempé côté ' : ' · sol meuble côté ') +
            (r.firm.direction > 0 ? 'sud' : 'nord') +
            '. Repli vert à ' +
            coordinates(r.firm) +
            '.</p>',
        )
        .join('')
    )
  }
  if (s.flood) {
    const lead = s.duty === 'beacons'
    const role = s.duty
      ? lead
        ? 'Bélier au balisage. Aurore transporte le relais.'
        : 'Aurore au balisage. Bélier chargé du relais.'
      : 'Affectation à confirmer au pas de tir.'
    return (
      '<h3>Relève après la crue</h3><p>' +
      role +
      ' Digue est · ' +
      Math.round(100 * floodDepth(s)) +
      ' cm d’eau. Feux posés · ' +
      s.stakes +
      '/2.</p>' +
      (s.goal.task === 'crossing'
        ? '<p>Face au nord, sondez à droite du fanion. Socle bleu à droite, deux socles blancs à gauche. E pour descendre, R au contact.</p>' +
          lockPlan(s, walker)
        : '') +
      (s.goal.task === 'evacuation'
        ? s.assistPassenger
          ? '<p>Après le freinage, descendez et rejoignez Aurore à pied. R au verrou jaune du hayon, puis R auprès du binôme au pied de la rampe. Marchez à leur côté jusqu’à la porte et revenez au Bélier.</p>'
          : '<p>Les secouristes accompagnent les voyageurs au refuge. Pour les guider vous-même, choisissez « accompagner à pied » au moment de désigner l’équipe.</p>'
        : '')
    )
  }
  return ''
}

// Employé d'Aurore sur le bas-côté. Le véhicule reste au sud du fanion,
// les deux feux apparaissent quand le porteur a atteint chaque socle.
export const placement = [19, 28]
export function beaconPorter(s) {
  if (s.floodExercise || !s.flood || s.duty !== 'transport' || !s.sampled || s.goal.task !== 'crossing')
    return null
  const age = s.time - s.sampleAt
  if (age < 0 || age > 41) return null
  const { marks } = lockSite()
  const t = terrainFor('delta')
  const start = { x: t.roadX(s.truckZ) - 2.1, z: s.truckZ }
  const p = { x: marks[0].x - 0.64, z: marks[0].z }
  const q = { x: p.x, z: marks[1].z + 0.38 }
  const mid = { x: p.x, z: start.z - 1 }
  const nodes = [start, mid, p, p, q, q, mid, start]
  const times = [
    0,
    3.8,
    placement[0] - 1.5,
    placement[0] + 0.3,
    placement[1] - 1.5,
    placement[1] + 0.3,
    37.4,
    41,
  ]
  const lengths = nodes.map((n, i) => (i ? distance(n, nodes[i - 1]) : 0))
  const segment = times.findIndex((t, i) => i > 0 && age <= t)
  const a = nodes[segment - 1],
    b = nodes[segment]
  const u = (age - times[segment - 1]) / (times[segment] - times[segment - 1])
  const x = a.x + (b.x - a.x) * u,
    z = a.z + (b.z - a.z) * u
  const working = lengths[segment] === 0
  const stride = lengths.slice(0, segment).reduce((a, b) => a + b, 0) + lengths[segment] * u
  const reach = working ? Math.sin(Math.PI * u) : 0
  return {
    x,
    z,
    stride,
    reach,
    yaw: working ? Math.PI / 2 : Math.atan2(b.x - a.x, a.z - b.z),
    motion: working ? 'idle' : 'walk',
    lean: reach * 0.21,
    crouch: reach * 0.17,
    holds: [-1, 1].map((k) => ({ x: k * 0.084, y: 0.993, z: -0.57 })),
  }
}

// Petit croquis de l'écluse, au nord géographique. Le plan du secteur
// serait trop large pour distinguer deux postes à treize mètres d'écart.
function lockPlan(s, walker) {
  const { mud, marks, cargo } = lockSite()
  const origin = terrainFor('delta').route[0]
  const x = (p) => (148 + (p.x - origin.x) * 7.4).toFixed(1)
  const z = (p) => (87 + (p.z - origin.z) * 7.4).toFixed(1)
  const title = 'Écluse. Sonde au nord-est, relais au sud-est, deux feux à l’ouest.'
  const spot = (p, name, color, done) => {
    const west = p.x < origin.x
    return (
      '<g transform="translate(' +
      x(p) +
      ' ' +
      z(p) +
      ')"><rect x="-7" y="-7" width="14" height="14" rx="2" fill="' +
      color +
      '" stroke="#2b3736" />' +
      (done ? '<path d="M-5 0l3 3 6-7" stroke="#142c21" stroke-width="2.2" fill="none"/>' : '') +
      '<text font-size="12" font-weight="700" x="' +
      (west ? -13 : 13) +
      '" y="4" text-anchor="' +
      (west ? 'end' : 'start') +
      '">' +
      name +
      '</text></g>'
    )
  }
  const position =
    walker && Math.abs(walker.x - origin.x) < 19 && Math.abs(walker.z - origin.z) < 9.7
      ? '<circle cx="' +
        x(walker) +
        '" cy="' +
        z(walker) +
        '" r="4.3" stroke="#fff" stroke-width="1.8" fill="#b02e1a" />'
      : ''
  return (
    '<svg viewBox="0 0 296 166" style="width:100%;max-width:385px" role="img" aria-label="' +
    title +
    '">' +
    '<rect width="296" height="166" fill="#eee7d2" rx="3"/><g fill="#233630" font-family="sans-serif">' +
    '<path d="M148 0V166" stroke="#cbc3ab" stroke-width="62"/><path d="M148 0V166" stroke="#fff7db" stroke-dasharray="6 4" stroke-width="2"/>' +
    '<text x="12" y="18" font-size="12" font-weight="700">N ↑</text><text x="284" y="18" font-size="11" text-anchor="end">ÉCLUSE</text>' +
    '<path d="M23 148H60" stroke="currentColor" style="color:#233630" stroke-width="3"/><text x="67" y="152" font-size="10">5 m</text>' +
    '<path d="M148 73l11 22-11-4-11 4z" fill="#4a5441"/>' +
    spot(mud, 'Sonde', '#ffbb1a', s.sampled) +
    spot(cargo, 'Relais', '#74b2d8', s.transportReady) +
    marks.map((p, i) => spot(p, 'Feu ' + (i + 1), s.stakes > i ? '#86c996' : '#fff', s.stakes > i)).join('') +
    position +
    '</g></svg>'
  )
}
