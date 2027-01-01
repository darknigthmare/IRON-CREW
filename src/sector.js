import { MAPS, terrainFor } from './terrain.js'
import { OPERATIONS, routeMetres } from './missions.js'
import { completed, sectorLog } from './career.js'

// Photographies de reconnaissance prises dans le moteur WebGL du jeu.
const shots = {
  orne: new URL('./textures/orne.webp', import.meta.url).href,
  cimes: new URL('./textures/cimes.webp', import.meta.url).href,
  delta: new URL('./textures/delta.webp', import.meta.url).href,
}
export const mapCanvas = `<div class="mapSheet">
  <canvas class="map" role="img" width="640" height="732" title="Touchez la carte pour agrandir une zone"></canvas>
  <div class="scales" role="group" aria-label="Échelle de la carte">
    <button type="button" data-scale="sector">Secteur · 8 km</button>
    <button type="button" data-scale="local">Proximité · 2 km</button>
  </div></div>`
export function sectorPicker(mapId, log) {
  return `<div class="sectors" role="group" aria-label="Carte">${MAPS.map(
    ({ id, name, subtitle }) =>
      `<button data-act="sector:${id}" aria-pressed="${mapId === id}" title="${name} · ${subtitle}"><img alt="" src="${shots[id]}"><span>${name}</span>${log ? `<b>${completed(sectorLog(log, id))}/${OPERATIONS.length}</b>` : ''}</button>`,
  ).join('')}</div>`
}
export function forkControl(mapId, stops, branch, locked = false) {
  const t = terrainFor(mapId)
  if (!stops.some((p) => p.z <= t.branch.end)) return ''
  const via = stops.some((p) => p.z < t.route[3].z) ? 'Voies secondaires' : t.branch.name
  const label = branch ? via : 'Route principale'
  const other = branch ? 'Route principale' : via
  const distance = (bis) => Math.round(routeMetres(stops, mapId, bis)).toLocaleString('fr-FR')
  const metres = distance(branch)
  if (locked) return `<small>${label} · ${metres} m</small>`
  const alternative = distance(!branch)
  return `<button class="fork" data-act="branch" aria-label="Changer d’itinéraire vers ${other}" aria-pressed="${!!branch}">
    <span>${label}<small>${metres} m</small></span><i aria-hidden="true">⇄</i><span>${other}<small>${alternative} m</small></span></button>`
}
export function mapPanel({ mapId, branch, join, mode, stops, rescue }) {
  const t = terrainFor(mapId)
  return `<aside class="atlas">
  ${join ? '' : sectorPicker(mapId)}
  <div class="atlas-caption">${t.subtitle} · ${(t.bounds.maxX - t.bounds.minX) ** 2 / 1e6} km²<button data-act="foldMap" aria-expanded="false">Voir la carte</button></div>
  ${mode === 'training' ? '' : forkControl(mapId, stops, branch, join || rescue)}
  ${mapCanvas}</aside>`
}
