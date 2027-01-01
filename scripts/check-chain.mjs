// Parcours continu à 20 Hz. Mesure CPU uniquement, sans pilote WebGL.
import assert from 'node:assert/strict'
import { cpus } from 'node:os'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { groundGrid } from '../src/ground-grid.js'
const terrain = terrainFor('chaine')
const report = { cpu: cpus()[0].model, node: process.version, hz: 20, grid: '52 × 52', route: [] }
for (const branch of [false, true]) {
  const s = createSim('mission', 'rain', { mapId: 'chaine', operation: 'endurance', branch })
  const { grid, update } = groundGrid(terrain, true)
  const point = { position: s },
    times = []
  let at = 0,
    maxInterval = 0,
    decisions = 0,
    collisions = 0,
    maxStep = 0
  while (s.phase === 'playing' && s.time < 8101) {
    const stage = s.stage,
      fork = s.navFork,
      y = s.y
    step(s, {}, 0.05)
    if (terrain.blocked(s.x, s.z)) collisions++
    maxStep = Math.max(maxStep, Math.abs(s.y - y))
    if (s.navFork !== fork || stage !== s.stage || s.phase !== 'playing') {
      maxInterval = Math.max(maxInterval, s.time - at)
      at = s.time
      if (s.navFork !== fork) decisions++
    }
    const t = performance.now()
    if (update(point) === undefined) continue
    times.push(performance.now() - t)
    const pos = grid.attributes.position,
      index = Math.floor(pos.count / 2)
    assert.ok(Math.abs(pos.getY(index) - terrain.height(pos.getX(index), pos.getZ(index))) < 0.0001)
  }
  grid.dispose()
  assert.equal(s.phase, 'won')
  assert.equal(collisions, 0)
  assert.equal(decisions, 22)
  times.sort((a, b) => a - b)
  const pct = (q) => Number(times[Math.ceil(q * times.length) - 1].toFixed(3))
  report.route.push({
    branch,
    metres: Math.round(s.distance),
    seconds: Math.round(s.time),
    decisions,
    maxGapSeconds: Math.ceil(maxInterval),
    collisions,
    maxRisePerTickM: +maxStep.toFixed(5),
    rebuilds: times.length,
    cpuMs: {
      p50: pct(0.5),
      p95: pct(0.95),
      p99: pct(0.99),
      max: pct(1),
      over50ms: times.filter((t) => t > 50).length,
    },
  })
}
console.log(JSON.stringify(report, null, 2))
