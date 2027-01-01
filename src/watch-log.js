import { Recorder } from './recorder.js'
import { encodeSnapshot, decodeSnapshot } from './net.js'

// Le journal garde six séquences automatiques et quatre repères personnels.
// Un blocage prolongé ne produit qu'un extrait, même après un tour de bande.
const alarms = [
  ['Guide masqué', (s) => s.guide?.reconfirm],
  ['Personne à proximité', (s) => s.clearance],
  ['Attente au pont', (s) => s.bridgeWait],
  ['Voie bloquée', (s) => s.passage?.choice === 'ask' || s.inspectorBlocked === 'wait' || s.obstructed],
  ['Incident mécanique', (s) => s.incident || s.truckFault],
  ['Départ suspendu', (s) => s.departure?.blocked],
  ['Interphone coupé', (s) => s.silentDrill?.active],
]
export class WatchLog {
  constructor() {
    this.manual = []
    this.automatic = []
    this.active = 0
    this.serial = 0
  }
  mark(tape, title = 'Repère manuel', manual = true) {
    if (!tape.length) return
    const entries = manual ? this.manual : this.automatic
    const entry = {
      id: ++this.serial,
      title,
      time: tape.end,
      role: tape.at(tape.length - 1).recordedRole,
      tape: tape.excerpt(manual ? 15 : 7),
    }
    entries.unshift(entry)
    if (entries.length > (manual ? 4 : 6)) entries.pop()
    return entry
  }
  observe(tape) {
    const frame = tape.at(tape.length - 1)
    if (!frame || this.previous === frame) return
    this.previous = frame
    for (const evt of this.automatic) {
      if (frame.time > evt.time && frame.time <= evt.time + 4) evt.tape.samples.push(frame)
    }
    const flags = alarms.reduce((bits, [, read], index) => (read(frame) ? bits | (1 << index) : bits), 0)
    const raised = flags & ~this.active
    if (raised && (!this.automatic.length || tape.end - this.automatic[0].time > 1.5))
      this.mark(tape, alarms.find((_, i) => raised & (1 << i))[0], false)
    this.active = flags
  }
  get all() {
    return [...this.manual, ...this.automatic].sort((a, b) => b.time - a.time)
  }
}

// Les images de peloton proviennent uniquement de la simulation serveur.
// Aucun paquet de parole, texte libre, indicatif, croquis ou jeton de reprise.
// On reconstruit le voisin depuis la seconde bande au lieu de le dupliquer.
const visible = (
  'mode mapId branch branchActive operation vehicle livery route deadline systems fault repairs ' +
  'scan weather night scoutLook time phase stage goal x z y yaw pitch roll speed distance trackLeft trackRight engine hold slow ' +
  'holdFire crewAI steering brake hatch hatchOpen aiHatch turret elevation recoil ammo round carried loading ' +
  'shots hits shot targets marked markTime arrived atStop incident repair repairer rescued access bodyLoad silentDrill cabinCall ' +
  'bridgeWait bridgePass yielding clearance suspension groundReports flood floodExercise duty sampled stakes water transportReady'
).split(' ')
const motion = 'x z yaw heading stride steps stepLength tool working motion serviceKey'.split(' ')
function select(s, keys) {
  const values = {}
  for (const key of keys) if (s[key] !== undefined) values[key] = s[key]
  return values
}
function visual(s) {
  const pose = select(s, visible)
  pose.walkers = Object.fromEntries(
    Object.entries(s.walkers ?? {}).map(([role, walker]) => [role, select(walker, motion)]),
  )
  pose.radio = []
  pose.objective = 'Extrait de peloton'
  return pose
}
export class PlatoonLog {
  constructor() {
    this.A = new Recorder(101)
    this.B = new Recorder(101)
  }
  record(match) {
    for (const team of ['A', 'B']) this[team].add(visual(match[team].state))
  }
  share() {
    if (this.A.length < 3 || this.A.end - (this.last ?? -Infinity) < 10) return null
    const frames = []
    for (let i = 0; i < this.A.length; i++) {
      frames.push(
        ['A', 'B'].map((team) => {
          const current = this[team].at(i)
          const previous = i ? this[team].at(i - 1) : null
          if (!previous) return current
          const packet = encodeSnapshot(previous, current)
          return packet.type === 'state' ? current : [packet.state, packet.targets]
        }),
      )
    }
    this.last = this.A.end
    return { type: 'platoonFilm', frames }
  }
}
export function receiveFilm(packet) {
  if (!Array.isArray(packet.frames) || packet.frames.length < 3 || packet.frames.length > 101) return
  const tapes = { A: new Recorder(), B: new Recorder() }
  const last = {}
  for (const pair of packet.frames) {
    if (!Array.isArray(pair) || pair.length !== 2) return
    for (const [i, team] of ['A', 'B'].entries()) {
      const part = pair[i]
      const prev = last[team]
      const frame =
        Array.isArray(part) && prev
          ? decodeSnapshot(prev, { type: 'patch', base: prev.time, state: part[0], targets: part[1] })
          : part
      if (!Number.isFinite(frame?.time) || !Array.isArray(frame.targets) || (prev && frame.time <= prev.time))
        return
      last[team] = frame
    }
    if (Math.abs(last.A.time - last.B.time) > 0.001 || last.A.mapId !== last.B.mapId) return
    for (const team of ['A', 'B']) {
      const other = last[team === 'A' ? 'B' : 'A']
      tapes[team].samples.push({ ...last[team], platoon: { team, other } })
    }
  }
  return tapes
}

// Les lecteurs ne transmettent que l'instant du film partagé en cours.
// La durée et les deux bornes proviennent du serveur et non du lecteur.
export function screenCue(match, room, role, msg, now) {
  const film = match.screen
  if (
    room !== match.A ||
    role !== 'commander' ||
    !film ||
    film.end !== msg.end ||
    !Number.isFinite(msg.time) ||
    msg.time < film.from ||
    msg.time > film.end ||
    ![0.25, 1, 2, 4].includes(msg.rate) ||
    typeof msg.playing !== 'boolean' ||
    now < film.next
  )
    return
  film.next = now + 45
  return { type: 'screenCue', end: film.end, time: msg.time, playing: msg.playing, rate: msg.rate }
}
