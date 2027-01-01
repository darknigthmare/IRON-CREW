// Le contacteur du relais donne un, deux ou trois coups avant de revenir au repos.
// Le même code temporel pilote les voyants et le son, y compris si le film est rembobiné.
const counts = { engine: 1, tracks: 2, radio: 3 }
export function warningPulse(s) {
  if (!s.incident || s.repair || !counts[s.fault]) return -1
  const age = s.time - s.faultTime
  if (!Number.isFinite(age) || age < 0) return -1
  const cycle = Math.floor(age / 2.8)
  const phase = age - cycle * 2.8
  const tick = Math.floor(phase / 0.37)
  return tick < counts[s.fault] && phase - tick * 0.37 < 0.19 ? cycle * 3 + tick : -1
}
