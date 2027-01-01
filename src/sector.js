import { MAPS, terrainFor } from './terrain.js'
import { routeMetres } from './missions.js'
import { completed, sectorLog } from './career.js'

// Photographies de reconnaissance prises dans le moteur WebGL du jeu.
const shots = {
  orne: new URL('./textures/orne.webp', import.meta.url).href,
  cimes: new URL('./textures/cimes.webp', import.meta.url).href,
  delta: new URL('./textures/delta.webp', import.meta.url).href,
}
export const mapCanvas = '<canvas class="map" role="img" width="640" height="732"></canvas>'
export function sectorPicker(mapId, log) {
  return `<div class="sectors" role="group" aria-label="Carte">${MAPS.map(
    ({ id, name, subtitle }) =>
      `<button data-act="sector:${id}" aria-pressed="${mapId === id}" title="${name} · ${subtitle}"><img alt="" src="${shots[id]}"><span>${name}</span>${log ? `<b>${completed(sectorLog(log, id))}/3</b>` : ''}</button>`,
  ).join('')}</div>`
}
export function forkControl(mapId, stops, branch, locked = false) {
  const t = terrainFor(mapId)
  if (!stops.some((p) => p.z <= t.branch.end)) return ''
  const label = branch ? t.branch.name : 'Route principale'
  const other = branch ? 'Route principale' : t.branch.name
  const metres = Math.round(routeMetres(stops, mapId, branch))
  if (locked) return `<small>${label} · ${metres} m</small>`
  const alternative = Math.round(routeMetres(stops, mapId, !branch))
  return `<button class="fork" data-act="branch" aria-label="Changer d’itinéraire vers ${other}" aria-pressed="${!!branch}">
    <span>${label}<small>${metres} m</small></span><i aria-hidden="true">⇄</i><span>${other}<small>${alternative} m</small></span></button>`
}
export function mapPanel({ mapId, branch, join, mode, stops }) {
  const t = terrainFor(mapId)
  return `<aside class="atlas">
  ${join ? '' : sectorPicker(mapId)}
  <div class="atlas-caption">${t.subtitle} · 4 km²<button data-act="foldMap" aria-expanded="false">Voir la carte</button></div>
  ${mode === 'training' ? '' : forkControl(mapId, stops, branch, join)}
  ${mapCanvas}</aside>`
}
