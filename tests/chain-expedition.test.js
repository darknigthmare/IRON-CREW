import { test } from 'node:test'
import assert from 'node:assert/strict'
import { terrainFor } from '../src/terrain.js'
import { createSim, step } from '../src/sim.js'
import { readCheckpoint, record, freshLog, readLog } from '../src/career.js'
import { routeMetres } from '../src/missions.js'
import { Recorder } from '../src/recorder.js'
import { clip, playback } from '../src/archive.js'

const terrain = terrainFor('chaine')
test('Chaque mètre des deux itinéraires et leurs raccords restent praticables', () => {
  const { minX, maxX, minZ, maxZ } = terrain.bounds
  assert.equal((maxX - minX) * (maxZ - minZ), 256e6)
  assert.equal(terrain.branches.length, 11)
  for (const lane of [terrain.roadX, terrain.alternateX]) {
    let y = 0
    for (let z = 820; z >= terrain.route.at(-1).z; z--) {
      const x = lane(z)
      const h = terrain.height(x, z)
      assert.ok(Math.abs(h - y) < 0.3)
      assert.equal(terrain.blocked(x, z, 2), false, 'Obstacle en ' + [x, z])
      assert.equal(terrain.onRoad(x, z), true)
      y = h
    }
  }
  for (const fork of terrain.branches) {
    for (const z of [fork.start, fork.end]) assert.ok(Math.abs(fork.xAt(z) - terrain.roadX(z)) < 0.001)
  }
})
for (const branch of [false, true])
  test('Expédition, pluie, retour au garage avec reprise · ' + (branch ? 'détours' : 'grand axe'), () => {
    let s = createSim('mission', 'rain', { operation: 'endurance', mapId: 'chaine', branch })
    const distance = routeMetres(s.route, 'chaine', branch)
    assert.equal(s.deadline, 8100)
    assert.ok(distance > 42000)
    const role = 'commander',
      log = freshLog()
    let last = 0,
      longest = 0,
      count = 0
    for (let i = 0; i < 162010 && s.phase === 'playing'; i++) {
      const stage = s.stage,
        fork = s.navFork
      step(s, {}, 0.05)
      if (stage !== s.stage || fork !== s.navFork) {
        if (fork !== s.navFork) count++
        longest = Math.max(longest, s.time - last)
        last = s.time
        if (stage !== s.stage) {
          const result = readCheckpoint(JSON.parse(JSON.stringify({ s, role })))
          assert.ok(result, 'Sauvegarde à l’étape ' + s.stage)
          s = result.s
        }
      }
    }
    assert.equal(s.phase, 'won')
    assert.ok(Math.abs(s.distance - distance) < 55)
    assert.ok(s.time > 3600)
    assert.equal(count, 22)
    assert.ok(longest < 500)
    console.log(
      'La Chaîne ·',
      Math.round(s.distance),
      'm ·',
      Math.round(s.time),
      's · intervalle maximal',
      Math.ceil(longest),
      's',
    )
    record(log, { s, role, runId: 'chain', duty: { commander: s.time } })
    const restored = readLog(log)
    assert.equal(restored.sectors.chaine.endurance.wins, 1)
    assert.equal(restored.tours.endurance, undefined)
  })
test('Index de panne sur bande circulaire, rôle et radio originaux après changement de place', () => {
  const recorder = new Recorder()
  const s = createSim()
  for (let n = 0; n < 1280; n++) {
    s.time = n / 10
    if (n === 410) {
      s.incident = true
      s.fault = 'tracks'
      s.radio.push({ text: 'Chenille déboîtée.', role: 'driver', time: s.time })
    }
    if (n === 503) s.incident = false
    recorder.add(s, n > 417 ? 'driver' : 'gunner')
  }
  const raw = structuredClone(clip({ recorder, role: 'driver' }))
  const tape = playback(raw)
  assert.ok(tape.recorder.start > 0)
  const focus = tape.archive.events[tape.archive.focus]
  assert.equal(focus.time, 41)
  assert.equal(tape.role, 'gunner')
  assert.equal(tape.recorder.pose(41).radio.at(-1).text, 'Chenille déboîtée.')
  assert.equal(tape.recorder.pose(40.9).incident, false)
  assert.equal(tape.recorder.pose(51).incident, false)
  assert.throws(() => clip({ recorder, code: 'GROUP' }))
})

test('Le maillage réutilise les sommets communs, même pendant un demi-tour en bord de chenal', async () => {
  const { groundGrid } = await import('../src/ground-grid.js')
  for (const mapId of ['chaine', 'delta']) {
    const t = terrainFor(mapId)
    let samples = 0
    const { grid, update } = groundGrid(
      {
        ...t,
        height(...args) {
          samples++
          return t.height(...args)
        },
      },
      true,
    )
    const pos = grid.attributes.position
    const camera = { position: { x: 0, z: 0 } }
    for (const [x, z] of [
      [0, 0],
      [12, 0],
      [12, 12],
      [-12, -12],
      [12, 12],
      [0, 735],
      [345, -5999],
      [345, -6011],
    ]) {
      camera.position = { x, z }
      samples = 0
      const wet = update(camera)
      if (x === 12) assert.ok(samples < pos.count)
      let water = false
      for (let i = 0; i < pos.count; i++) {
        const height = t.height(pos.getX(i), pos.getZ(i))
        if (mapId === 'delta' && height < t.waterLevel) water = true
        assert.equal(pos.getY(i), Math.fround(height))
      }
      assert.equal(water, wet)
      assert.equal(update(camera), undefined)
    }
    grid.dispose()
  }
})
