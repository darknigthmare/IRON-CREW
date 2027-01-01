import { MAPS, terrainFor } from './terrain.js'

export const surveyCount = MAPS.reduce((n, m) => n + terrainFor(m.id).survey.length, 0)
export const surveyKeys = (log, mapId) => log.surveys?.[mapId] ?? []
export function surveyTotal(log) {
  let count = 0
  for (const { id } of MAPS) {
    for (const p of terrainFor(id).survey) if (surveyKeys(log, id).includes(p.kind)) count++
  }
  return count
}

// Carnet local du joueur. Les équipiers peuvent relever le même site sans
// modifier l'état partagé, la mission ni la relecture.
export class Survey {
  constructor(log, onVisit) {
    this.log = log
    this.onVisit = onVisit
  }
  update(s, walker) {
    if (s.mode !== 'training') return
    const { x, z } = walker ?? s
    const keys = surveyKeys(this.log, s.mapId)
    const close =
      (walker || Math.abs(s.speed) < 0.5) &&
      terrainFor(s.mapId).survey.find(
        (p) => !keys.includes(p.kind) && (p.x - x) ** 2 + (p.z - z) ** 2 <= 25 * 25,
      )
    if (!close || this.point !== close) {
      this.point = close
      this.arrival = s.time
      return
    }
    if (s.time - this.arrival < 3) return
    this.log.surveys ??= {}
    this.log.surveys[s.mapId] = [...keys, close.kind]
    const total = surveyTotal(this.log)
    if (total === 9 && !this.log.badges.includes('eclaireur')) this.log.badges.push('eclaireur')
    if (total === surveyCount && !this.log.badges.includes('veilleur')) this.log.badges.push('veilleur')
    this.onVisit(close.label, total)
  }
}
