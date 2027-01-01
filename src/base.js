import { trialBrake, trialResult } from './hangar-trial.js'
import { stationAt } from './base-layout.js'
import { terrainFor } from './terrain.js'
import { nextBranch } from './crew-ai.js'
import { remainingMetres } from './missions.js'
import { say } from './mission-flow.js'
import { isVisit, requestStop } from './free-drive.js'
import { exercise, nearby, stations } from './workshop.js'
import { skyBlend } from './sky-cycle.js'
import { readProfile, saveProfile, Lesson, objects, roles, reminder } from './base-crew.js'
import { atDepot, GroundControl, placeGuide, directDriver } from './base-guide.js'

const labels = { table: 'Salle de briefing', locker: 'Casier et diagnostic', radio: 'Centre radio' }
const button = (key, text) =>
  '<button type="button" class="flat" data-act="base:' + key + '">' + text + '</button>'
const escape = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const select = (key, label, values, current) =>
  '<select aria-label="' +
  label +
  '" id="base-' +
  key +
  '">' +
  Object.entries(values)
    .map(
      ([k, v]) =>
        '<option value="' +
        k +
        '" ' +
        (String(current) === k ? 'selected' : '') +
        '>' +
        escape(v) +
        '</option>',
    )
    .join('') +
  '</select>'
const field = (key) => globalThis.document?.getElementById('base-' + key)?.value
const km = (s) => Math.round(remainingMetres(s)).toLocaleString('fr-FR') + ' m'
const numbers = Object.fromEntries(
  Array.from({ length: 99 }, (_, i) => [i + 1, 'IC-' + String(i + 1).padStart(3, '0') + '-BL']),
)

export function bulletin(s) {
  const terrain = terrainFor(s.mapId)
  const { rain, dusk } = skyBlend(s)
  const wet = terrain.id === 'cimes' ? 'neige, adhérence réduite' : 'pluie, chaussée humide'
  const weather = rain > 0.35 ? wet : dusk > 0.35 ? 'crépuscule, visibilité réduite' : 'temps clair'
  const branch = nextBranch(s, terrain)
  const via = branch && s.branch ? 'par ' + branch.name : 'par la route principale'
  return terrain.name + ' · ' + weather + '. ' + s.goal.label + ' à ' + km(s) + ' ' + via + '.'
}

// État de la base réservé à une sortie solo. Le replay affiche les gestes et l'équipement
// enregistrés dans s, sans lancer de leçon ni modifier le dossier local.
export class Base {
  constructor(session, walk, storage) {
    this.session = session
    this.storage = storage
    this.profile = readProfile(storage)
    const { s } = session
    this.academy = s.mode === 'training' && !s.workshop
    this.spawn = walk && this.academy
    const { number, object, memory } = this.profile
    s.personal = { number, object }
    this.wasIncident = s.incident
    this.pending = s.time === 0 && !s.workshop && !walk && !memory?.announced ? memory : null
  }
  get station() {
    return this.academy ? stationAt(this.session.walker) : null
  }
  get signal() {
    return !!this.control
  }
  save() {
    if (!saveProfile(this.profile, this.storage))
      this.session.notify('Stockage local indisponible. Modifications limitées à cette sortie.')
  }
  command(key) {
    const { s, walker } = this.session
    if (!walker) return false
    if (
      key === 'R' &&
      !s.incident &&
      !s.workshop &&
      this.profile.memory &&
      nearby(s, walker) === this.profile.memory.fault
    ) {
      const { fault } = this.profile.memory
      this.profile.memory = this.pending = null
      this.save()
      if (s.systems[fault] >= 0.95) {
        this.session.notify(stations[fault].label + ' · contrôle effectué. Aucun défaut constaté.')
        return true
      }
    }
    if (!this.academy) return false
    if (this.signal && key === 'F') {
      this.control.order(!this.control.moving)
      return true
    }
    if (key === 'E' && this.station && !this.blind) {
      this.session.togglePause()
      // Sur téléphone, les sélecteurs de la station peuvent être sous la carte.
      globalThis.document?.getElementById?.('base-station')?.scrollIntoView({ block: 'start' })
      return true
    }
    if (this.blind && key === 'R' && !s.repair) {
      const check = nearby(s, walker)
      if (check !== s.fault) {
        this.session.notify(
          check
            ? stations[check].label + ' · contrôle négatif.'
            : 'Placez-vous contre le composant à examiner.',
        )
        return true
      }
      this.session.notify(stations[check].label + ' · défaut confirmé. Intervention en cours.')
    }
    return false
  }
  before(inputs) {
    const { s, role, outside, walker } = this.session
    this.input = inputs[role]
    if (this.lesson && (outside || s.incident || role !== this.lesson.role)) this.lesson = null
    if (this.signal) {
      if (!walker || s.incident || !atDepot(s)) {
        if (walker) inputs.driver.actions.push('brake')
        this.control = null
        delete s.handSignal
      } else inputs.driver = this.control.drive(inputs.driver)
    }
    if (s.guide) {
      if (outside || s.incident || role !== 'driver') delete s.guide
      else {
        directDriver(this.session, inputs.driver)
        trialBrake(s, inputs.driver)
      }
    }
  }
  after() {
    trialResult(this.session)
    const { s, role, view } = this.session
    if (this.blind && !s.drill) {
      if (s.repairs > this.repairs) this.session.notify('Défaut corrigé. Les voyants sont éteints.')
      this.blind = false
    }
    if (this.lesson && this.lesson.tick(s, view, this.input)) {
      if (!this.profile.lessons.includes(role)) {
        this.profile.lessons.push(role)
        this.save()
      }
      this.session.notify(
        roles[role] + ' · gestes acquis. ' + this.profile.lessons.length + ' / 4 postes validés.',
      )
      this.lesson = null
      this.session.introUntil = 0
    }
    if (this.lesson || this.control || s.guide || this.station)
      this.session.introUntil = Math.max(this.session.introUntil ?? 0, s.time + 2)
    // Seulement les incidents réels. Ni les pannes provoquées ni les révisions.
    if (
      s.incident &&
      !this.wasIncident &&
      !s.drill &&
      !s.workshop &&
      !s.repair &&
      Object.hasOwn(stations, s.fault)
    ) {
      this.profile.memory = { mapId: s.mapId, fault: s.fault }
      this.pending = null
      this.save()
    }
    this.wasIncident = s.incident
    if (
      this.pending &&
      s.time > 6 &&
      !this.lesson &&
      !s.incident &&
      !this.session.outside &&
      s.time - (s.radio.at(-1)?.time ?? 0) > 3
    ) {
      const msg = reminder(this.pending, role)
      if (s.time < 32) {
        say(s, msg.role, msg.text)
        this.pending.announced = true
        this.save()
      }
      this.pending = null
    }
  }
  hint() {
    const { s } = this.session
    if (this.blind)
      return s.repair
        ? 'Intervention en cours.'
        : 'Écoutez les impulsions et vérifiez les voyants. R pour confirmer sur place.'
    if (this.control) return this.control.hint
    if (s.guide?.reconfirm) return 'Regardez le guide avec C. Relâchez puis reprenez l’accélérateur.'
    if (s.guide)
      return !s.engine
        ? 'Démarrez avec F. Suivez les bras du guide à vitesse réduite.'
        : {
            left: 'Corrigez à gauche.',
            right: 'Corrigez à droite.',
            stop: 'Halte. Recentrez la vue avec C et quittez la caméra arrière avec V.',
            forward: 'Avancez au pas, bras vers le haut.',
          }[s.guide.motion]
    if (this.lesson) return this.lesson.text
    if (this.station && !s.drill)
      return (
        labels[this.station] +
        ' · E pour consulter. ' +
        (this.station === 'locker' ? 'Briefing à gauche du char, radio à droite.' : '')
      )
    if (this.spawn && this.session.walker && !s.drill && atDepot(s) && !nearby(s, this.session.walker))
      return 'E au casier, à la table ou au poste radio. Échap pour guider le pilote.'
  }
  action(key, read = field) {
    const { s, walker, role } = this.session
    if (!this.academy || s.incident || s.phase !== 'playing') return false
    const station = this.station
    if (key === 'equip' && station === 'locker') {
      const number = Number(read('number')),
        object = read('object')
      if (!Object.hasOwn(numbers, number) || typeof object !== 'string' || !Object.hasOwn(objects, object))
        return false
      Object.assign(this.profile, { number, object })
      s.personal = { number, object }
      this.session.notify(numbers[number] + ' · ' + objects[object])
      this.save()
    } else if (key === 'route' && station === 'table' && Math.abs(s.speed) < 0.3) {
      const order = 'visit:' + read('destination')
      const fork = read('branch')
      if (!isVisit(order) || !['main', 'side'].includes(fork)) return false
      const terrain = terrainFor(s.mapId)
      requestStop(s, { commander: { actions: [order] } }, terrain, say)
      s.branch = fork === 'side'
      s.hold = true
      this.session.notify('Route inscrite · ' + s.goal.label + ' · ' + km(s) + '. Départ à bord.')
    } else if ((key === 'forecast' || key === 'repeat') && station === 'radio') {
      if (key === 'forecast') this.lastCall = bulletin(s)
      else if (!this.lastCall) return false
      const text = key === 'forecast' ? this.lastCall : 'Je répète. ' + this.lastCall
      say(s, 'radio', text)
      this.session.notify(text)
    } else if (key === 'train' && !walker && !s.guide) {
      if (!this.lesson && Math.abs(s.speed) > 0.3) {
        this.session.notify('Immobilisez le blindé pour le début de la leçon.')
        return false
      }
      this.lesson = this.lesson ? null : new Lesson(s, role)
      this.pending = null
    } else if (key === 'diagnostic' && walker && !this.control) {
      const fault = Object.keys(stations)[Math.floor(Math.random() * 3)]
      if (!exercise(s, walker, fault)) return false
      this.repairs = s.repairs
      this.blind = true
      this.pending = null
      // Le message générique du dépannage normal nomme la pièce. Ici le témoin et le son font foi.
      s.radio.at(-1).text = 'Défaut à confirmer sur place.'
    } else if (key === 'signal' && walker && atDepot(s)) {
      if (this.control) {
        this.control = null
        delete s.handSignal
      } else {
        this.control = new GroundControl(this.session)
        this.session.notify(this.control.hint)
      }
    } else if ((key === 'guide' || key === 'trafficGuide') && role === 'driver' && !walker && !this.lesson) {
      if (!s.guide && (s.silentDrill?.active || (s.wheel && s.wheel.phase !== 'manual'))) {
        this.session.notify('Rétablissez l’interphone et reprenez les leviers avant le guidage.')
        return false
      }
      if (key === 'trafficGuide' && (s.guide || s.z < 817 || s.z > 820.5)) return false
      if (s.guide) delete s.guide
      else {
        const guide = placeGuide(s)
        if (!guide || Math.abs(s.speed) > 0.3) return false
        if (key === 'trafficGuide') {
          guide.traffic = true
          this.session.notify('Aurore va traverser. Retrouvez le regard du guide avant de repartir.')
        }
        s.guide = guide
      }
    } else return false
    return true
  }
  panel() {
    const { s, walker, role } = this.session
    if (s.workshop || s.incident) return ''
    const history = reminder(this.profile.memory, role)
    let html = history ? '<h3>' + history.name + '</h3><small>' + escape(history.text) + '</small>' : ''
    if (!this.academy) return html
    if (!walker) {
      const count = this.profile.lessons.length
      html +=
        '<h3>Instruction · ' +
        count +
        '/4</h3>' +
        button(
          'train',
          this.lesson
            ? 'Arrêter la leçon'
            : (this.profile.lessons.includes(role) ? 'Réviser · ' : 'Apprendre · ') + roles[role],
        )
      if (role === 'driver' && !this.lesson && (s.guide || placeGuide(s))) {
        html += button('guide', s.guide ? 'Libérer le guide' : 'Sortir avec un guide au sol')
        if (!s.guide && s.z >= 817 && s.z <= 820.5)
          html += button('trafficGuide', 'Guidage avec passage d’Aurore')
      }
      return html
    }
    if (this.station) html += '<section id="base-station">'
    if (this.station === 'table') {
      const t = terrainFor(s.mapId)
      const options = Object.fromEntries(t.route.map(({ label }, i) => [i, String(i + 1) + ' · ' + label]))
      html +=
        '<h3>Briefing · ' +
        escape(t.name) +
        '</h3><small>Destination et embranchements transmis au tableau de bord.</small>' +
        select(
          'destination',
          'Destination du trajet',
          { ...options, range: 'Pas de tir' },
          s.visit ?? 'range',
        ) +
        select(
          'branch',
          'Itinéraire',
          { main: 'Route principale', side: 'Voies secondaires' },
          s.branch ? 'side' : 'main',
        ) +
        button('route', 'Tracer et transmettre au pilote')
    } else if (this.station === 'radio') {
      html += '<h3>Centre radio</h3>' + button('forecast', 'Écouter le bulletin du secteur')
      if (this.lastCall)
        html += '<p>' + escape(this.lastCall) + '</p>' + button('repeat', 'Rappeler le dernier bulletin')
    } else if (this.station === 'locker') {
      html +=
        '<h3>Casier du conducteur</h3>' +
        select('number', 'Immatriculation', numbers, this.profile.number) +
        select('object', 'Effet personnel', objects, this.profile.object) +
        button('equip', 'Installer à bord')
    }
    if (this.station) html += '</section>'
    if (!this.control)
      html +=
        '<h3>Diagnostic au son</h3><small>1 choc grave · moteur. 2 claquements · chenilles. 3 parasites · radio. Voyants au casier. R contre le composant.</small>' +
        button('diagnostic', 'Déclencher une panne inconnue')
    if (atDepot(s))
      html +=
        '<h3>Guidage au sol</h3><small>Placez-vous 7 à 22 m devant le pilote. C pour le regarder. F pour avancer ou stopper.</small>' +
        button('signal', this.control ? 'Terminer le guidage' : 'Prendre le guidage')
    return html
  }
}
