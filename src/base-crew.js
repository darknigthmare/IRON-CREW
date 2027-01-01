import { say } from './mission-flow.js'
import { PROFILES } from './crew-profiles.js'
import { terrainFor, isMapId } from './terrain.js'

const storageKey = 'iron04.base-v1'
export const objects = { none: 'Sans objet', journal: 'Carnet de route', photo: 'Photo du lac' }
export const roles = { driver: 'Conducteur', commander: 'Chef de char', gunner: 'Tireur', loader: 'Chargeur' }
const advice = {
  engine: 'Le moteur nous a lâchés. Je propose un contrôle à l’arrière avant de partir.',
  tracks: 'Une chenille avait cédé. On vérifie les patins des deux côtés avant de démarrer ?',
  radio: 'On avait perdu la liaison. Je propose un essai du poste radio, à l’avant.',
}

export function readProfile(storage) {
  let data
  try {
    data = JSON.parse((storage ?? globalThis.localStorage)?.getItem(storageKey))
  } catch {}
  const memory = data?.memory
  return {
    number: Number.isInteger(data?.number) && data.number > 0 && data.number < 100 ? data.number : 4,
    object: typeof data?.object === 'string' && Object.hasOwn(objects, data.object) ? data.object : 'none',
    lessons: Object.keys(roles).filter((role) => Array.isArray(data?.lessons) && data.lessons.includes(role)),
    memory:
      typeof memory?.mapId === 'string' &&
      typeof memory?.fault === 'string' &&
      Object.hasOwn(advice, memory.fault) &&
      isMapId(memory.mapId)
        ? { fault: memory.fault, mapId: memory.mapId, announced: memory.announced === true }
        : null,
  }
}
export function saveProfile(profile, storage) {
  try {
    ;(storage ?? globalThis.localStorage).setItem(storageKey, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

// Le personnage disponible prend la parole. Un équipier ne s'attribue jamais le poste du joueur.
export function reminder(memory, player) {
  if (!memory) return null
  const { fault, mapId } = memory
  const preferred = fault === 'radio' ? 'commander' : 'driver'
  const role = preferred !== player ? preferred : 'gunner'
  return {
    role,
    name: PROFILES[role].name,
    text: 'Je me souviens du secteur ' + terrainFor(mapId).name + '. ' + advice[fault],
  }
}

// Chaque critère se mesure après step(). Un appui refusé par la simulation ne valide pas la tâche.
const tutorials = {
  driver: [
    ['Mettez le contact avec F.', (s) => s.engine],
    [
      'Avancez de 5 m avec Z ou ↑.',
      (s, view, input, start) => input.drive > 0 && s.distance - start.distance >= 5,
    ],
    [
      'Serrez le frein avec Espace et immobilisez le char.',
      (s, view, input, start) => start.braking && Math.abs(s.speed) < 0.08,
    ],
  ],
  gunner: [
    ['Passez à la lunette avec V.', (s, view) => view.optic],
    [
      'Déplacez le réticule avec la souris ou les flèches.',
      (s, view, input, start) =>
        view.optic &&
        Math.abs(Math.sin(s.turret - start.turret)) + Math.abs(s.elevation - start.elevation) > 0.015,
    ],
    [
      'Attendez le chargement, puis tirez avec Espace.',
      (s, view, input, start) => s.shots > start.shots && input.actions.includes('fire'),
    ],
  ],
  commander: [
    ['Ouvrez l’écoutille avec F.', (s) => s.hatchOpen && s.hatch > 0.85],
    ['Sortez les jumelles avec V.', (s, view) => view.optic],
    [
      'Rangez les jumelles avec V, puis refermez avec F.',
      (s, view) => !view.optic && !s.hatchOpen && s.hatch < 0.15,
    ],
    ['Donnez l’ordre de départ avec O.', (s, view, input) => !s.hold && input.actions.includes('order')],
    ['Ordonnez la halte avec O.', (s, view, input) => s.hold && input.actions.includes('order')],
  ],
  loader: [
    ['Prenez un obus AP avec A.', (s, view, input) => s.carried === 'AP' && input.actions.includes('ap')],
    ['Changez pour un HE avec D.', (s, view, input) => s.carried === 'HE' && input.actions.includes('he')],
    ['Engagez la munition avec Espace et attendez la fermeture.', (s) => s.round === 'HE' && !s.loading],
  ],
}

export class Lesson {
  constructor(s, role) {
    this.role = role
    this.index = 0
    this.since = s.time
    this.steps = tutorials[role]
    if (role === 'commander') s.hold = true
    // Au banc de l'académie, les munitions sont illimitées. Départ culasse vide.
    if (role === 'loader') {
      s.round = ''
      s.carried = ''
      s.loading = 0
    }
    this.start = {
      distance: s.distance,
      shots: s.shots,
      turret: s.turret,
      elevation: s.elevation,
      braking: false,
    }
    say(s, 'radio', this.text)
  }
  get text() {
    return 'Instruction ' + (this.index + 1) + '/' + this.steps.length + ' · ' + this.steps[this.index][0]
  }
  tick(s, view, input) {
    if (this.role === 'driver' && this.index === 2 && input.actions.includes('brake'))
      this.start.braking = true
    if (this.steps[this.index][1](s, view, input, this.start)) {
      this.index++
      this.since = s.time
      this.reminded = false
      if (this.index === this.steps.length) {
        say(s, 'radio', roles[this.role] + ' · exercice réussi.')
        return true
      }
      say(s, 'radio', this.text)
    } else if (!this.reminded && s.time - this.since >= 10) {
      say(s, 'radio', 'Rappel · ' + this.steps[this.index][0])
      this.reminded = true
    }
    return false
  }
}
