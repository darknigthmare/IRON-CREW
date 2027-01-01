// Validation étendue des parcours, sans téléportation ni intervention du joueur.
// node scripts/check-crew.mjs
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { OPERATIONS } from '../src/missions.js'
import { route, blocked } from '../src/terrain.js'

function* permutations(indices = []) {
  if (indices.length) yield indices
  for (const i of route.keys()) if (!indices.includes(i)) yield* permutations([...indices, i])
}

function exercise(vehicle, operation, hz, custom) {
  const name = [vehicle, operation, custom?.task, custom?.sites.join('-')].filter(Boolean).join(' ')
  const s = createSim('mission', 'rain', { vehicle, operation, custom })
  const commands = {}
  let ticks = 0
  while (s.phase === 'playing' && ticks < s.deadline * hz + 1) {
    step(s, commands, 1 / hz)
    ticks++
    assert.ok(!blocked(s.x, s.z), name)
    const inVehicle = s.ammo + (s.carried ? 1 : 0) + (s.round ? 1 : 0)
    assert.equal(inVehicle + s.shots, 19, name)
    if (vehicle === 'belierA') assert.equal(s.crewAI.loader, undefined, name)
  }
  assert.equal(s.phase, 'won', name + ' • ' + s.objective)
  assert.equal(s.hits, s.targets.length, name)
  assert.equal(s.shots, s.hits, name)
  assert.equal(s.repairs, 1, name)
  return { name, seconds: +s.time.toFixed(2), meters: Math.round(s.distance), ticks }
}

const start = performance.now()
let ticks = 0
for (const vehicle of ['belier', 'belierA']) {
  for (const { id } of OPERATIONS) {
    const run = exercise(vehicle, id, 60)
    ticks += run.ticks
    console.log(run)
  }
  let longest,
    count = 0
  for (const sites of permutations()) {
    for (const task of ['fixed', 'moving', 'recon', 'defense']) {
      const custom = { sites, task, count: 4, minutes: 8, incident: true, returnHome: true }
      const run = exercise(vehicle, 'custom', 20, custom)
      if (!longest || run.seconds > longest.seconds) longest = run
      count++
      ticks += run.ticks
    }
  }
  console.log({ vehicle, count, longest })
}
const elapsed = performance.now() - start
console.log({
  ticks,
  milliseconds: Math.round(elapsed),
  microsecondsPerTick: +((1000 * elapsed) / ticks).toFixed(2),
})
