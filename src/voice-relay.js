import { frameSize, voiceGain } from './voice-format.js'
import { ROLES } from './crew-roles.js'

// Le serveur relaie uniquement aux joueurs ayant activé la réception.
// Aucun enregistrement, aucune pièce jointe et aucun tampon par groupe.
export function relayVoice(match, room, sender, data, now = performance.now()) {
  if (
    room.state.silentDrill?.active ||
    room.state.micFault?.role === sender.role ||
    !sender.voice ||
    data.length !== frameSize ||
    room.state.phase !== 'playing'
  )
    return
  // Au plus 25 trames par seconde avec trois trames de tolérance au réseau.
  if (sender.nextVoice > now + 80) return
  sender.nextVoice = Math.max(sender.nextVoice || 0, now) + 40
  sender.talkUntil = now + 140
  const source = ROLES.indexOf(sender.role) + (room === match.A ? 0 : 4)
  for (const channel of match.platoon ? [match.A, match.B] : [room]) {
    if (channel.state.silentDrill?.active) continue
    for (const peer of channel.crew.values()) {
      if (!peer.voice || peer === sender || peer.ws.readyState !== 1 || peer.ws.bufferedAmount > 8192)
        continue
      const gain = voiceGain(room.state, sender.role, channel.state, peer.role)
      if (!gain) continue
      const packet = Buffer.allocUnsafe(frameSize + 2)
      packet[0] = source
      packet[1] = Math.round(gain * 255)
      packet.set(data, 2)
      peer.ws.send(packet)
    }
  }
}
