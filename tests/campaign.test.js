import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step, aimAt, ROLES, rolesFor, LIFT_RATE, TURN_RATE } from '../src/sim.js'
import { DEFAULT_CUSTOM, getRoute, validateCustom } from '../src/missions.js'
import { roadX, blocked, height } from '../src/terrain.js'

const dt = 1 / 30
const tap = (...actions) => ({ actions })
const axis = (n) => Math.max(-1, Math.min(1, n))

// Commandes ordinaires, sans modifier la position du véhicule, la minuterie,
// l'état des objectifs ou les stocks. Le retour sud demande un demi-tour.
function control(s, role) {
  if (role === 'driver') {
    if (s.arrived || Math.hypot(s.goal.x - s.x, s.goal.z - s.z) < 20) return tap('brake')
    if (!s.engine) return tap('engine')
    const ahead = Math.sign(s.goal.z - s.z) * 18
    const bearing = Math.atan2(roadX(s.z + ahead) - s.x, -ahead)
    const error = Math.atan2(Math.sin(bearing - s.yaw), Math.cos(bearing - s.yaw))
    return { steer: axis(error * 3), drive: Math.abs(error) > 1 ? 0 : 0.74 }
  }
  if (role === 'commander') {
    if (!s.time || s.hold) return tap('order')
    if (!s.arrived) return tap()
    if (s.goal.task === 'recon' && !s.scanned) {
      if (!s.hatchOpen) return tap('hatch')
      if (s.scan < 1) return tap()
    }
    return s.marked < 0 ? tap('mark') : tap()
  }
  if (role === 'loader') {
    if (!s.carried && s.ammo) return tap('he')
    return !s.round && !s.loading ? tap('load') : tap()
  }
  const target = s.targets[s.marked]
  if (!target) return tap()
  const { turn, lift } = aimAt(s, target)
  if (Math.hypot(turn, lift) < 0.008 && s.round) return tap('fire')
  return { turn: axis(turn / dt / TURN_RATE), lift: axis(lift / dt / LIFT_RATE) }
}

function play(s, seats = [], bypass = false) {
  const count = new Set()
  const waves = new Set()
  while (s.phase === 'playing') {
    const input = Object.fromEntries(seats.map((r) => [r, control(s, r)]))
    if (s.incident && !s.repair) {
      if (s.canBypass && bypass) input.commander = tap('mark')
      else input[seats[0] ?? 'driver'] = tap('repair')
    }
    step(s, input, dt)
    count.add(s.stage)
    if (s.defenseEnd) waves.add(s.stage + '-' + s.wave)
    assert.ok(!blocked(s.x, s.z))
    assert.ok(s.time < s.deadline)
  }
  assert.equal(s.phase, 'won', JSON.stringify(s))
  assert.equal(count.size, s.route.length)
  assert.equal(s.hits, s.targets.length)
  assert.ok(s.targets.every((t) => t.down))
  assert.equal(waves.size, s.route.filter((g) => g.task === 'defense').length * 2)
  return s
}

for (const operation of ['echo', 'bastion']) {
  for (const seats of [...ROLES.map((r) => [r]), ROLES]) {
    test(operation + ' • ' + seats.join(' + '), () => {
      const s = play(createSim('mission', 'rain', { operation, livery: 'ardoise' }), seats)
      assert.equal(s.livery, 'ardoise')
      assert.equal(s.repairs, 1)
      if (operation === 'echo') {
        assert.equal(s.reports, 3)
        assert.equal(s.hits, 8)
        assert.ok(s.distance > 3150)
        assert.equal(s.goal.task, 'return')
      } else {
        assert.equal(s.decision, 'repair')
        assert.equal(s.hits, 11)
        assert.ok(s.rescued && s.distance > 1640)
      }
    })
  }
}

test('Bastion • le choix du chef réduit durablement la mobilité', () => {
  const start = () => createSim('mission', 'dusk', { operation: 'bastion' })
  const degraded = play(start(), ['commander'], true)
  const repaired = play(start(), ['commander'])
  assert.equal(degraded.decision, 'bypass')
  assert.equal(degraded.repairs, 0)
  assert.ok(degraded.systems.tracks < 0.5)
  assert.ok(degraded.time > repaired.time + 20)
})

test('Relais • la reconnaissance exige une trappe ouverte et un appel radio', () => {
  const s = createSim('mission', 'clear', { operation: 'echo' })
  step(s, { commander: tap('order') }, dt)
  for (let i = 0; i < 60 / dt && !s.arrived; i++) step(s, { commander: tap() }, dt)
  assert.ok(s.arrived)
  for (let i = 0; i < 6 / dt; i++) step(s, { commander: tap('mark') }, dt)
  assert.equal(s.scan, 0)
  step(s, { commander: tap('hatch') }, dt)
  for (let i = 0; i < 5 / dt; i++) step(s, { commander: tap() }, dt)
  assert.equal(s.scan, 1)
  assert.equal(s.reports, 0)
  step(s, { commander: tap('mark') }, dt)
  assert.equal(s.reports, 1)
})

test('Défense • vague mobile et échec local, sans réinitialisation en quittant le secteur', () => {
  const custom = { ...DEFAULT_CUSTOM, sites: [0], task: 'defense', incident: false }
  const s = createSim('mission', 'clear', { operation: 'custom', custom })
  assert.ok(s.targets.every((t) => !t.active))
  for (let i = 0; i < 60 / dt && !s.wave; i++) step(s, { gunner: {} }, dt)
  const limit = s.defenseEnd,
    before = s.targets[0].x
  assert.ok(s.targets[0].active && !s.targets.at(-1).active)
  for (let i = 0; i < 4 / dt; i++) step(s, { gunner: {}, driver: { drive: 1 } }, dt)
  assert.notEqual(s.targets[0].x, before)
  for (let i = 0; i < 80 / dt; i++) step(s, { gunner: {}, driver: { drive: 1 } }, dt)
  assert.equal(s.phase, 'lost')
  assert.equal(s.defenseEnd, limit)
  assert.ok(s.time < s.deadline)
  assert.match(s.outcome, /Défense/)
})

test('Éditeur • schéma, refus des entrées invalides et copie sans alias', () => {
  for (const field of [
    { sites: [] },
    { sites: [1, 1] },
    { sites: [8] },
    { sites: [0, 1, 2, 3, 4] },
    { sites: [0.3] },
    { task: 'autre' },
    { count: 5 },
    { minutes: 11 },
    { incident: 'oui' },
    { returnHome: 1 },
  ]) {
    const custom = { ...DEFAULT_CUSTOM, ...field }
    assert.equal(validateCustom(custom), null)
    assert.throws(() => createSim('mission', 'clear', { operation: 'custom', custom }), RangeError)
  }
  const custom = { ...DEFAULT_CUSTOM, sites: [2, 0, 3], x: 100 }
  const copy = validateCustom(custom)
  custom.sites.pop()
  assert.equal(copy.x, undefined)
  assert.deepEqual(copy.sites, [2, 0, 3])
  assert.equal(getRoute('custom', copy).length, 4)
})

for (const task of ['fixed', 'moving', 'defense', 'recon']) {
  test('Éditeur • ' + task + ' sur quatre sites, ordre inversé et retour obligatoire', () => {
    const custom = { ...DEFAULT_CUSTOM, task, sites: [2, 0, 3, 1], count: 4, minutes: 8 }
    const s = play(createSim('mission', 'rain', { operation: 'custom', custom }))
    assert.equal(s.deadline, 480)
    assert.equal(s.hits, 16)
    assert.ok(s.distance > 4800)
    assert.equal(s.repairs, 1)
    assert.equal(s.reports, task === 'recon' ? 4 : 0)
  })
}

test('Le tireur IA garde ses munitions derrière un obstacle et reprend après le changement de pilote', () => {
  const custom = {
    ...DEFAULT_CUSTOM,
    task: 'fixed',
    sites: [0],
    incident: false,
    count: 4,
    returnHome: false,
  }
  const s = createSim('mission', 'clear', { operation: 'custom', custom })
  s.x = s.goal.x - 9
  s.z = s.goal.z + 18
  s.y = height(s.x, s.z)
  for (let i = 0; i < 8 / dt; i++) step(s, { driver: {} }, dt)
  assert.ok(s.obstructed)
  assert.equal(s.shots, 0)
  for (let i = 0; i < 40 / dt && s.phase === 'playing'; i++) step(s, {}, dt)
  assert.equal(s.phase, 'won')
  assert.equal(s.shots, 4)
  assert.ok(s.distance > 0)
})

test('Atelier • contrôler à l’arrêt et restaurer les chenilles après un trajet hors piste', () => {
  const s = createSim('training', 'rain')
  s.x = 350
  s.y = height(s.x, s.z)
  step(s, { driver: tap('engine') }, dt)
  for (let i = 0; i < 25 / dt; i++) step(s, { driver: { drive: 1 } }, dt)
  assert.ok(s.systems.tracks < 0.95)
  step(s, { driver: tap('repair') }, dt)
  assert.equal(s.incident, false)
  for (let i = 0; i < 2 / dt; i++) step(s, { driver: tap('brake') }, dt)
  step(s, { driver: tap('repair') }, dt)
  assert.equal(s.fault, 'tracks')
  const resumed = JSON.parse(JSON.stringify(s))
  for (let i = 0; i < 6 / dt; i++) step(resumed, { driver: {} }, dt)
  assert.equal(resumed.incident, false)
  assert.equal(resumed.systems.tracks, 1)
  assert.equal(resumed.repairs, 1)
})

test('Bélier 04 A • sélection du tireur, cycle verrouillé et sauvegarde intermédiaire', () => {
  const manual = createSim()
  assert.equal(manual.vehicle, 'belier')
  assert.deepEqual(rolesFor(), ROLES)
  assert.deepEqual(rolesFor('belierA'), ['driver', 'gunner', 'commander'])
  assert.throws(() => createSim('mission', 'clear', { vehicle: 'inconnu' }), RangeError)
  step(manual, { gunner: tap('he', 'fire') }, dt)
  step(manual, { gunner: tap('he') }, dt)
  assert.equal(manual.carried, 'AP')

  const s = createSim('mission', 'clear', { vehicle: 'belierA' })
  step(s, { gunner: tap('he'), loader: tap('ap', 'load') }, dt)
  assert.equal(s.round, 'AP')
  assert.equal(s.nextRound, 'HE')
  assert.equal(s.carried, '')
  step(s, { gunner: tap('fire') }, dt)
  assert.equal(s.shot.round, 'AP')
  assert.equal(s.carried, 'HE')
  assert.equal(s.ammo, 17)
  assert.ok(s.loading > 0)
  step(s, { gunner: tap('ap', 'fire') }, dt)
  assert.equal(s.shots, 1)
  assert.equal(s.nextRound, 'AP')
  assert.equal(s.carried, 'HE')
  const resumed = JSON.parse(JSON.stringify(s))
  for (let i = 2; i < 54; i++) step(resumed, {}, dt)
  assert.equal(resumed.round, 'HE')
  assert.equal(resumed.loading, 0)
  step(resumed, { gunner: tap('fire') }, dt)
  assert.equal(resumed.shot.round, 'HE')
  assert.equal(resumed.carried, 'AP')
  assert.equal(resumed.ammo, 16)
})

for (const operation of ['iris', 'echo', 'bastion', 'custom']) {
  test('Bélier 04 A • mission à trois postes • ' + operation, () => {
    const s = play(createSim('mission', 'rain', { operation, vehicle: 'belierA' }), rolesFor('belierA'))
    assert.equal(s.shots, s.hits)
    assert.equal(s.ammo, 18 - s.shots)
    assert.equal(
      s.radio.some((m) => m.role === 'loader'),
      false,
    )
  })
}
