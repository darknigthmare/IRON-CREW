import { terrainFor } from './terrain.js'
import { say } from './mission-flow.js'

// Le guide et le conducteur doivent se voir tous les deux. La vue du pilote part de
// l'avant de la caisse. Les panneaux et les cloisons de l'atelier occultent les bras.
export function inSight(s, walker, yaw) {
  const x = walker.x - s.x,
    z = walker.z - s.z
  const forward = x * Math.sin(s.yaw) - z * Math.cos(s.yaw)
  const lateral = x * Math.cos(s.yaw) + z * Math.sin(s.yaw)
  const range = Math.hypot(x, z)
  if (forward < 6.4 || range > 22 || Math.abs(lateral) > (forward - 2.6) * 0.66) return false
  if ((-x * Math.sin(yaw) + z * Math.cos(yaw)) / range < 0.72) return false
  const terrain = terrainFor(s.mapId)
  for (let m = 3; m < range; m += 0.18) {
    const u = m / range
    if (terrain.blocked(s.x + x * u, s.z + z * u, 0.09)) return false
  }
  return true
}

export function atDepot(s) {
  return Math.abs(s.x) < 4 && s.z > 791 && s.z < 830
}

export function placeGuide(s) {
  if (!atDepot(s) || s.z < 810 || Math.abs(s.x) > 2.6 || Math.cos(s.yaw) < 0.84) return null
  const terrain = terrainFor(s.mapId)
  const x = s.x > 0 ? -1.35 : 1.35,
    z = 799
  if (terrain.blocked(x, z, 0.4)) return null
  return { x, z, y: terrain.height(x, z), yaw: Math.atan2(s.x - x, z - s.z), motion: 'stop', stride: 0 }
}

// Pilotage à pied. La perte de contact exige un nouvel ordre explicite.
// Le char roule au pas, puis freine sans reprendre l'itinéraire quand le guide quitte son poste.
export class GroundControl {
  constructor(session) {
    this.session = session
    this.moving = false
    session.s.hold = true
  }
  get visible() {
    const { s, walker, view } = this.session
    return walker && inSight(s, walker, view.yaw)
  }
  order(go) {
    const { s } = this.session
    if (go && !this.visible) {
      this.session.notify('Placez-vous face au pilote, dans l’axe, à 7–22 m du centre du char.')
      return
    }
    this.moving = go
    say(s, 'driver', go ? 'Signal reçu. J’avance au pas.' : 'Halte. J’attends un nouveau signal.')
  }
  drive(input) {
    const { s } = this.session
    if (this.moving && !this.visible) this.order(false)
    const actions = [...input.actions]
    if (this.moving && !s.engine) actions.push('engine')
    if (!this.moving) actions.push('brake')
    s.handSignal = this.moving ? 'forward' : 'stop'
    return { ...input, drive: this.moving ? 0.09 : 0, steer: 0, actions }
  }
  get hint() {
    if (!this.visible) return 'Guidage · placez-vous 7 à 22 m devant le char et regardez le pilote avec C.'
    return this.moving
      ? 'Pilote en marche · F pour faire signe de stopper.'
      : 'Contact visuel · F pour faire avancer le pilote au pas.'
  }
}

export function directDriver(session, input) {
  const { s, view } = session
  const guide = s.guide
  const x = guide.x - s.x,
    z = guide.z - s.z
  guide.yaw = Math.atan2(-x, z)
  const offset = Math.atan2(x, -z) - s.yaw - view.yaw
  const aligned = Math.cos(offset) > 0.8 && Math.cos(s.yaw) > 0.87 && Math.abs(view.pitch ?? 0) < 0.58
  const visible = aligned && !view.optic && inSight(s, guide, guide.yaw)
  const steer = Math.atan2(-s.x, 6) - Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw))
  const stop = s.z <= 806.5 || !visible || s.speed > 2.65
  guide.motion = stop ? 'stop' : Math.abs(steer) < 0.06 ? 'forward' : steer > 0 ? 'right' : 'left'
  if (stop) {
    input.actions.push('brake')
    input.drive = 0
    input.steer = 0
    // Si une correction excessive a écarté le guide du pare-brise, rendre
    // la main après le freinage pour permettre au joueur de se réaligner.
    if (
      !visible &&
      !view.optic &&
      Math.abs(view.yaw) < 0.06 &&
      Math.abs(view.pitch ?? 0) < 0.42 &&
      Math.abs(s.speed) < 0.08
    ) {
      delete s.guide
      session.notify('Guide hors champ. Manœuvre suspendue, réalignez le char.')
    }
  } else {
    input.drive = Math.max(0, Math.min(input.drive, 0.138))
    input.steer *= 0.36
  }
  if (s.z <= 806.5 && Math.abs(s.speed) < 0.08) {
    delete s.guide
    say(s, 'driver', 'Manœuvre terminée. Passage dégagé.')
    session.notify('Sortie du hangar réussie. Commandes libérées.')
  }
}
