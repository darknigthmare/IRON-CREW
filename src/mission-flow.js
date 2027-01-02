import { veilleArrival, veilleObjective, veilleHint, updateVeille } from './veille.js'
import { irisTransfer } from './iris-transfer.js'
import {
  interventionArrival,
  interventionObjective,
  interventionHint,
  updateIntervention,
} from './interventions.js'
import { escorted, convoyReady, convoyLabel } from './convoy.js'
import { terrainFor } from './terrain.js'
import { DEFENSE_SECONDS } from './missions.js'
import { crewOutside, mechanic, interventionDelay, wrongWay } from './crew-ai.js'
import { rolesFor } from './crew-roles.js'
import { roadHint, roadService, roadTarget } from './road-events.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const has = (input, key) => input?.actions?.includes(key)
const parked = (s) => Math.abs(s.speed) < 0.5
const liveTarget = (s) => s.targets.findIndex((t) => t.active !== false && t.stage === s.stage && !t.down)
const free = (s) => s.mode === 'training'
const touring = (s) => free(s) && s.visit && s.visit !== 'range'
const observing = (s) => s.goal.task === 'recon' && !s.scanned
const handover = (s) => s.goal.task === 'rescue' || (s.operation === 'bastion' && s.stage === 2)

export function say(s, role, text) {
  if (s.micFault?.role === role) return
  const last = s.radio.at(-1)
  if (last?.text === text && s.time - last.time < 3) return
  s.radio.push({ role, text, id: ++s.messageId, time: s.time })
  if (s.radio.length > 6) s.radio.shift()
}

const names = { engine: 'moteur', tracks: 'chenilles', radio: 'radio' }
const offers = {
  engine: 'Je peux vérifier le moteur.',
  tracks: 'Je peux m’occuper des chenilles.',
  radio: 'Je peux rétablir la radio.',
}

function evacuationLabel(s, action) {
  const { count, remaining } = irisTransfer(s, terrainFor(s.mapId).route)
  return action + ' · ' + count + '/2 · ' + Math.ceil(remaining) + ' s'
}

export function objective(s) {
  if (s.phase !== 'playing') return s.outcome
  if (s.incident) {
    if (s.repair) return 'Réparation • ' + names[s.fault] + ' • ' + Math.floor(s.repair * 100) + ' %'
    if (s.canBypass) return 'Réparer les chenilles ou repartir au ralenti'
    return 'Panne • ' + names[s.fault] + ' • réparer à l’arrêt'
  }
  if (s.operation === 'veille') return veilleObjective(s)
  const fieldObjective = interventionObjective(s)
  if (fieldObjective) return fieldObjective
  if (touring(s))
    return s.arrived ? 'Halte atteinte • exploration libre' : 'Itinéraire libre • ' + s.goal.label
  if (free(s))
    return liveTarget(s) < 0
      ? 'Série terminée. Réarmer les cibles ou explorer.'
      : 'Conduite libre et tir sur cibles'
  const seconds = Math.max(0, Math.ceil(s.defenseEnd - s.time))
  if (!s.arrived) {
    if (s.defenseEnd) return 'Reprendre position • ' + seconds + ' s'
    return distance(s, s.goal) < 30 ? 'Immobiliser le char sur place' : 'Rejoindre le site et s’arrêter'
  }
  if (escorted(s) && !convoyReady(s)) return 'Attendre Aurore • ' + convoyLabel(s)
  if (s.goal.task === 'delivery')
    return s.unloading
      ? 'Déchargement • ' + Math.floor((s.unloading / 8) * 100) + ' %'
      : 'Confirmer la livraison par radio'
  if (observing(s))
    return s.scan < 1 ? 'Observation • ' + Math.floor(s.scan * 100) + ' %' : 'Transmettre le relevé par radio'
  if (s.goal.task === 'supply')
    return 'Ravitaillement et révision • ' + Math.floor((s.atStop / 8) * 100) + ' %'
  if (s.goal.task === 'signal') return 'Confirmer la liaison radio avec Iris'
  if (s.goal.task === 'evac') return evacuationLabel(s, 'Débarquement')
  if (s.goal.task === 'return') return 'Transmission du rapport'
  if (s.defenseEnd && s.nextWave) return 'Deuxième vague imminente • ' + seconds + ' s'
  if (s.defenseEnd) return 'Défense • Vague ' + s.wave + ' sur 2 • ' + seconds + ' s'
  if (handover(s) && liveTarget(s) < 0)
    return s.rescued ? evacuationLabel(s, 'Embarquement') : 'Contacter l’équipage du convoi'
  const list = s.targets.filter((t) => t.stage === s.stage)
  return 'Valider les cibles • ' + list.filter((t) => t.down).length + ' / ' + list.length
}

export function hint(s, role) {
  if (s.phase !== 'playing') return s.outcome
  if (s.duel?.status === 'waiting') return 'En attente de l’équipage adverse. Partagez le code du groupe.'
  if (s.duel?.status === 'countdown') return 'Départ du duel dans ' + s.duel.remaining + ' s.'
  if (s.duel?.eliminated) return 'Épreuve interrompue. En attente du résultat adverse.'
  if (s.incident) {
    if (s.repair) return 'Maintenir le char immobile.'
    if (s.canBypass)
      return role === 'commander'
        ? 'Réparer en huit secondes ou confirmer par radio pour repartir au ralenti.'
        : 'Réparer ou attendre la décision du chef.'
    return 'Lancer la réparation à l’arrêt.'
  }
  const fieldHint = s.operation === 'veille' ? veilleHint(s, role) : interventionHint(s, role)
  if (fieldHint) return fieldHint
  const roadside =
    (s.hold && !roadTarget(s)) || (role === 'driver' && !s.engine) ? undefined : roadHint(s, role)
  if (roadside) return roadside
  if (touring(s) && s.arrived) return 'Choisissez une destination sur la carte ou explorez à pied.'
  if (free(s) && !touring(s) && liveTarget(s) < 0) return 'Réarmer les cibles pour une nouvelle série.'
  if (s.arrived && escorted(s)) {
    if (!convoyReady(s)) return 'Restez à l’arrêt jusqu’au regroupement du camion.'
    if (s.goal.task === 'delivery')
      return role === 'commander' && !s.unloading
        ? 'Espace pour autoriser le déchargement.'
        : 'Maintenez la position pendant le transfert.'
  }
  if (role === 'driver' && s.separated) return 'Ralentissez. Vérifiez le camion avec la caméra arrière.'
  if (s.arrived && s.goal.task === 'supply')
    return 'Restez huit secondes à l’arrêt pour refaire le stock et réviser le char.'
  if (s.arrived && s.crewAI?.gunner?.task === 'wait' && liveTarget(s) >= 0 && crewOutside(s, {}))
    return 'Tir suspendu jusqu’au retour de l’équipage à bord.'
  if (role === 'driver' && s.obstructed)
    return 'Recentrer le char sur la route pour dégager la vue du tireur.'
  if (s.arrived && s.obstructed) {
    if (!s.crewAI?.driver) return 'Vue masquée. Demandez au conducteur de se recentrer.'
    if (!s.hold) return 'Vue masquée. Le conducteur se recentre sur la route.'
    return s.commanderPresent && role !== 'commander'
      ? 'Vue masquée. Le chef doit donner l’ordre de départ.'
      : 'Vue masquée. Appuyez sur O pour laisser le conducteur se recentrer.'
  }
  if (role === 'driver' && s.arrived) return 'Maintenir le char à l’arrêt.'
  if (role === 'driver' && !s.engine) return 'Démarrer le moteur.'
  if (s.hold && role !== 'driver' && !s.arrived)
    return s.commanderPresent && role !== 'commander'
      ? 'Attendre l’ordre du chef de char.'
      : 'Donner l’ordre de départ au conducteur.'
  if (role === 'gunner' && s.vehicle === 'belierA') {
    if (s.loading) return 'Automate en cycle • ' + s.carried + '. Sélection suivante • ' + s.nextRound + '.'
    return 'Obus en place • ' + (s.round || 'vide') + '. Sélection suivante • ' + s.nextRound + '.'
  }
  if (role === 'loader') {
    if (s.loading) return 'Chargement en cours.'
    if (!s.carried && s.ammo) return 'Saisir une munition AP ou HE.'
    return s.round ? 'Attendre le tir avant de charger.' : 'Introduire la munition dans la culasse.'
  }
  if (role === 'driver') {
    return wrongWay(s, terrainFor(s.mapId))
      ? 'Faire demi-tour vers le prochain fanion.'
      : 'Suivre la route et freiner au point de rendez-vous.'
  }
  if (role === 'commander' && s.arrived) {
    if (observing(s))
      return s.scan < 1
        ? 'Maintenir l’écoutille ouverte pendant quatre secondes.'
        : 'Confirmer le relevé par radio.'
    if (s.goal.task === 'signal') return 'Confirmer le contact radio.'
    if (s.holdFire && s.marked >= 0) return 'Le tireur suit le disque. Autoriser le tir avec X.'
    if (liveTarget(s) >= 0)
      return s.marked < 0
        ? 'Désigner la prochaine cible.'
        : 'Cible désignée. Attendre la confirmation du tir.'
    if (handover(s))
      return s.rescued ? 'Attendre la fin de l’embarquement.' : 'Confirmer le transfert de l’équipage.'
  }
  if (role === 'gunner' && !touring(s) && (free(s) || s.arrived) && liveTarget(s) >= 0)
    return s.round ? 'Viser le centre des disques et tirer.' : 'Attendre le chargeur.'
  return role === 'commander'
    ? 'Observer les environs depuis l’écoutille.'
    : 'Attendre le prochain appel radio.'
}

function finish(s, phase, text) {
  s.phase = phase
  s.outcome = text
  s.speed = 0
  s.engine = false
  say(s, 'radio', text)
}

function nextStop(s) {
  if (s.stage === s.route.length - 1) {
    if (s.interventions)
      return finish(
        s,
        'won',
        s.evacuated +
          ' à l’abri. Blindé rapatrié au hangar. Priorité à ' +
          s.waitingTeam +
          ' à la prochaine rotation.',
      )
    const result = {
      iris: 'Iris est à l’abri. Équipage au complet.',
      echo: 'Relais opérationnel. Registre remis à la base.',
      veille: 'La Mine accuse réception. Relève équipée, voie de la corniche reconnue.',
      bastion: 'Défense réussie. Le convoi est en sécurité.',
      traversee: 'Route du Nord ouverte. Les quatre postes avancés répondent.',
      endurance: 'Longue Veille terminée. Patrouille de retour, rapport transmis.',
      escorte: s.breaks
        ? 'Deux livraisons effectuées. Aurore est rentrée dans la colonne après une séparation.'
        : 'Deux livraisons effectuées. Le camion a gardé le contact sur tout le trajet.',
      custom: 'Parcours terminé. Tous les contrôles sont validés.',
    }
    return finish(s, 'won', result[s.operation])
  }
  const old = s.goal
  s.goal = s.route[++s.stage]
  s.arrived = false
  s.atStop = 0
  s.marked = -1
  s.serviced = false
  s.scan = 0
  s.scanned = false
  s.wave = 0
  s.nextWave = 0
  s.defenseEnd = 0
  if (s.operation === 'veille') {
    say(
      s,
      'commander',
      s.glints === 1
        ? 'Double feu vert en vue. Corniche ouest, à gauche. Arrêt au portique vert.'
        : 'Liaison établie. Suivons les feux jusqu’à La Mine.',
    )
    return
  }
  const heading = s.goal.z > old.z ? 'au sud' : 'au nord'
  const opening =
    old.task === 'recon' ? 'Relevé reçu.' : s.rescued ? 'Tout le monde à bord.' : 'Étape validée.'
  if (s.operation === 'traversee' && s.goal.fault === 'tracks') {
    const fork = terrainFor(s.mapId).branches[3]
    say(
      s,
      'radio',
      'Vers « ' +
        s.goal.label +
        ' », chaussée effondrée. Prenez « ' +
        fork.name +
        ' » pour ménager les chenilles.',
    )
    return
  }
  if (s.operation === 'endurance' && old.fault === 'radio') {
    s.skyStart = s.time
    s.departureWeather = s.weather
    s.weather = s.weather === 'dusk' ? 'clear' : 'dusk'
    say(
      s,
      'radio',
      'Relais rétabli. Faites demi-tour vers « ' + s.goal.label + ' ». Changement de visibilité.',
    )
    return
  }
  if (s.interventions) {
    const call = {
      crossing: 'Prochaine halte au pont de ' + s.goal.label + '. Le poste signale une avarie.',
      semaphore: 'Au nord-est de ' + s.goal.label + ', recherchez les feux du sémaphore aux jumelles.',
      evacuation:
        'Deux équipes isolées à ' +
        s.goal.label +
        ' pour deux places.' +
        (s.priorityTeam ? ' Priorité à ' + s.priorityTeam + '.' : ''),
      hitch: 'Demi-tour. Un blindé immobilisé attend au bord de la route à ' + s.goal.label + '.',
      hangar: 'Attelage en route vers le hangar. Ménagez les chenilles.',
    }
    if (s.flood) {
      call.crossing =
        'La crue atteint l’Écluse. Descendez au piquet jaune sur la droite du fanion pour sonder le sol.'
      call.evacuation = 'Une personne à mobilité réduite attend à Pompage. Aurore déploiera la rampe.'
    }
    say(s, 'radio', call[s.goal.task])
    return
  }
  say(s, 'radio', opening + ' Prochaine halte ' + heading + ' • ' + s.goal.label + '.')
}

// Le choix du chef à la deuxième halte conserve la dégradation des chenilles.
// Une intervention ultérieure à l’arrêt peut rattraper ce choix.
export function breakdown(s, fault, choice = false) {
  s.systems[fault] = Math.min(s.systems[fault], 0.42)
  beginIntervention(s, fault, choice)
}

function beginIntervention(s, fault, choice, preventive = false) {
  s.incident = true
  s.fault = fault
  s.repair = 0
  s.repairer = null
  s.faultTime = s.time
  s.engine = false
  s.canBypass = choice
  s.atStop = 0
  s.marked = -1
  if (preventive) return
  say(
    s,
    'driver',
    choice
      ? 'Chenille abîmée. Réparez en huit secondes ou confirmez par radio pour repartir au ralenti.'
      : 'Incident • ' + names[fault] + '. Réparation nécessaire à l’arrêt.',
  )
}

function maintenance(s, inputs, dt) {
  const repair = rolesFor(s.vehicle).find((role) => has(inputs[role], 'repair'))
  if (!s.incident) {
    const routine = repair ? undefined : roadService(s)
    if (!repair && !(routine && parked(s))) return false
    if (!parked(s)) {
      say(s, 'driver', 'Immobilisez le char avant toute intervention.')
      return false
    }
    const requested = routine ?? Object.keys(names).find((key) => has(inputs[repair], 'service:' + key))
    if (s.workshop && !requested) return false
    const worn = requested ?? Object.keys(names).sort((a, b) => s.systems[a] - s.systems[b])[0]
    if (s.systems[worn] >= (s.workshop ? 1 : 0.95)) {
      say(
        s,
        'driver',
        requested ? 'Composant déjà en bon état.' : 'Contrôle terminé. Tous les systèmes sont en bon état.',
      )
      return false
    }
    // Une révision n'inflige aucun dégât supplémentaire à la pièce.
    beginIntervention(s, worn, false, true)
  }
  if (!parked(s)) return true
  if (!s.repair) {
    if (s.canBypass && has(inputs.commander, 'mark') && !repair) {
      s.decision = 'bypass'
      s.incident = s.canBypass = false
      s.fault = null
      s.repairer = null
      say(s, 'commander', 'On repart avec la chenille abîmée. Vitesse réduite.')
      return true
    }
    const helper = mechanic(s, inputs)
    if (!repair) {
      const elapsed = s.time - s.faultTime
      const volunteer = elapsed >= 3 ? helper : null
      if (volunteer && s.repairer !== volunteer) say(s, volunteer, offers[s.fault])
      s.repairer = volunteer ?? null
      if (!helper || elapsed < interventionDelay(s)) return true
    }
    if (s.canBypass) s.decision = 'repair'
    s.repair = 0.001
    s.repairer = repair || helper
    say(s, s.repairer, 'Intervention en cours • ' + names[s.fault] + '.')
  }
  s.repair = Math.min(1, s.repair + dt / (s.canBypass ? 8 : 5))
  if (s.repair === 1) {
    s.systems[s.fault] = 1
    s.fault = null
    s.repairer = null
    s.incident = s.canBypass = false
    s.repairs++
    if (s.drill) s.drill = null
    s.atStop = 0
    say(
      s,
      'radio',
      handover(s) && liveTarget(s) < 0
        ? 'Système rétabli. Confirmez la prise en charge du convoi.'
        : 'Système rétabli. Reprenez la mission.',
    )
  }
  return true
}

function designate(s, index) {
  s.marked = index
  s.markTime = s.time
  const t = s.targets[index]
  const error = Math.atan2(t.x - s.x, s.z - t.z) - s.yaw
  const side = Math.round((Math.atan2(Math.sin(error), Math.cos(error)) * 180) / Math.PI)
  const bearing = !side ? 'dans l’axe' : Math.abs(side) + '° à ' + (side < 0 ? 'gauche' : 'droite')
  say(s, 'commander', 'Disque ' + bearing + ', à ' + Math.round(distance(s, t)) + ' m.')
}

function scan(s, inputs, dt) {
  if (!inputs.commander && !s.hatchOpen) s.hatchOpen = s.aiHatch = true
  const done = s.scan === 1
  if (!done) s.scan = s.hatch > 0.96 ? Math.min(1, s.scan + dt / 4) : Math.max(0, s.scan - dt / 2)
  if (!done && s.scan === 1) say(s, 'radio', 'Signal acquis. Confirmez le relevé par radio.')
  if (s.scan < 1) {
    if (s.atStop <= dt || has(inputs.commander, 'mark'))
      say(s, 'radio', 'Chef, ouvrez la trappe et observez quatre secondes.')
    return
  }
  if (inputs.commander && !has(inputs.commander, 'mark')) return
  s.scanned = true
  s.reports++
  say(s, 'commander', 'Relevé transmis. Vérifiez le secteur de tir.')
}

// Chronomètre absolu. Sortir de la zone ou changer de poste ne peut pas
// réinitialiser une défense. Seule la vague courante est accessible.
function defenseLimit(s, dt) {
  if (!s.defenseEnd) return
  const left = s.defenseEnd - s.time
  if (left <= 0) finish(s, 'lost', 'Défense interrompue • secteur non validé à temps.')
  for (const n of [30, 10]) {
    if (left <= n && left + dt > n) say(s, 'radio', 'Défense • encore ' + n + ' secondes.')
  }
}

function openWave(s, wave) {
  s.wave = wave
  s.nextWave = 0
  for (const t of s.targets) if (t.stage === s.stage && t.wave === wave) t.active = true
  if (s.goal.task === 'defense') {
    if (wave === 1) s.defenseEnd = s.time + DEFENSE_SECONDS
    say(
      s,
      'radio',
      wave === 1
        ? 'Deux vagues en 75 secondes. Désignez les premières cibles.'
        : 'Deuxième vague. Désignez les disques mobiles.',
    )
  } else say(s, 'radio', 'Secteur ouvert au nord. Chef, désignez les disques.')
}

export function updateMission(s, inputs, dt) {
  const d = distance(s, s.goal)
  const wasThere = s.arrived
  s.arrived =
    s.operation === 'veille'
      ? veilleArrival(s, d)
      : s.interventions
        ? interventionArrival(s, d)
        : d < 30 && parked(s)
  s.atStop = s.arrived ? s.atStop + dt : 0
  const mark = has(inputs.commander, 'mark')
  if (free(s) && Object.values(inputs).some((input) => has(input, 'reset'))) {
    for (const t of s.targets) t.down = false
    s.marked = -1
    s.atStop = 0
    say(s, 'radio', 'Cibles réarmées.')
    return
  }
  if (!free(s)) {
    if (s.time >= s.deadline) return finish(s, 'lost', 'Délai dépassé. La liaison radio est perdue.')
    if (s.time >= s.deadline - 60 && s.time - dt < s.deadline - 60)
      say(s, 'radio', 'Une minute avant la perte de liaison.')
    if (
      !s.ammo &&
      !s.carried &&
      !s.round &&
      s.targets.some(
        (t) => !t.down && !s.route.slice(s.stage, t.stage).some((stop) => stop.task === 'supply'),
      )
    )
      return finish(s, 'lost', 'Réserve de munitions épuisée. Exercice interrompu.')
    defenseLimit(s, dt)
    if (s.phase !== 'playing') return
  }
  // Un ordre de navigation ne suffit pas. Le véhicule doit réellement avoir
  // franchi la section endommagée de la chaussée pour subir la panne.
  if (s.operation === 'traversee' && s.goal.fault === 'tracks' && !s.serviced) {
    const t = terrainFor(s.mapId)
    const b = t.branches[3]
    const mid = (b.start + b.end) / 2
    if (s.z <= mid) {
      s.serviced = true
      const damaged = s.z > mid - 42 && Math.abs(s.x - t.roadX(s.z)) < 14 * t.roadScale(s.z)
      s.decision = damaged ? 'damaged' : 'detour'
      if (damaged) return breakdown(s, 'tracks')
      say(s, 'driver', 'Zone effondrée évitée. Les chenilles sont intactes.')
    }
  }
  if (maintenance(s, inputs, dt)) return
  if (s.operation === 'veille') {
    if (updateVeille(s, inputs, dt, say, crewOutside(s, inputs), wasThere)) nextStop(s)
    return
  }
  if (s.interventions) {
    if (updateIntervention(s, inputs, dt, say)) nextStop(s)
    return
  }
  if (!s.arrived) {
    if (s.unloading) {
      s.unloading = 0
      say(s, 'radio', 'Transfert interrompu. Revenez au fanion pour décharger.')
    }
    if (inputs.driver && !parked(s)) s.obstructed = false
    s.marked = -1
    if (!s.scanned) s.scan = 0
    if (mark && !roadTarget(s))
      say(s, 'commander', 'Rejoindre le point de rendez-vous et s’arrêter pour confirmer.')
    if (
      !s.warned &&
      !inputs.commander &&
      d < 63 &&
      s.marker?.visible &&
      s.marker.stage === s.stage &&
      s.marker.label === s.goal.label
    ) {
      s.warned = true
      say(s, 'commander', s.goal.label + ' en vue. Ralentir puis immobiliser le char.')
    }
    return
  }

  s.warned = false
  if (touring(s)) {
    if (!wasThere && !s.floodExercise)
      say(s, 'driver', 'Arrivée à « ' + s.goal.label + ' ». Pour repartir, ouvrez la carte.')
    return
  }
  const confirm = mark || (!inputs.commander && s.atStop > 2.5)
  const { task, fault, count } = s.goal
  if (escorted(s) && !convoyReady(s)) {
    if (!wasThere) say(s, 'radio', 'Aurore en approche. Maintenez la position.')
    s.atStop = 0
    return
  }
  if (task === 'delivery') {
    if (!s.unloading && s.atStop <= dt)
      say(s, 'radio', 'Aurore en place. Chef, confirmez le déchargement par radio.')
    if (!s.unloading && !confirm) return
    if (!s.unloading) say(s, 'commander', 'Feu vert pour le transfert. Huit secondes à l’arrêt.')
    s.unloading = (s.unloading || 0) + dt
    if (s.unloading >= 8) {
      s.unloading = 0
      s.deliveries++
      nextStop(s)
    }
    return
  }
  if (task === 'supply') {
    if (!wasThere)
      say(s, 'radio', 'Atelier mobile. Huit secondes à l’arrêt pour la révision et les munitions.')
    if (s.atStop >= 8) {
      // Ne pas compter deux fois une munition en cours de chargement.
      s.resupplied = 19 - s.ammo - Number(!!s.round) - Number(!!s.carried)
      s.ammo += s.resupplied
      s.systems.engine = s.systems.tracks = 1
      say(s, 'driver', 'Révision terminée. Réserve complétée.')
      nextStop(s)
    }
    return
  }
  if (task === 'signal') {
    if (!wasThere) say(s, 'radio', s.goal.label + '. Chef de char, confirmez la liaison avec Iris.')
    if (confirm) nextStop(s)
    return
  }
  if (task === 'evac' || task === 'return') {
    if (!wasThere) say(s, 'radio', s.goal.label + '. Maintenez l’arrêt pour le transfert.')
    const ready =
      task === 'evac' && s.rescued ? !irisTransfer(s, terrainFor(s.mapId).route).remaining : s.atStop >= 4
    if (ready) nextStop(s)
    return
  }

  if (
    fault &&
    !s.serviced &&
    (s.operation === 'echo' || s.operation === 'custom' || s.operation === 'endurance')
  ) {
    s.serviced = true
    return breakdown(s, fault)
  }
  if (observing(s)) return scan(s, inputs, dt)
  if (!free(s) && s.operation !== 'iris' && count && !s.wave) return openWave(s, 1)
  const next = liveTarget(s)
  if (next !== -1) {
    if (!wasThere) say(s, 'radio', s.goal.label + '. Chef, désignez les disques du parcours.')
    if (s.marked === -1 && confirm && (mark || !crewOutside(s, inputs))) designate(s, next)
    const gunner = s.crewAI?.gunner
    if (
      s.marked >= 0 &&
      !inputs.gunner &&
      inputs.loader &&
      !s.round &&
      !s.loading &&
      gunner?.task === 'track' &&
      !crewOutside(s, inputs)
    ) {
      // Après une relève ou une sortie, le disque peut être désigné depuis
      // longtemps. Laisser trois secondes au chargeur à partir du relais.
      const waiting = s.time - Math.max(s.markTime, gunner.since, s.shot?.time ?? 0)
      if (waiting >= 3 && waiting - dt < 3)
        say(s, 'gunner', s.carried ? 'J’attends le chargement.' : 'Chargeur, il me faut un obus.')
    }
    return
  }
  if (free(s)) return
  if (task === 'defense' && s.wave === 1) {
    if (!s.nextWave) {
      s.nextWave = s.time + 3
      say(s, 'radio', 'Première vague validée. Rechargez.')
    }
    if (s.time >= s.nextWave) openWave(s, 2)
    return
  }
  s.defenseEnd = 0
  if (fault && !s.serviced) {
    s.serviced = true
    return breakdown(s, fault, s.operation === 'bastion' || escorted(s))
  }
  if (handover(s)) {
    if (!s.rescued && confirm) {
      s.rescued = true
      s.atStop = 0
      say(s, 'radio', 'Embarquement en cours. Maintenez l’arrêt.')
    }
    if (!s.rescued || irisTransfer(s, terrainFor(s.mapId).route).remaining) return
  }
  nextStop(s)
}
