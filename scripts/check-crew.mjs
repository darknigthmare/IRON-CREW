// Validation étendue des parcours, sans téléportation ni intervention du joueur.
// node scripts/check-crew.mjs [--branch] [orne|cimes|delta ...]
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { OPERATIONS } from '../src/missions.js'
import { MAPS, isMapId, terrainFor } from '../src/terrain.js'
const branch = process.argv.includes('--branch')

function* permutations(route, indices = []) {
  if (indices.length) yield indices
  for (const i of route.keys()) if (!indices.includes(i)) yield* permutations(route, [...indices, i])
}

function exercise(mapId, vehicle, operation, hz, custom) {
  const { blocked, height } = terrainFor(mapId)
  const name = [mapId, vehicle, operation, custom?.task, custom?.sites.join('-')].filter(Boolean).join(' ')
  const s = createSim('mission', 'rain', { mapId, vehicle, operation, custom, branch })
  const commands = {}
  let ticks = 0
  while (s.phase === 'playing' && ticks < s.deadline * hz + 1) {
    step(s, commands, 1 / hz)
    ticks++
    assert.ok(!blocked(s.x, s.z), name)
    assert.equal(s.y, height(s.x, s.z), name)
    const inVehicle = s.ammo + (s.carried ? 1 : 0) + (s.round ? 1 : 0)
    assert.equal(inVehicle + s.shots, 19, name)
    if (vehicle === 'belierA') assert.equal(s.crewAI.loader, undefined, name)
  }
  const location = s.goal.label + ' • ' + Math.round(s.x) + ', ' + Math.round(s.z)
  assert.equal(s.phase, 'won', name + ' • ' + location + ' • ' + s.objective)
  assert.equal(s.hits, s.targets.length, name)
  assert.equal(s.shots, s.hits, name)
  assert.equal(s.repairs, 1, name)
  return { name, seconds: +s.time.toFixed(2), meters: Math.round(s.distance), ticks }
}

const start = performance.now()
let ticks = 0
const filters = process.argv.slice(2).filter((value) => value !== '--branch')
const ids = filters.length ? filters : MAPS.map(({ id }) => id)
for (const mapId of ids) {
  assert.ok(isMapId(mapId), 'Carte inconnue ' + mapId)
  const { route } = terrainFor(mapId)
  for (const vehicle of ['belier', 'belierA']) {
    for (const { id } of OPERATIONS) {
      const run = exercise(mapId, vehicle, id, 60)
      ticks += run.ticks
      console.log(run)
    }
    let longest,
      count = 0
    for (const sites of permutations(route)) {
      for (const task of ['fixed', 'moving', 'recon', 'defense']) {
        const custom = { sites, task, count: 4, minutes: 8, incident: true, returnHome: true }
        const run = exercise(mapId, vehicle, 'custom', 20, custom)
        if (!longest || run.seconds > longest.seconds) longest = run
        count++
        ticks += run.ticks
      }
    }
    console.log({ mapId, branch, vehicle, count, longest })
  }
}
const elapsed = performance.now() - start
console.log({
  ticks,
  milliseconds: Math.round(elapsed),
  microsecondsPerTick: +((1000 * elapsed) / ticks).toFixed(2),
})
