// Parole mono à bande étroite. 40 ms de PCM signé à 8 kHz, jamais de
// métadonnées ni de destination fournies par le client.
export const sampleRate = 8000
export const frameSize = 320

export function voiceGain(source, speaker, listener, role) {
  const mouth = source.walkers[speaker]
  const ear = listener.walkers[role]
  if (!mouth && !ear) return 1
  const a = mouth || source
  const b = ear || listener
  const d = Math.hypot(a.x - b.x, a.z - b.z)
  const transmission = mouth && ear ? 1 : 0.65
  return transmission * Math.max(0, Math.min(1, (24 - d) / 20))
}
