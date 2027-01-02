import test from 'node:test'
import assert from 'node:assert/strict'
import { aimAt, createSim, hint, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { readCheckpoint } from '../src/career.js'
import { encodeSnapshot, decodeSnapshot } from '../src/net.js'
import { roadside, roadSites } from '../src/road-events.js'
import { watchPosts } from '../src/watch-posts.js'

const dt = 1 / 30
const maps = ['orne', 'cimes', 'delta', 'chaine']
function place(z, south, { metres = 160, mapId = 'orne', vehicle = 'belier' } = {}) {
  const terrain = terrainFor(mapId)
  const s = createSim('mission', 'clear', { operation: 'endurance', mapId, vehicle })
  const dir = south ? -1 : 1
  s.stage = s.route.findIndex((p, i) => (south ? i > 5 && p.z > z : p.z < z))
  s.goal = s.route[s.stage]
  s.z = z + (dir * metres) / terrain.roadScale(z)
  s.x = terrain.roadX(s.z)
  s.yaw = Math.atan2(terrain.roadX(s.z - 4 * dir) - s.x, 4 * dir)
  s.y = terrain.height(s.x, s.z)
  Object.assign(s, { time: 60, engine: true, speed: 8 })
  for (const t of s.targets) if (t.stage < s.stage) t.down = true
  return s
}
const site = (kind, mapId = 'orne') => roadSites(terrainFor(mapId)).find((p) => p.kind === kind)
function run(s, inputs, until, seconds = 120) {
  for (let t = 0; t < seconds && !until(s); t += dt) step(s, inputs(s), dt)
  assert.ok(until(s), 'État attendu non atteint • ' + JSON.stringify(s.road))
}
const outcome = (s) => Object.values(s.road.seen)[0]
const none = () => ({})
const once = (action, when = () => true) => {
  let done = false
  return (s) => (!done && when(s) ? ((done = true), [action]) : [])
}

test('Troupeau · deux prés secs, hors des arbres, deux par carte au plus', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    const herds = roadSites(t).filter((p) => p.kind === 'herd')
    assert.ok(herds.length >= 1 && herds.length <= 2, id)
    for (const h of herds)
      for (const bis of [false, true])
        for (const side of [-17, 17]) {
          const p = roadside(t, h, bis, 0, side)
          assert.ok(!t.blocked(p.x, p.z, 1) && !t.onRoad(p.x, p.z), id)
        }
  }
})

test('Troupeau · ignoré à l’aller, l’équipage IA le laisse passer au retour', () => {
  for (const mapId of maps) {
    const { z } = site('herd', mapId)
    const out = place(z, false, { mapId })
    run(out, none, (s) => s.z < z - 60)
    assert.ok(!Object.keys(out.road.seen).some((k) => k.startsWith(site('herd', mapId).id + 'n')))
    const s = place(z, true, { mapId })
    let stopped = 0
    run(s, () => ((stopped += Math.abs(s.speed) < 0.5 ? dt : 0), {}), outcome)
    assert.equal(outcome(s), 'waited', mapId)
    assert.ok(stopped > 8 && stopped < 12, mapId + ' ' + stopped)
    run(s, none, () => s.speed > 6, 20)
  }
})

test('Troupeau · foncer le disperse, l’ordre de halte du chef suffit à l’éviter', () => {
  const { z } = site('herd')
  const fast = place(z, true)
  run(fast, () => ({ commander: { actions: [] } }), outcome)
  assert.equal(outcome(fast), 'scattered')
  const calm = place(z, true)
  const halt = once('order', (s) => !!s.road.active)
  const go = once('order', (s) => !!outcome(s))
  run(
    calm,
    (s) => ({ commander: { actions: [...halt(s), ...go(s)] } }),
    (s) => outcome(s) && s.speed > 6,
  )
  assert.equal(outcome(calm), 'waited')
})

test('Ornières · le chargeur humain arrime, sinon la soute se dérange jusqu’au prochain arrêt', () => {
  const { z } = site('rut')
  const cross = (act) => {
    const s = place(z, false)
    s.round = 'AP'
    run(s, () => ({ commander: { actions: [] }, loader: { actions: act(s) } }), outcome)
    return s
  }
  const stowed = cross(once('load', (s) => s.road.active?.kind === 'rut'))
  assert.equal(outcome(stowed), 'worn')
  assert.ok(!stowed.road.loose)

  const s = cross(() => [])
  assert.equal(s.road.loose, true)
  const time = () => {
    s.round = ''
    s.carried = 'AP'
    s.loading = 0.001
    let t = 0
    while (s.loading) {
      step(s, { driver: { actions: ['brake'] }, loader: { actions: [] } }, dt)
      t += dt
    }
    return t
  }
  const slow = time()
  run(
    s,
    () => ({ driver: { actions: ['brake'] }, loader: { actions: [] } }),
    () => Math.abs(s.speed) < 0.1,
  )
  step(s, { driver: { actions: ['brake'] }, loader: { actions: ['load'] } }, dt)
  assert.equal(s.road.loose, false)
  assert.ok(slow > 1.8 * time())
})

test('Ornières · le chargeur IA arrime seul, la touche charge encore normalement', () => {
  const s = place(site('rut').z, false)
  run(s, () => ({ commander: { actions: [] } }), outcome)
  assert.equal(outcome(s), 'worn')
  assert.ok(!s.road.loose)
  const e = place(site('rut').z, false)
  e.round = ''
  run(
    e,
    () => ({ loader: { actions: [] } }),
    () => e.road.active?.kind === 'rut',
  )
  step(e, { loader: { actions: ['ap'] } }, dt)
  step(e, { loader: { actions: ['load'] } }, dt)
  assert.ok(e.loading > 0)
})

test('Veille · fanions visibles, hors des routes et des haltes', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    const posts = watchPosts(t)
    assert.ok(posts.length >= 4, id)
    for (const p of posts) {
      assert.ok(!t.onRoad(p.x, p.z) && !t.blocked(p.x, p.z, 1), id)
      assert.ok(
        t.route.every((stop) => Math.abs(stop.z - p.at) >= 220),
        id,
      )
    }
  }
})

test('Veille · le tireur IA relève le fanion en roulant, sans tirer ni ralentir', () => {
  for (const mapId of maps) {
    const post = watchPosts(terrainFor(mapId))[0]
    const s = place(post.at, false, { mapId, metres: 150 })
    s.round = 'AP'
    s.targets.forEach((t) => (t.down = true))
    let slowest = 99
    run(
      s,
      () => ((slowest = Math.min(slowest, s.speed)), {}),
      () => s.road.spotted,
    )
    assert.deepEqual(Object.values(s.road.spotted), ['seen'], mapId)
    assert.equal(s.shots, 0)
    assert.ok(slowest > 4, mapId + ' ' + slowest)
  }
})

test('Veille · un tireur humain doit viser, puis l’annonce désigne le bon imprévu', () => {
  const t = terrainFor('orne')
  const post = watchPosts(t)[0]
  const idle = place(post.at, false, { metres: 150 })
  run(
    idle,
    () => ({ gunner: { actions: [] } }),
    () => idle.road.spotted,
  )
  assert.deepEqual(Object.values(idle.road.spotted), ['missed'])

  const s = place(post.at, false, { metres: 150 })
  let seen = ''
  run(
    s,
    () => {
      const w = s.road.watch
      if (!w) return { gunner: { actions: [] } }
      seen = hint(s, 'gunner')
      const { turn, lift } = aimAt(s, w)
      const axis = (v) => Math.max(-1, Math.min(1, v * 12))
      return { gunner: { turn: axis(turn), lift: axis(lift), actions: [] } }
    },
    () => s.road.spotted,
  )
  assert.match(seen, /Fanion/)
  assert.deepEqual(Object.values(s.road.spotted), ['seen'])
  const next = roadSites(t).find((p) => p.id === s.road.notice)
  assert.ok(next.z < s.z && next.kind !== 'knock')
  assert.match(s.radio.at(-1).text, /Fanion orange/)
})

test('Veille et troupeau · sauvegarde, réseau et refus des états impossibles', () => {
  const s = place(watchPosts(terrainFor('orne'))[0].at, false, { metres: 150 })
  const before = structuredClone(s)
  run(s, none, () => s.road.watch?.time > 0)
  const packet = JSON.parse(JSON.stringify(encodeSnapshot(before, s, {})))
  assert.deepEqual(decodeSnapshot(before, packet).road, s.road)
  const load = (state) => readCheckpoint(JSON.parse(JSON.stringify({ s: state, role: 'gunner' })))
  assert.deepEqual(load(s).s.road, s.road)
  const broken = (change) => {
    const copy = structuredClone(s)
    change(copy.road)
    return load(copy)
  }
  assert.equal(
    broken((r) => (r.watch.key = '99n')),
    undefined,
  )
  assert.equal(
    broken((r) => (r.spotted = { '0n': 'peut-être' })),
    undefined,
  )
  assert.equal(
    broken((r) => (r.notice = 99)),
    undefined,
  )
  const herd = site('herd').id
  assert.equal(
    broken((r) => (r.active = { key: herd + 'n', site: herd, kind: 'herd', time: 1, panic: false })),
    undefined,
  )
  // Une sauvegarde 0.15 ne connaît ni veille ni arrimage.
  assert.ok(broken((r) => ['watch', 'spotted', 'notice', 'loose'].forEach((k) => delete r[k])))
})
