// Rythme des longues liaisons. Mesure le temps de roulage sans halte ni imprévu,
// équipage IA et pluie. node scripts/check-rhythm.mjs [orne|cimes|delta|chaine ...]
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'

// Budgets de la bible, en secondes, voies secondaires comprises.
const BUDGET = { traversee: 150, endurance: 270, chaine: 320 }
const maps = process.argv.slice(2)
for (const mapId of maps.length ? maps : ['orne', 'cimes', 'delta', 'chaine'])
  for (const operation of mapId === 'chaine' ? ['endurance'] : ['traversee', 'endurance'])
    for (const branch of [false, true]) {
      const s = createSim('mission', 'rain', { mapId, operation, branch })
      let last = 0,
        longest = 0,
        arrived = false,
        event = null
      while (s.phase === 'playing') {
        step(s, {}, 1 / 30)
        const active = s.road.active?.key ?? null
        if (s.arrived === arrived && active === event) continue
        longest = Math.max(longest, s.time - last)
        last = s.time
        arrived = s.arrived
        event = active
      }
      const name = [mapId, operation, branch ? 'voies secondaires' : 'route principale'].join(' · ')
      assert.equal(s.phase, 'won', name)
      console.log(name, {
        minutes: +(s.time / 60).toFixed(1),
        imprevus: Object.keys(s.road.seen).length,
        sansDecision: Math.round(longest) + ' s',
      })
      const limit = BUDGET[mapId] ?? BUDGET[operation]
      assert.ok(
        longest <= limit,
        name + ' • ' + Math.round(longest) + ' s sans décision, budget ' + limit + ' s',
      )
    }
