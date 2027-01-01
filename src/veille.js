import { terrainFor } from './terrain.js'
import { sightAngles, opticalContact } from './pathfinder.js'
import { veillePost, veilleBeacon, shelterPoint, porticoPoint } from './veille-site.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// Partager les emplacements du décor et les mémoriser pour les contrôles
// de collision à chaque pas de simulation.
const obstacles = new WeakMap()
export function veilleBlocked(s, x, z, radius) {
  const terrain = terrainFor(s.mapId)
  if (!obstacles.has(terrain))
    obstacles.set(terrain, {
      shelter: shelterPoint(terrain),
      agents: veillePost(terrain),
      mast: veilleBeacon(terrain),
      gate: porticoPoint(terrain),
    })
  const { shelter, agents, mast, gate } = obstacles.get(terrain)
  if (Math.abs(z - shelter.z) < 2.5 + radius) {
    const dx = x - shelter.x,
      dz = Math.abs(z - shelter.z)
    // Paroi arrière et caisses entre les deux agents.
    if (Math.abs(dx - 0.18) < radius + 0.06 && dz < radius + 2.35) return true
    if (Math.abs(dx + 0.25) < radius + 0.32 && dz < radius + 0.72) return true
    return agents.some((p) => Math.hypot(p.x - x, p.z - z) < radius + 0.32)
  }
  if (Math.abs(z - mast.z) < 1 + radius) return Math.hypot(mast.x - x, mast.z - z) < radius + 0.071
  if (Math.abs(z - gate.z) > gate.halfWidth + 0.2 + radius) return false
  const dx = x - gate.x,
    dz = z - gate.z,
    c = Math.cos(gate.yaw),
    d = Math.sin(gate.yaw)
  return Math.hypot(Math.abs(dx * c - dz * d) - gate.halfWidth, dx * d + dz * c) < radius + 0.162
}

// Chaque lampe reste associée à son destinataire, quel que soit l'ordre de
// passage. La lecture d’un indice ou d’une sauvegarde n’effectue aucun geste.
export function shareLamp(s, walker, give) {
  if (!walker || s.phase !== 'playing' || s.incident || s.stage !== 0) return null
  if (!s.arrived || Math.abs(s.speed) >= 0.5) return 'Il faut d’abord immobiliser le blindé au Col Blanc.'
  if (s.lamps === 3) return 'Deux lampes remises. Remontez pour observer la corniche.'
  const site = veillePost(terrainFor(s.mapId))
  const id = site.findIndex((person) => walker.x < person.x + 0.38 && distance(person, walker) <= 1.45)
  if (id < 0) return 'Les deux agents attendent près du feu orange.'
  if (s.lamps & (1 << id)) return 'Lampe reçue. Mon collègue attend la sienne.'
  if (!give) return 'R · remettre une lampe de secours'
  s.lamps |= 1 << id
  if (!id) s.firstLight = s.time
  else s.secondLight = s.time
  return s.lamps === 3
    ? 'Merci. Cherchez deux feux verts depuis la tourelle.'
    : 'Merci. Une lampe pour mon collègue aussi.'
}

export function veilleObjective(s) {
  if (s.stage === 0) {
    if (!s.arrived) return 'Rejoindre la relève au Col Blanc'
    if (s.lamps !== 3) return 'Distribuer les lampes à pied • ' + (s.lamps ? 1 : 0) + '/2'
    return 'Identifier les deux feux verts aux jumelles'
  }
  if (s.stage === 1) return 'Suivre la corniche et marquer l’arrêt au portique vert'
  return s.arrived ? 'Transmettre le rapport de relève' : 'Rejoindre La Mine par la voie balisée'
}

export function veilleHint(s, role) {
  if (s.stage === 0 && s.arrived) {
    if (s.lamps !== 3) return 'E pour descendre, puis R auprès de chaque agent sous le feu orange.'
    return role === 'commander'
      ? 'F pour ouvrir la trappe, V pour les jumelles. Centrez le double feu vert et confirmez avec Espace.'
      : 'Remontez. Le chef attend de pouvoir observer la route.'
  }
  if (s.stage === 1) return 'Arrêtez-vous sous le portique vert au milieu de la corniche.'
  if (s.stage === 2) return 'À La Mine, maintenez le frein quatre secondes.'
}

// Seul le feu réellement centré dans le champ et à portée de l’optique
// permet de valider la relève. L’IA doit obtenir le même contact visuel.
export function observeVeille(s, inputs, dt, say) {
  const terrain = terrainFor(s.mapId)
  const target = veilleBeacon(terrain)
  const chief = inputs.commander
  if (!chief && !s.hatchOpen) s.hatchOpen = s.aiHatch = true
  const mark = chief?.actions?.includes('mark')
  if (s.hatch < 0.96) {
    s.scan = 0
    if (mark) say(s, 'radio', 'Ouvrez la trappe avant de relever le feu.')
    return false
  }
  if (!chief && (!s.scoutLook || s.scoutLook.until < s.time + 0.2)) {
    s.scoutLook = { until: s.time + 3.1, ...sightAngles(s, target) }
    say(s, 'commander', 'Je cherche les feux de la corniche.')
  }
  if (chief && !mark) {
    s.scan = 0
    return false
  }
  const glass = chief ? chief.binoculars : s.scoutLook
  const contact = opticalContact(s, terrain, glass)
  // Distinguer le petit mât de la paire de feux du portique en arrière-plan.
  // Une tolérance angulaire de deux degrés laisse la place au roulis.
  if (contact?.kind !== 'beacon' || contact.off > Math.tan(Math.PI / 90)) {
    s.scan = 0
    if (mark) say(s, 'radio', 'Centrez le double feu vert du mât « Ouest » aux jumelles.')
    return false
  }
  if (!chief) {
    s.scan = Math.min(1, s.scan + dt / 2)
    if (s.scan < 1) return false
  }
  s.glints = 1
  s.reports++
  s.branch = true
  if (terrain.branchAt(s.z)) s.branchActive = true
  return true
}

export function veilleArrival(s, d) {
  if (Math.abs(s.speed) >= 0.5) return false
  if (s.stage === 1) return d < 12 && Math.abs(terrainFor(s.mapId).alternateX(s.z) - s.x) < 6
  return d < 19
}

export function updateVeille(s, inputs, dt, say, outside, wasThere) {
  if (!s.arrived || outside || Object.keys(s.access?.crossings ?? {}).length) {
    s.scan = 0
    s.atStop = 0
    return false
  }
  if (s.stage === 0) {
    if (s.lamps !== 3) {
      if (!wasThere)
        say(s, 'radio', 'Relève incomplète. Les deux agents sous le feu orange demandent une lampe chacun.')
      return false
    }
    return observeVeille(s, inputs, dt, say)
  }
  if (s.stage === 1) {
    if (!wasThere) say(s, 'radio', 'Portique atteint. Je teste la liaison.')
    if (s.atStop < 2) return false
    s.glints = 2
    return true
  }
  if (!wasThere) say(s, 'radio', 'La Mine reçoit le rapport. Maintenez l’arrêt.')
  return s.atStop >= 4
}
