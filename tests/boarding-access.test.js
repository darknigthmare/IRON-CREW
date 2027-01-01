import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createSim, step } from '../src/sim.js'
import { rolesFor } from '../src/crew-roles.js'
import { seats } from '../src/seats.js'
import { accessLocked, approachPath, crossingTime, stepAccess } from '../src/access.js'
import { transfer, moveWalkers, tickPlatoon, startPlatoon } from '../src/crew-world.js'
import { createTank } from '../src/tank.js'
import { boardingPose, boardingDuration } from '../src/boarding.js'
import { seatMotion } from '../src/access-rig.js'
import { PROFILES } from '../src/crew-profiles.js'
import { boardingContacts } from '../src/boarding-contacts.js'

const neutral = () => ({ actions: [] })
const room = () => ({ state: { ...createSim('training', 'clear'), walkers: {} }, crew: new Map() })
const point = (o) => o.getWorldPosition(new T.Vector3())
function fixture(t) {
  const brushes = new Proxy({}, { get: () => () => brushes })
  const original = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  t.after(() => (original ? (globalThis.document = original) : delete globalThis.document))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(73, 16 / 9, 0.022, 2400)
  const tank = createTank(scene, { low: true })
  const draw = (s, role = 'outside', view = {}) => {
    tank.update(s, role, { yaw: 0, pitch: 0, ...view }, 1 / 60, camera)
    camera.updateMatrixWorld(true)
  }
  return { draw, scene, camera, root: tank.root }
}

test('Sangle • ouverture, effort, retenue à mi-course, sauvegarde et verrouillage des quatre trappes', () => {
  for (const role of rolesFor()) {
    let s = createSim('training')
    const tick = (hold, n = 1) => {
      for (let i = 0; i < n; i++)
        step(s, { driver: neutral(), [role]: { actions: hold ? ['strap'] : [] } }, 1 / 60)
    }
    const lid = () => (role === 'commander' ? s.hatch : s.access.lids[role])
    tick(true)
    tick(false, 60)
    assert.equal(lid(), 1)
    tick(true, 58)
    tick(false, 15)
    const middle = lid()
    assert.ok(middle > 0.35 && middle < 0.6, role + ' ' + middle)
    s = JSON.parse(JSON.stringify(s))
    tick(false, 100)
    assert.equal(lid(), middle)
    tick(true, 110)
    tick(false, 40)
    assert.equal(lid(), 0)
    assert.equal(s.access.grips[role], 0)
    assert.equal(accessLocked(s), false)
  }
})

test('Marchepieds • attente de la confirmation du dernier équipier et refus en marche', () => {
  const s = createSim('training')
  s.engine = true
  const tick = (a, b, n = 1) => {
    for (let i = 0; i < n; i++)
      step(
        s,
        {
          driver: { drive: 1, actions: a && i === 0 ? ['foldStep'] : [] },
          loader: { actions: b && i === 0 ? ['foldStep'] : [] },
        },
        1 / 60,
      )
  }
  tick(true, true, 64)
  assert.equal(s.speed, 0)
  assert.equal(s.access.steps.loader, 1)
  tick(true, false, 64)
  assert.equal(s.speed, 0)
  assert.equal(s.access.steps.driver, 0)
  tick(false, true, 64)
  assert.ok(s.speed > 0.5)
  assert.ok(s.radio.some((m) => m.text.startsWith('Dernier marchepied')))
  tick(true, true)
  assert.equal(accessLocked(s), false)
})

test('Coopération • deux accès sur un talus, marche et changement de poste inhibés pendant le passage', () => {
  const A = room(),
    B = room(),
    match = { A, B }
  startPlatoon(match)
  const s = A.state
  Object.assign(s, { pitch: 0.12, roll: 0.08, yaw: 0.61 })
  const protocol = (exit) => {
    const roles = ['commander', 'gunner']
    for (const role of roles) {
      assert.equal(transfer(s, role, exit, true), undefined)
      assert.match(transfer(s, role, !exit, true), /trappe/)
    }
    const snapshot = structuredClone(s.walkers)
    const t = s.time
    if (exit)
      assert.ok(
        Math.hypot(snapshot.commander.x - snapshot.gunner.x, snapshot.commander.z - snapshot.gunner.z) > 1,
      )
    for (let i = 0; i < 580; i++) {
      const inputs = { driver: neutral(), commander: neutral(), gunner: neutral() }
      if (i < 130) {
        for (const role of roles)
          inputs[role] = { actions: ['repair'], walk: { drive: 1, steer: 1, yaw: 0.8 } }
      }
      moveWalkers(s, inputs, 1 / 60)
      tickPlatoon(match, inputs, { driver: neutral() }, 1 / 60)
      if (i === 90) {
        assert.ok(accessLocked(s))
        assert.deepEqual(s.walkers, snapshot)
        for (const role of roles) {
          const c = B.state.platoon.other.access.crossings[role]
          assert.equal(c.start, t)
          assert.deepEqual(crossingTime(c, s.time), crossingTime(s.access.crossings[role], s.time))
        }
      }
    }
    assert.equal(accessLocked(s), false)
  }
  protocol(true)
  protocol(false)
  assert.deepEqual(s.walkers, {})
  for (const [x, z] of [
    [-3.1, 0],
    [0.5, -4],
    [0.6, 4],
  ]) {
    const path = approachPath({ x: 0, z: 0, yaw: 0 }, 'gunner', { x, z })
    for (let i = 1; i < path.length; i++) {
      for (let f = 0; f <= 1; f += 0.1)
        assert.ok(
          Math.abs(T.MathUtils.lerp(path[i - 1][0], path[i][0], f)) > 2 ||
            Math.abs(T.MathUtils.lerp(path[i - 1][1], path[i][1], f)) > 3.7,
        )
    }
  }
})

test('Inertie • réponse au freinage, à la pente et au cahot avec gants et semelles en appui', (t) => {
  const { draw, root } = fixture(t),
    s = createSim()
  s.speed = 8
  stepAccess(s, {}, 1 / 60)
  s.speed = 0
  s.roll = 0.18
  s.pitch = 0.05
  s.y += 0.12
  stepAccess(s, {}, 1 / 60)
  const load = seatMotion(s, 'driver')
  assert.ok(load.roll < 0 && load.bounce < 0 && load.pitch < 0)
  draw(s, 'driver')
  const station = root.getObjectByName('driver')
  const boot = station.getObjectByName('Botte droite'),
    hand = station.getObjectByName('Gant gauche')
  const torso = station.getObjectByName('crew-driver').children[0]
  const at = [point(boot), point(hand), point(torso)]
  delete s.bodyLoad
  draw(s, 'driver')
  assert.ok(at[0].distanceTo(point(boot)) < 1e-8 && at[1].distanceTo(point(hand)) < 1e-8)
  assert.ok(at[2].distanceTo(point(torso)) > 0.01)
  s.access = { grips: { driver: 1 }, lids: { driver: 0.43 } }
  draw(s, 'driver')
  assert.ok(point(hand).distanceTo(point(station.getObjectByName('Poignée driver'))) < 1e-6)
})

test('Vue subjective • quatre caméras continues au franchissement, gants visibles sur les verrous et pose finale aux yeux', (t) => {
  const { draw, root, camera } = fixture(t),
    s = createSim()
  // Passage sur la marche du glacis puis genoux au bord avant de la trappe.
  draw(s, 'outside', { boarding: 331 / 60, diagnose: 'driver' })
  assert.ok(root.userData.contacts.every((h) => h.depth < 10 && h.part !== 'Glacis'))
  draw(s, 'outside', { boarding: 536 / 60, diagnose: 'driver' })
  assert.deepEqual(root.userData.contacts, [])
  for (const role of rolesFor()) {
    const before = new T.Vector3(),
      q = new T.Quaternion()
    let count = 0
    for (let i = 0; i <= Math.ceil(boardingDuration * 20); i++) {
      const time = i / 20
      draw(s, 'outside', { boarding: time, boardEyes: role })
      if (i > 0) {
        assert.ok(before.distanceTo(camera.position) < 0.18, role + ' ' + time)
        assert.ok(q.angleTo(camera.quaternion) < 0.23, role + ' ' + time)
      }
      before.copy(camera.position)
      q.copy(camera.quaternion)
      const pose = boardingPose(role, time)
      if (pose.handle.bolt && pose.handle.weight === 1) {
        const actor = root.getObjectByName('À pied · ' + PROFILES[role].name)
        const hand = actor.getObjectByName(pose.handle.side > 0 ? 'Gant droit' : 'Gant gauche')
        const view = point(hand).project(camera)
        assert.ok(Math.abs(view.x) < 1 && Math.abs(view.y) < 1 && Math.abs(view.z) < 1, role + ' ' + time)
        count++
      }
    }
    assert.ok(count >= 4)
    assert.ok(camera.position.clone().sub(root.position).distanceTo(seats[role]) < 0.025)
  }
})

test('Contrôle • profondeur connue sur un triangle, désignation du membre et repère mobile', () => {
  const root = new T.Group()
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1))
  mesh.userData.contactPart = 'Plaque témoin'
  root.add(mesh)
  const actor = { samples: () => [{ limb: 'Tibia gauche', point: new T.Vector3(0, 0, 0.03), r: 0.057 }] }
  const hit = boardingContacts(root, actor)
  assert.equal(hit.length, 1)
  assert.equal(hit[0].depth, 27)
  assert.equal(hit[0].limb, 'Tibia gauche')
  assert.equal(hit[0].part, 'Plaque témoin')
  mesh.position.z = -0.12
  assert.deepEqual(boardingContacts(root, actor), [])
})

test('Descente simultanée • les équipiers restent raccordés aux sièges de la tourelle et au terrain', (t) => {
  const { draw, root, camera } = fixture(t),
    s = room().state
  Object.assign(s, { pitch: 0.06, roll: -0.08, turret: 0.49, yaw: 0.55, hatch: 1, hatchOpen: true })
  const station = {}
  for (const seat of ['gunner', 'commander']) {
    draw(s, seat)
    station[seat] = camera.position.clone()
  }
  for (const seat of ['gunner', 'commander']) assert.equal(transfer(s, seat, true, true), undefined)
  const before = camera.position.clone()
  for (let i = 0; i < 550; i++) {
    s.time = i / 60
    const active = s.access.crossings.commander
    if (s.time >= active.duration) break
    draw(s, 'outside', { accessRole: 'commander', vacant: 'commander' })
    assert.ok(camera.position.distanceTo(before) < 0.21, 'saut à ' + s.time)
    before.copy(camera.position)
    if (i === 0) assert.ok(camera.position.distanceTo(station.commander) < 0.04)
    if (i === 12 || i === 120) {
      for (const seat of ['gunner', 'commander']) {
        assert.ok(root.getObjectByName('À pied · ' + PROFILES[seat].name).visible)
        assert.ok(!root.getObjectByName(seat).getObjectByName('crew-' + seat).visible)
      }
    }
  }
  const w = s.walkers.commander
  assert.ok(Math.hypot(w.x - camera.position.x, w.z - camera.position.z) < 0.17)
})
