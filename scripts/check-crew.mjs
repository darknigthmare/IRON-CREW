// Validation étendue des parcours, sans téléportation ni intervention du joueur.
// node scripts/check-crew.mjs [--branch] [--academy|--campaign] [orne|cimes|delta ...]
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { OPERATIONS } from '../src/missions.js'
import { MAPS, isMapId, terrainFor } from '../src/terrain.js'
const branch = process.argv.includes('--branch')

// Par défaut, contrôle ciblé sur les missions d’académie et les nouveaux
// secteurs, dont un aller-retour via les deux haltes les plus éloignées.
// --academy rejoue les 64 séquences de l'éditeur 0.6, --campaign les seules opérations.
const samples = [[0], [2, 0, 3, 1], [4, 5, 6, 7], [7, 0, 6, 1]]
function* permutations(route, indices = []) {
  if (indices.length) yield indices
  for (const i of route.keys()) if (!indices.includes(i)) yield* permutations(route, [...indices, i])
}

function exercise(mapId, vehicle, operation, hz, custom) {
  const { blocked, height, onRoad } = terrainFor(mapId)
  const name = [mapId, vehicle, operation, custom?.task, custom?.sites.join('-')].filter(Boolean).join(' ')
  const s = createSim('mission', 'rain', { mapId, vehicle, operation, custom, branch })
  const commands = {}
  let ticks = 0
  while (s.phase === 'playing' && ticks < s.deadline * hz + 1) {
    step(s, commands, 1 / hz)
    ticks++
    assert.ok(!blocked(s.x, s.z), name)
    assert.ok(onRoad(s.x, s.z), name)
    assert.equal(s.y, height(s.x, s.z), name)
    const inVehicle = s.ammo + (s.carried ? 1 : 0) + (s.round ? 1 : 0)
    assert.equal(inVehicle + s.shots, 19 + (s.resupplied ?? 0) + (s.road?.rounds ?? 0), name)
    if (vehicle === 'belierA') assert.equal(s.crewAI.loader, undefined, name)
  }
  const location = s.goal.label + ' • ' + Math.round(s.x) + ', ' + Math.round(s.z)
  assert.equal(s.phase, 'won', name + ' • ' + location + ' • ' + s.objective)
  assert.equal(s.hits, s.targets.length, name)
  assert.equal(s.shots, s.hits + (s.road?.fired ?? 0), name)
  assert.equal(s.repairs, operation === 'traversee' && branch ? 0 : 1, name)
  if (operation === 'escorte') {
    assert.equal(s.deliveries, 2, name)
    assert.equal(s.breaks, 0, name)
    assert.equal(s.truckLanes, branch ? 7 : 0, name)
    assert.ok(s.truckGap < 56 && s.truckSpeed < 0.6, name)
  }
  if (operation === 'endurance') {
    assert.equal(s.resupplied, 8, name)
    assert.equal(s.hits, 24, name)
    assert.equal(s.weather, 'dusk', name)
  }
  return { name, seconds: +s.time.toFixed(2), meters: Math.round(s.distance), ticks }
}

const start = performance.now()
let ticks = 0,
  campaignRuns = 0,
  editorRuns = 0
const academy = process.argv.includes('--academy')
const campaign = process.argv.includes('--campaign')
const filters = process.argv
  .slice(2)
  .filter((value) => !['--branch', '--academy', '--campaign'].includes(value))
const ids = filters.length ? filters : MAPS.map(({ id }) => id)
for (const mapId of ids) {
  assert.ok(isMapId(mapId), 'Carte inconnue ' + mapId)
  const { route } = terrainFor(mapId)
  for (const vehicle of ['belier', 'belierA']) {
    for (const { id } of OPERATIONS) {
      const run = exercise(mapId, vehicle, id, 60)
      ticks += run.ticks
      campaignRuns++
      console.log(run)
    }
    if (campaign) continue
    let longest,
      count = 0
    for (const sites of academy ? permutations(route.slice(0, 4)) : samples) {
      for (const task of ['fixed', 'moving', 'recon', 'defense']) {
        const custom = { sites, task, count: 4, minutes: 8, incident: true, returnHome: true }
        const run = exercise(mapId, vehicle, 'custom', 20, custom)
        if (!longest || run.seconds > longest.seconds) longest = run
        count++
        editorRuns++
        ticks += run.ticks
      }
    }
    console.log({ mapId, branch, vehicle, count, longest })
  }
}
const elapsed = performance.now() - start
console.log({
  branch,
  campaignRuns,
  editorRuns,
  ticks,
  milliseconds: Math.round(elapsed),
  microsecondsPerTick: +((1000 * elapsed) / ticks).toFixed(2),
})
