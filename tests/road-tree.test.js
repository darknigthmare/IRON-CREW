import test from 'node:test'
import assert from 'node:assert/strict'
import { aimAt, createSim, step, hint } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { readCheckpoint } from '../src/career.js'
import { encodeSnapshot, decodeSnapshot } from '../src/net.js'
import { opened, roadSites } from '../src/road-events.js'

const dt = 1 / 30
function approach(metres = 160, { mapId = 'orne', vehicle = 'belier', south = false, rank = 0 } = {}) {
  const terrain = terrainFor(mapId)
  const site = roadSites(terrain).filter((p) => p.kind === 'tree')[rank]
  const s = createSim('mission', 'clear', { operation: 'endurance', mapId, vehicle })
  const dir = south ? -1 : 1
  s.stage = s.route.findIndex((p, i) => (south ? i > 5 && p.z > site.z : p.z < site.z))
  s.goal = s.route[s.stage]
  s.z = site.z + (dir * metres) / terrain.roadScale(site.z)
  s.x = terrain.roadX(s.z)
  s.yaw = Math.atan2(terrain.roadX(s.z - 4 * dir) - s.x, 4 * dir)
  s.y = terrain.height(s.x, s.z)
  Object.assign(s, { time: 60, engine: true, speed: 8 })
  for (const t of s.targets) if (t.stage < s.stage) t.down = true
  return { s, site }
}
const outcome = (s) => Object.values(s.road.seen)[0]
function run(s, inputs, until, seconds = 120) {
  for (let t = 0; t < seconds && !until(s); t += dt) step(s, inputs(s), dt)
  assert.ok(until(s), 'État attendu non atteint • ' + JSON.stringify(s.road))
}
const once = (action, when = () => true) => {
  let done = false
  return (s) => (!done && when(s) ? ((done = true), [action]) : [])
}
const total = (s) => s.ammo + Number(!!s.round) + Number(!!s.carried)

test('Arbre · l’équipage IA s’arrête, charge un explosif, dégage et repart, dans les deux sens', () => {
  for (const mapId of ['orne', 'cimes', 'delta', 'chaine'])
    for (const south of [false, true]) {
      const { s, site } = approach(160, { mapId, south, rank: south && mapId !== 'delta' ? 1 : 0 })
      const before = total(s)
      run(s, () => ({}), outcome)
      const name = mapId + (south ? ' sud' : ' nord')
      assert.equal(outcome(s), 'cleared', name)
      assert.equal(s.shot.round, 'HE', name)
      assert.equal(total(s), before - 1, name)
      assert.equal(s.hits, 0, name)
      assert.ok(opened(s, site))
      run(
        s,
        () => ({}),
        () => s.speed > 6,
        20,
      )
    }
})

test('Arbre · le 04 A automatique a besoin de deux perforants', () => {
  const { s } = approach(160, { vehicle: 'belierA' })
  run(s, () => ({}), outcome)
  assert.equal(outcome(s), 'cleared')
  assert.equal(s.road.fired, 2)
})

test('Arbre · quatre postes humains, du choix de l’obus au passage', () => {
  const { s } = approach(100)
  s.speed = 0
  step(s, { driver: {}, gunner: {}, loader: {}, commander: {} }, dt)
  assert.match(hint(s, 'loader'), /explosif/)
  assert.match(hint(s, 'gunner'), /tronc/)
  const mark = once('mark')
  const take = once('he')
  const load = once('load', () => s.carried === 'HE')
  run(
    s,
    () => ({
      driver: { actions: [] },
      commander: { actions: mark(s) },
      loader: { actions: [...take(s), ...load(s)] },
      gunner: { actions: [] },
    }),
    () => s.round === 'HE',
  )
  assert.equal(s.road.active.marked, true)
  assert.equal(s.ammo, 18, 'le perforant extrait retourne dans la soute')
  // Le tireur vise avec ses commandes ordinaires, puis tire.
  run(
    s,
    () => {
      const { turn, lift } = aimAt(s, s.road.active)
      const ready = Math.hypot(turn, lift) < 0.004
      return {
        driver: { actions: [] },
        commander: { actions: [] },
        loader: { actions: [] },
        gunner: {
          turn: Math.max(-1, Math.min(1, turn * 20)),
          lift: Math.max(-1, Math.min(1, lift * 20)),
          actions: ready ? ['fire'] : [],
        },
      }
    },
    outcome,
  )
  assert.equal(outcome(s), 'cleared')
  assert.equal(s.shots, 1)
})

test('Arbre · poussé au pas ou percuté, avec une usure différente', () => {
  const play = (slow) => {
    const { s } = approach()
    const order = once('slow')
    run(s, () => ({ commander: { actions: slow ? order(s) : [] } }), outcome)
    return s
  }
  const gentle = play(true),
    hard = play(false)
  assert.equal(outcome(gentle), 'pushed')
  assert.equal(outcome(hard), 'worn')
  assert.ok(gentle.systems.tracks > hard.systems.tracks + 0.08)
  assert.equal(gentle.shots + hard.shots, 0)
})

test('Arbre · sans obus en réserve, le chef IA le fait pousser', () => {
  const { s } = approach()
  const needed = s.targets.filter((t) => !t.down).length
  s.ammo = Math.max(0, Math.min(2, needed) - 1)
  run(s, () => ({}), outcome)
  assert.equal(outcome(s), 'pushed')
  assert.equal(s.shots, 0)
})

test('Arbre · un tireur humain silencieux ne bloque pas la mission', () => {
  const { s } = approach()
  run(s, () => ({ gunner: { actions: [] } }), outcome, 200)
  assert.equal(outcome(s), 'pushed')
})

test('Arbre · sauvegarde et réseau pendant la visée', () => {
  const { s } = approach()
  const previous = structuredClone(s)
  run(
    s,
    () => ({}),
    () => s.road.active?.marked,
  )
  const save = readCheckpoint(JSON.parse(JSON.stringify({ s, role: 'commander' })))
  assert.deepEqual(save.s.road, s.road)
  const packet = JSON.parse(JSON.stringify(encodeSnapshot(previous, s, {})))
  assert.deepEqual(decodeSnapshot(previous, packet).road, s.road)
  run(save.s, () => ({}), outcome)
  assert.equal(outcome(save.s), 'cleared')
  const broken = structuredClone(s)
  broken.road.active.x = 'ici'
  assert.equal(readCheckpoint({ s: broken, role: 'commander' }), undefined)
})

test('Chargeur · changer d’obus rend le premier à la soute, le même obus reste refusé', () => {
  const s = createSim()
  const stock = total(s)
  step(s, { loader: { actions: ['ap'] } }, dt)
  step(s, { loader: { actions: ['load'] } }, dt)
  assert.equal(s.round, 'AP')
  assert.equal(s.loading, 0)
  const other = createSim()
  step(other, { loader: { actions: ['he'] } }, dt)
  step(other, { loader: { actions: ['load'] } }, dt)
  assert.equal(other.round, '')
  for (let i = 0; i < 90; i++) step(other, { loader: { actions: [] } }, dt)
  assert.equal(other.round, 'HE')
  assert.equal(total(other), stock)
})

test('Bruit mécanique · l’équipage IA révise une chenille usée, et ménage une chenille saine', () => {
  const play = (tracks) => {
    const terrain = terrainFor('orne')
    const { s } = approach()
    const site = roadSites(terrain).find((p) => p.kind === 'knock')
    s.stage = s.route.findIndex((p) => p.z < site.z)
    s.goal = s.route[s.stage]
    s.z = site.z + 160
    s.x = terrain.roadX(s.z)
    s.yaw = Math.atan2(terrain.roadX(s.z - 4) - s.x, 4)
    s.systems.tracks = tracks
    run(s, () => ({}), outcome, 200)
    return s
  }
  const worn = play(0.85)
  assert.equal(outcome(worn), 'repaired')
  assert.ok(worn.systems.tracks > 0.99)
  assert.equal(outcome(play(0.99)), 'eased')
})

test('Réserve · regarnie au retour sur la Chaîne seulement', async () => {
  const { emptied } = await import('../src/road-events.js')
  const look = (mapId, last) => {
    const s = createSim('mission', 'clear', { mapId, operation: 'endurance' })
    s.road.seen = { '0n': 'taken' }
    s.stage = last ? s.route.length - 1 : 1
    return emptied(s, { id: 0 })
  }
  assert.equal(look('chaine', false), true)
  assert.equal(look('chaine', true), false)
  assert.equal(look('orne', true), true)
})
