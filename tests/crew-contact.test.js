import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { boardingPose, boardingDuration, createWalker, parkAngle } from '../src/boarding.js'
import { forge } from '../src/forge.js'
import { PROFILES } from '../src/crew-profiles.js'
import { seats } from '../src/seats.js'
import { servicePose } from '../src/service-pose.js'

function setup(t) {
  const brushes = new Proxy({}, { get: () => () => brushes })
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  t.after(() => delete globalThis.document)
  const f = forge({ low: true }),
    scene = new T.Scene()
  return (role) => {
    const actor = createWalker(f, scene, role)
    f.finish()
    return actor
  }
}
const position = (o) => o.getWorldPosition(new T.Vector3())
function update(actor, t, p) {
  actor.root.position.set(p.x, p.y ?? 0, p.z)
  actor.root.rotation.y = p.yaw
  actor.update(t, p)
  actor.root.updateMatrixWorld()
}

test('Prise de trappe • fermeture progressive avant rotation, casque dans le puits, arrivée aux manettes', (t) => {
  const walker = setup(t)
  for (const role of Object.keys(PROFILES)) {
    const actor = walker(role),
      root = actor.root
    const hands = ['Gant gauche', 'Gant droit'].map((n) => root.getObjectByName(n))
    const head = root.getObjectByName('Casque')
    const shoes = ['Botte gauche', 'Botte droite'].map((n) => root.getObjectByName(n))
    let samples = 0,
      passed = 0,
      fingers = false,
      locked = false
    const [cx, cz] = {
      driver: [-0.45, -2.445],
      gunner: [0.748, -0.78],
      loader: [-0.748, -0.78],
      commander: [0.23, 0.767],
    }[role]
    for (let frame = 4 * 120; frame <= boardingDuration * 120; frame++) {
      const time = frame / 120,
        pose = boardingPose(role, time),
        { handle } = pose
      update(actor, time, pose)
      if (handle.weight === 1) {
        const hand = hands[Number(handle.side > 0)]
        const free = hands[Number(handle.side < 0)]
        assert.ok(
          position(free).distanceTo(root.localToWorld(handle.support.clone())) < 0.001,
          role + ' appui à ' + time,
        )
        assert.ok(position(hand).distanceTo(handle.bar) < 0.001, role + ' poignée à ' + time)
        const weights = hand.children.find((o) => o.morphTargetInfluences?.length === 6).morphTargetInfluences
        if (new Set(weights.slice(1)).size >= 4) fingers = true
        if (handle.bolt > 0 && handle.bolt < 1) {
          assert.ok(weights.every((w) => Math.abs(w) < 1e-6))
          assert.equal(pose.lid, 0)
          locked = true
        }
        samples++
      }
      const pt = position(head)
      if (pose.lower > 0.2 && Math.abs(pt.y - (pose.y + pose.rim)) < 0.19) {
        assert.ok(Math.abs(pt.z - cz) + 0.17 < 0.35, role + ' casque en profondeur')
        assert.ok(Math.abs(pt.x - cx) + 0.14 < 0.36, role + ' casque en largeur')
        assert.ok(head.rotation.x < -0.09)
        passed++
      }
      if (role === 'driver' && pose.lower < 0.97) {
        const p = pt.applyAxisAngle(new T.Vector3(0, 1, 0), -parkAngle(time))
        if (p.z < -2.25) assert.ok(Math.hypot(p.x, p.y - 2.23) > 0.35)
      }
      if (pose.lower === 1) break
    }
    assert.ok(samples > 55 && passed > 10 && locked && fingers, role)
    const chief = role === 'commander'
    for (const [j, g] of hands.entries()) {
      const k = j ? 1 : -1
      const p = position(g).sub(seats[role])
      const control = new T.Vector3(
        k * (chief ? 0.258 : role === 'driver' ? 0.385 : 0.284),
        -(chief ? 0.238 : 0.225),
        -(chief ? 0.271 : 0.384),
      )
      assert.ok(p.distanceTo(control) < 0.001)
      if (role === 'driver')
        assert.ok(
          position(shoes[j])
            .sub(seats[role])
            .distanceTo(new T.Vector3(k * 0.14, -0.931, -0.712)) < 0.001,
        )
    }
  }
})

test('Atelier • la douille tourne sur la fixation, sans dérive du poignet ni de la main en appui', (t) => {
  const walker = setup(t)
  for (const role of Object.keys(PROFILES)) {
    const actor = walker(role)
    const tool = actor.root.getObjectByName('Clé à cliquet'),
      left = actor.root.getObjectByName('Gant gauche'),
      right = actor.root.getObjectByName('Gant droit')
    for (const [key, x, z] of [
      ['tracks', 3, 0],
      ['tracks', -3, 1],
      ['engine', 0, 4],
      ['radio', 0, -4],
    ]) {
      const hull = { x: 0, y: 0, z: 0, yaw: 0 }
      const w = { x, z, yaw: 0 }
      let fixed
      for (let i = 0; i < 60; i++) {
        const pose = servicePose(hull, w, key, 0.35 + i / 200, () => 0)
        update(actor, i / 40, pose)
        const head = position(tool)
        if (!fixed) fixed = head
        assert.ok(head.distanceTo(fixed) < 0.001)
        assert.ok(
          position(right).distanceTo(tool.localToWorld(new T.Vector3(0, -0.165, 0))) < 0.001,
          role + ' ' + key + ' clé',
        )
        const { x, y, z } = pose.service.support
        assert.ok(
          position(left).distanceTo(actor.root.localToWorld(new T.Vector3(x, y, z))) < 0.001,
          role + ' ' + key + ' appui',
        )
      }
      const end = servicePose(hull, w, key, 1, () => 0)
      assert.equal(end.x, x)
      assert.equal(end.z, z)
      assert.equal(end.tool, null)
    }
  }
})
