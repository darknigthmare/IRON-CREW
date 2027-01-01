import { currentLine } from './crew-briefing.js'
// Mensurations des personnages fictifs. L’origine des vues est l’axe des yeux.
export const PROFILES = {
  driver: { name: 'Malik Fall', height: 1.81, eyes: 1.7, phase: 1.1 },
  gunner: { name: 'Lina Tran', height: 1.64, eyes: 1.53, phase: 2.4 },
  loader: { name: 'Jules Perrin', height: 1.75, eyes: 1.64, phase: 3.3 },
  commander: { name: 'Éric Vallet', height: 1.73, eyes: 1.62, phase: 0.4 },
}

const ramp = (t) => Math.min(1, Math.max(0, t))

// L'horloge de jeu pilote aussi le replay. Aucun état de pose à resynchroniser.
export function gaze(s, role, steer = 0) {
  const phase = PROFILES[role].phase
  const t = s.time
  const assignment = s.crewAI?.[role]
  const attention = ramp((t - (assignment?.since ?? 0)) * 3)
  const task = assignment?.task
  const wave = Math.sin(t * 0.72 + phase)
  let yaw = wave * 0.073,
    tilt = -0.06
  switch (task) {
    case 'scan':
      yaw = Math.sin(t * 1.25) * 0.87
      tilt = 0.05
      break
    case 'observe':
      yaw = wave * (role === 'commander' ? 0.64 : 0.21)
      break
    case 'brake':
    case 'drive':
    case 'detour':
      yaw = -steer * 1.42
      tilt = task === 'brake' ? -0.22 : 0
      break
    case 'load':
    case 'carry':
      yaw = -0.66
      tilt = -0.46
      break
    case 'track':
      yaw = 0
      tilt = 0
      break
    case 'repair':
    case 'assist':
      yaw = role === 'loader' ? -0.64 : 0.35
      tilt = -0.5
      break
    case 'blocked':
      yaw = wave * 0.43
      break
    case 'radio':
      tilt = -0.21
      break
  }
  if (role === 'commander' && s.scoutLook?.until > t && assignment) {
    const mix = ramp((s.scoutLook.until - t) * 3) * ramp((2.8 - s.scoutLook.until + t) * 3)
    yaw += (-s.scoutLook.yaw - yaw) * mix
    tilt += (s.scoutLook.pitch - tilt) * mix
  }
  const from = assignment?.from
  const p = attention * attention * (3 - 2 * attention)
  return {
    yaw: (from?.yaw ?? 0) * (1 - p) + yaw * p,
    tilt: (from?.tilt ?? 0) * (1 - p) + tilt * p,
  }
}

export function posture(s, role, steer = 0) {
  const phase = PROFILES[role].phase
  const t = s.time
  const { yaw, tilt } = gaze(s, role, steer)
  const speech = currentLine(s)
  const age = speech && t - speech.time
  const speaking = speech?.role === role && age >= 0 && age < Math.min(3, speech.text.length * 0.053)
  const wave = Math.sin(t * 0.72 + phase)
  const cycle = (t + phase) % (3.3 + phase * 0.32)
  const blink = ramp(1 - Math.abs(cycle - 0.08) * 12.5)
  const breathing = Math.sin(t * (s.incident ? 2.3 : 1.41) + phase)
  return {
    yaw,
    pitch: tilt + 0.018 * breathing + (speaking ? 0.033 * Math.sin(t * 8) : 0) + 0.09 * s.recoil,
    blink,
    breathing,
    mouth: speaking ? 0.16 + 0.28 * Math.abs(Math.sin(age * 14) * Math.cos(age * 7)) : 0,
    roll: -0.16 * steer + 0.012 * wave,
  }
}
