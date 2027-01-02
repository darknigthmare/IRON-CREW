import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step, hint } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { mileage } from '../src/missions.js'
import { readCheckpoint } from '../src/career.js'
import { encodeSnapshot, decodeSnapshot } from '../src/net.js'
import { roadSites, roadside, laneX, RUT_SPEED, RUT_HALF } from '../src/road-events.js'

const maps = ['orne', 'cimes', 'delta', 'chaine']
const dt = 1 / 30

// Placer le char sur la chaussée, à une distance connue au sud du repère.
function approach(kind, metres = 160, options = {}) {
  const mapId = options.mapId ?? 'orne'
  const terrain = terrainFor(mapId)
  const site = roadSites(terrain).find((p) => p.kind === kind)
  const s = createSim('mission', 'clear', { operation: 'endurance', mapId, ...options })
  s.stage = s.route.findIndex((p) => p.z < site.z)
  s.goal = s.route[s.stage]
  s.z = site.z + metres / terrain.roadScale(site.z)
  s.x = terrain.roadX(s.z)
  s.yaw = Math.atan2(terrain.roadX(s.z - 4) - s.x, 4)
  s.y = terrain.height(s.x, s.z)
  s.time = 60
  s.engine = true
  s.speed = 8
  for (const t of s.targets) if (t.stage < s.stage) t.down = true
  return { s, site, terrain }
}
function run(s, inputs, until, seconds = 120) {
  for (let t = 0; t < seconds && !until(s); t += dt)
    step(s, typeof inputs === 'function' ? inputs() : inputs, dt)
  assert.ok(until(s), 'État attendu non atteint • ' + JSON.stringify(s.road))
}
const settled = (s) => Object.keys(s.road.seen).length > 0
const outcome = (s) => Object.values(s.road.seen)[0]
const chief = () => ({ commander: { actions: [] } })

test('Repères de route · dégagés sur les deux voies, loin des haltes et des fourches', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    const sites = roadSites(t)
    assert.ok(new Set(sites.map((p) => p.kind)).size === 4, id)
    const damaged = (t.branches[3].start + t.branches[3].end) / 2
    for (const p of sites) {
      for (const stop of t.route) assert.ok(Math.abs(stop.z - p.z) >= 250, id + ' ' + p.z)
      assert.ok(Math.abs(damaged - p.z) >= 250, id + ' ' + p.z)
      for (const alternate of [false, true]) {
        const x = laneX(t, p.z, alternate)
        assert.ok(t.onRoad(x, p.z) && !t.blocked(x, p.z, 2.5))
      }
    }
  }
})

test('Repères de route · jamais plus de 1 700 m entre deux décisions au nord de l’académie', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    const marks = [...t.route.slice(3), ...roadSites(t)]
      .map((p) => mileage(t, p.z, false))
      .sort((a, b) => a - b)
    for (let i = 1; i < marks.length; i++)
      assert.ok(marks[i] - marks[i - 1] <= 1700, id + ' ' + (marks[i] - marks[i - 1]))
  }
})

test('Missions courtes, escorte et terrain d’essai sans imprévu de route', () => {
  for (const operation of ['iris', 'echo', 'bastion', 'escorte', 'custom'])
    assert.equal(createSim('mission', 'clear', { operation }).road, undefined)
  assert.equal(createSim('training').road, undefined)
})

test('Ornières · le chef décide de l’allure, la vitesse réelle décide des dégâts', () => {
  const fast = approach('rut').s
  const before = fast.systems.tracks
  run(fast, chief, settled)
  assert.equal(outcome(fast), 'worn')
  assert.ok(fast.systems.tracks < before - 0.1)

  const careful = approach('rut').s
  let first = true
  run(careful, () => ({ commander: { actions: first ? ((first = false), ['slow']) : [] } }), settled)
  assert.equal(outcome(careful), 'clean')
  assert.ok(careful.systems.tracks > before - 0.01)
})

test('Ornières · un chef IA fait ralentir le pilote IA puis rend l’allure normale', () => {
  const { s, site, terrain } = approach('rut')
  let peak = 0
  while (!settled(s)) {
    step(s, {}, dt)
    if (Math.abs(s.z - site.z) * terrain.roadScale(site.z) <= RUT_HALF) peak = Math.max(peak, s.speed)
  }
  assert.ok(peak > 0 && peak <= RUT_SPEED)
  assert.equal(outcome(s), 'clean')
  run(s, {}, () => s.speed > 7.5, 20)
})

test('Réserve · six secondes d’arrêt contre deux obus, une seule fois', () => {
  const { s, site, terrain } = approach('cache')
  s.ammo = 10
  let halted = false
  run(
    s,
    () => {
      const near = Math.abs(s.z - site.z) * terrain.roadScale(site.z) < 12
      const order = near && !halted
      if (order) halted = true
      return { commander: { actions: order ? ['order'] : [] } }
    },
    settled,
  )
  assert.equal(outcome(s), 'taken')
  assert.equal(s.road.rounds, 2)
  assert.equal(s.ammo, 12)
  run(s, chief, () => s.time > 200, 200)
  assert.equal(s.road.rounds, 2)
})

test('Réserve · dépassée sans arrêt, elle reste sur place. Le stock ne dépasse jamais dix-neuf', () => {
  const { s } = approach('cache')
  s.ammo = 10
  run(s, chief, settled)
  assert.equal(outcome(s), 'passed')
  assert.equal(s.ammo, 10)
  const full = approach('cache', 10)
  full.s.speed = 0
  full.s.hold = true
  full.s.ammo = 17
  run(full.s, chief, settled, 20)
  assert.equal(full.s.ammo + 1, 19)
  assert.equal(full.s.road.rounds, 1)
})

test('Réserve · le chef IA s’arrête seulement si les disques restants l’exigent', () => {
  const rich = approach('cache').s
  run(rich, {}, settled)
  assert.equal(outcome(rich), 'passed')
  const poor = approach('cache').s
  poor.ammo = 1
  run(poor, {}, settled)
  assert.equal(outcome(poor), 'taken')
  run(poor, {}, () => poor.speed > 7, 20)
})

test('Claquement · ignorer, ménager ou réparer donnent trois états mécaniques différents', () => {
  const ignored = approach('knock').s
  run(ignored, chief, settled)
  assert.equal(outcome(ignored), 'worn')

  const eased = approach('knock').s
  let first = true
  run(eased, () => ({ commander: { actions: first ? ((first = false), ['slow']) : [] } }), settled)
  assert.equal(outcome(eased), 'eased')
  assert.ok(eased.systems.tracks > ignored.systems.tracks + 0.08)

  const fixed = approach('knock').s
  let phase = 0
  run(
    fixed,
    () => {
      let actions = []
      if (phase === 0 && fixed.road.active) ((phase = 1), (actions = ['order']))
      else if (phase === 1 && Math.abs(fixed.speed) < 0.1) ((phase = 2), (actions = ['repair']))
      return { commander: { actions } }
    },
    settled,
  )
  assert.equal(outcome(fixed), 'repaired')
  assert.equal(fixed.repairs, 1)
  assert.ok(fixed.systems.tracks > 0.99)
})

test('Conseils et annonces · adressés au poste qui peut agir', () => {
  const { s } = approach('rut')
  run(s, chief, () => !!s.road.active)
  assert.match(hint(s, 'commander'), /ralentir/i)
  const driving = approach('rut').s
  run(
    driving,
    () => ({ driver: { drive: 0.3, actions: [] } }),
    () => !!driving.road.active,
  )
  assert.match(hint(driving, 'driver'), /25 km\/h/)
  assert.equal(driving.radio.at(-1).role, 'commander')
})

test('Sauvegarde, ancienne partie et réseau conservent les imprévus', () => {
  const { s } = approach('knock')
  const previous = structuredClone(s)
  run(s, chief, () => !!s.road.active)
  const save = readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' })))
  assert.deepEqual(save.s.road, s.road)
  const packet = JSON.parse(JSON.stringify(encodeSnapshot(previous, s, {})))
  assert.deepEqual(decodeSnapshot(previous, packet).road, s.road)
  const old = JSON.parse(JSON.stringify(s))
  delete old.road
  assert.deepEqual(readCheckpoint({ s: old, role: 'commander' }).s.road, {
    seen: {},
    active: null,
    rounds: 0,
  })
  for (const road of [
    null,
    4,
    { seen: {} },
    { seen: { a: 'x' }, active: null, rounds: 0 },
    { seen: {}, active: { key: 'zz' }, rounds: 0 },
  ])
    assert.equal(readCheckpoint({ s: { ...old, road }, role: 'commander' }), undefined)
})

test('La Traversée · à pleine allure, le chef IA anticipe le freinage avant les ornières', () => {
  for (const mapId of ['orne', 'cimes', 'delta'])
    for (const weather of ['clear', 'rain']) {
      const s = createSim('mission', weather, { operation: 'traversee', mapId })
      while (s.phase === 'playing') step(s, {}, dt)
      assert.equal(s.phase, 'won')
      assert.ok(!Object.values(s.road.seen).includes('worn'), mapId + ' ' + JSON.stringify(s.road.seen))
    }
})

test('Décor · caisses et panneaux à portée du bas-côté, hors chaussée, hors d’eau et sans obstacle', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    for (const site of roadSites(t))
      for (const alternate of [false, true])
        for (const [along, side] of [
          [0, 8.6],
          [120, 8.6],
          [-120, -8.6],
        ]) {
          const p = roadside(t, site, alternate, along, side)
          let nearest = Infinity
          for (let d = -40; d <= 40; d += 0.25)
            nearest = Math.min(nearest, Math.hypot(laneX(t, p.z + d, alternate) - p.x, d))
          assert.ok(nearest > 7 && nearest < 9, [id, site.id, along, nearest].join(' '))
          assert.ok(!t.blocked(p.x, p.z, 1.5), [id, site.id, alternate, along].join(' '))
        }
  }
})

test('Claquement · une chenille déjà très usée ne se répare pas toute seule', () => {
  const { s } = approach('knock')
  s.systems.tracks = 0.3
  run(s, chief, settled, 200)
  assert.ok(s.systems.tracks <= 0.3)
})
