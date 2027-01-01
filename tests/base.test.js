import test from 'node:test'
import assert from 'node:assert/strict'
import { Base, bulletin } from '../src/base.js'
import { readProfile, saveProfile } from '../src/base-crew.js'
import { inSight } from '../src/base-guide.js'
import { stationAt, roomWalls } from '../src/base-layout.js'
import { warningPulse } from '../src/base-warning.js'
import { createSim, step } from '../src/sim.js'
import { terrainFor, MAPS } from '../src/terrain.js'
import { breakdown } from '../src/mission-flow.js'

function storage() {
  const data = new Map()
  return { getItem: (key) => data.get(key), setItem: (key, val) => data.set(key, val) }
}

function rig(role, walker, local = storage(), state = createSim('training')) {
  const notices = []
  const view = { yaw: 0, pitch: 0, optic: false }
  const session = {
    s: state,
    role,
    view,
    walker,
    notify: (message) => notices.push(message),
    get outside() {
      return !!this.walker
    },
    togglePause() {
      this.paused = true
    },
  }
  const base = new Base(session, !!walker, local)
  const neutral = () => ({ drive: 0, steer: 0, lift: 0, turn: 0, actions: [] })
  function tick(n = 1, actions = [], controls = {}) {
    for (let i = 0; i < n; i++) {
      const inputs = { [session.role]: { ...neutral(), ...controls, actions: i === 0 ? [...actions] : [] } }
      if (session.outside && session.role !== 'driver') inputs.driver = neutral()
      base.before(inputs)
      step(state, inputs, 1 / 60)
      base.after()
    }
  }
  return { s: state, session, base, tick, view, local, notices }
}
test('base · accès à pied aux deux tables sans franchir une cloison ni la caisse', () => {
  for (const map of MAPS) {
    const t = terrainFor(map.id)
    for (const [x, z] of roomWalls) assert.ok(t.blocked(x, z, 0.35))
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 100; i++) {
        const u = i / 100
        assert.ok(!t.blocked(6.1 + (3.73 * side - 6.1) * u, 812.7, 0.35))
        assert.ok(!t.blocked(3.73 * side, 812.7 + 9.1 * u, 0.35))
        assert.ok(!t.blocked((3.73 + 2.52 * u) * side, 821.8, 0.35))
      }
      assert.equal(stationAt({ x: 6 * side, z: 821.8 }), side < 0 ? 'table' : 'radio')
      assert.ok(t.blocked(7.5 * side, 821.8, 0.35))
    }
  }
})
test('base · table et rappel du bulletin météo correspondant à la route retenue', () => {
  const { s, session, base, tick } = rig('driver', { x: -6, z: 821.8 })
  assert.ok(base.command('E'))
  assert.ok(session.paused)
  assert.ok(base.panel().includes('Briefing'))
  const route = { destination: '7', branch: 'side' }
  assert.ok(base.action('route', (key) => route[key]))
  assert.equal(s.goal.label, terrainFor().route[7].label)
  assert.equal(s.visit, '7')
  assert.ok(s.branch && s.hold)
  tick(60)
  assert.equal(s.speed, 0)
  session.walker.x = 6
  assert.equal(
    base.action('route', (key) => route[key]),
    false,
  )
  assert.ok(base.action('forecast'))
  assert.ok(s.radio.at(-1).text.includes(s.goal.label))
  assert.ok(s.radio.at(-1).text.includes('temps clair'))
  s.weather = 'rain'
  assert.ok(base.action('repeat'))
  assert.ok(s.radio.at(-1).text.includes('temps clair'))
  assert.ok(bulletin(s).includes('pluie'))
  assert.ok(base.action('forecast'))
  assert.ok(s.radio.at(-1).text.includes('pluie'))
})
test('base · effets et immatriculation survivent au changement de version et ignorent les profils invalides', () => {
  const { base, local } = rig('commander', { x: 6.1, z: 812.7 })
  const values = { number: '57', object: 'journal' }
  assert.ok(base.action('equip', (key) => values[key]))
  const next = rig('driver', null, local, createSim('mission', 'clear', { vehicle: 'belierA' }))
  assert.deepEqual(next.s.personal, { number: 57, object: 'journal' })
  assert.equal(
    base.action('equip', () => '<script>'),
    false,
  )
  saveProfile(
    {
      object: '<script>',
      number: 120,
      lessons: ['driver', 'driver', 'xyz'],
      memory: { fault: 'radio', mapId: 'wrong' },
    },
    local,
  )
  assert.deepEqual(readProfile(local), { object: 'none', number: 4, lessons: ['driver'], memory: null })
  assert.equal(
    readProfile({
      getItem() {
        throw Error()
      },
    }).number,
    4,
  )
  assert.equal(saveProfile({}, {}), false)
})
test('base · le pilote perd le guide, freine puis exige un nouveau signal malgré le retour du guide', () => {
  const { s, view, tick, base, session } = rig('commander', { x: 0, z: 802 })
  view.yaw = Math.PI
  assert.ok(base.action('signal'))
  assert.ok(base.command('F'))
  tick(120)
  assert.ok(s.speed > 0 && s.speed < 2)
  assert.equal(s.handSignal, 'forward')
  session.walker.x = 14
  tick(60)
  assert.equal(s.speed, 0)
  session.walker.x = 0
  const distance = s.distance
  tick(60)
  assert.equal(s.distance, distance)
  assert.equal(s.handSignal, 'stop')
  assert.ok(base.command('F'))
  tick(600)
  assert.ok(s.distance > distance)
  assert.equal(s.speed, 0)
  assert.ok(s.z - session.walker.z > 6)
  assert.equal(inSight(s, { x: 0, z: s.z - 11 }, 0), false)
})
test('base · guide au sol en vue conducteur, arrêt en caméra arrière et fin de manœuvre', () => {
  const { s, view, base, tick } = rig('driver')
  assert.ok(base.action('guide'))
  view.optic = true
  tick(30, ['engine'], { drive: 1 })
  assert.equal(s.guide.motion, 'stop')
  assert.equal(s.speed, 0)
  view.optic = false
  tick(80, [], { drive: 1 })
  assert.equal(s.guide.motion, 'forward')
  assert.ok(s.speed <= 2.4 && s.speed > 1)
  let i = 0
  while (s.guide && i++ < 600) tick(1, [], { drive: 1 })
  assert.ok(!s.guide)
  assert.ok(s.z > 805 && s.z < 807 && s.speed < 0.1)
})
test('base · instruction aux quatre postes, avertissement unique puis validation silencieuse', () => {
  const local = storage()
  for (const role of ['driver', 'commander', 'loader', 'gunner']) {
    const { s, view, tick, base } = rig(role, null, local)
    assert.ok(base.action('train'))
    tick(1290)
    assert.equal(s.radio.filter((m) => m.text.startsWith('Rappel')).length, 1)
    if (role === 'driver') {
      tick(114, ['engine'], { drive: 1 })
      tick(130, ['brake'])
    } else if (role === 'commander') {
      tick(92, ['hatch'])
      view.optic = true
      tick()
      view.optic = false
      tick(100, ['hatch'])
      tick(10, ['order'])
      tick(10, ['order'])
    } else if (role === 'loader') {
      tick(1, ['ap'])
      tick(1, ['he'])
      tick(165, ['load'])
    } else {
      view.optic = true
      tick(25, [], { turn: 0.57 })
      tick(1, ['fire'])
    }
    assert.ok(!base.lesson, role)
    assert.ok(readProfile(local).lessons.includes(role))
    const id = s.messageId
    tick(640)
    assert.ok(!s.radio.some((m) => m.id > id && m.text.startsWith('Rappel')))
  }
  assert.equal(readProfile(local).lessons.length, 4)
})
test('base · panne inconnue, contrôle du bon composant à pied et extinction après réparation', () => {
  const { base, session, tick, s, local } = rig('driver', { x: 6.1, z: 812.7 })
  assert.ok(base.action('diagnostic'))
  assert.ok(base.blind)
  assert.ok(!base.hint().toLowerCase().includes(s.fault))
  assert.equal(warningPulse(s), 0)
  assert.equal(base.command('R'), true)
  const fault = s.fault
  tick(640)
  assert.equal(s.repair, 0)
  const point = { engine: [0, 824.6], tracks: [3, 820], radio: [0, 815.4] }[fault]
  session.walker = { x: point[0], z: point[1] }
  assert.equal(base.command('R'), false)
  tick(350, ['repair', 'service:' + fault])
  assert.equal(s.incident, false)
  assert.equal(base.blind, false)
  assert.equal(s.systems[fault], 1)
  assert.equal(warningPulse(s), -1)
  assert.equal(readProfile(local).memory, null)
})
test('base · impulsions moteur, chenilles et radio distinguables par leur cadence', () => {
  for (const [i, fault] of ['engine', 'tracks', 'radio'].entries()) {
    const s = createSim()
    breakdown(s, fault)
    const pulses = new Set()
    for (let k = 0; k < 166; k++) {
      s.time = k / 60
      const pulse = warningPulse(s)
      if (pulse >= 0) pulses.add(pulse)
    }
    assert.equal(pulses.size, i + 1)
  }
})
test('base · souvenir audio de la dernière panne réelle seulement au prochain départ, sans modifier la mécanique', () => {
  const { s, base, local } = rig('driver', null, storage(), createSim('mission', 'clear', { mapId: 'cimes' }))
  breakdown(s, 'engine')
  base.after()
  for (const time of [0, 63]) {
    const state = createSim('training')
    state.time = time
    const next = rig('driver', null, local, state)
    next.tick(900)
    const lines = state.radio.filter((m) => m.text.includes('Cimes de Sagne'))
    assert.equal(lines.length, time ? 0 : 1)
    assert.ok(!lines.some((m) => m.role === 'driver'))
    assert.equal(state.systems.engine, 1)
  }
})
