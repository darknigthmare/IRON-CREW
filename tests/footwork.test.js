import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { boardingPose, boardingDuration, bendJoint, createWalker } from '../src/boarding.js'
import { approachPose, walkingFeet } from '../src/footwork.js'
import { forge } from '../src/forge.js'
import { PROFILES } from '../src/crew-profiles.js'

test('Marche et course • chaque semelle reste au même endroit pendant son appui', () => {
  for (const length of [0.62, 1.08, 1.606]) {
    const planted = [null, null]
    let contacts = 0
    for (let i = 0; i < 1000; i++) {
      const count = i / 100
      const d = length * count
      const feet = walkingFeet(d, count, length)
      feet.forEach(({ offset, height, roll }, j) => {
        if (height > 1e-10) {
          planted[j] = null
          return
        }
        const world = d - offset
        if (planted[j] !== null) assert.ok(Math.abs(world - planted[j]) < 1e-8)
        else contacts++
        planted[j] = world
        assert.ok(Math.abs(roll) < 1e-8)
      })
    }
    assert.ok(contacts >= 10)
  }
})

test('Approche du char • cinq pas, démarrage et arrivée sans déplacement brusque', () => {
  let last = approachPose(-1)
  for (let i = 0; i <= 181; i++) {
    const pose = approachPose(i / 60)
    for (const [j, foot] of pose.feet.entries()) {
      const delta = pose.stride - foot.offset - (last.stride - last.feet[j].offset)
      assert.ok(delta >= -1e-9 && delta < 0.046)
      if (!foot.height && !last.feet[j].height) assert.ok(Math.abs(delta) < 1e-9)
    }
    assert.ok(pose.feet.some((f) => f.height < 1e-9))
    last = pose
  }
  assert.equal(last.step, 5)
  assert.equal(last.stride, 2.15)
  assert.ok(last.feet.every((f) => f.offset === 0 && f.height === 0))
})

test('Bottes et bassin • les quatre équipiers gardent leurs contacts à 60 images par seconde', (t) => {
  const brushes = new Proxy({}, { get: () => () => brushes })
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  t.after(() => delete globalThis.document)
  const f = forge({ low: true })
  const scene = new T.Scene()
  for (const [role, profile] of Object.entries(PROFILES)) {
    const actor = createWalker(f, scene, role)
    f.finish()
    const scale = profile.eyes / 1.64
    const feet = ['Botte gauche', 'Botte droite'].map((n) => actor.root.getObjectByName(n))
    const last = [null, null]
    const contacts = new Set()
    for (let i = 0; i < boardingDuration * 60; i++) {
      const time = i / 60,
        pose = boardingPose(role, time)
      if (!pose.visible) break
      actor.root.position.set(pose.x, pose.y, pose.z)
      actor.root.rotation.y = pose.yaw
      actor.update(time, pose)
      actor.root.updateMatrixWorld()
      for (const [j, foot] of feet.entries()) {
        const pos = new T.Vector3().setFromMatrixPosition(foot.matrixWorld)
        const height = pose.y + pose.feet[j].height
        assert.ok(Math.abs(pos.y - 0.0635 * scale - height) < 1e-6, role + ' ' + time)
        if (last[j]) {
          assert.ok(last[j].distanceTo(pos) < 0.075, role + ' ' + time)
          if (pose.metal && height > 0 && last[j].distanceTo(pos) < 1e-8)
            contacts.add(Math.round(height * 10000))
        }
        last[j] = pos
        const axis = new T.Vector3(0, 1, 0).transformDirection(foot.getObjectByName('Tige').matrixWorld)
        const knee = pos.clone().addScaledVector(axis, 0.421 * scale)
        const hip = new T.Vector3((j ? 1 : -1) * 0.126, -0.714, 0.108).applyMatrix4(foot.parent.matrixWorld)
        assert.ok(Math.abs(knee.distanceTo(hip) - 0.455 * scale) < 1e-6)
      }
    }
    for (const y of role === 'driver' ? [4565, 9265, 14165, 18310] : [4565, 9265, 14165, 18365, 22635, 26100])
      assert.ok(contacts.has(y), role + ' barreau manqué à ' + y / 10000 + ' m')
  }
})

test('Articulations • une cible confondue avec la hanche conserve les deux longueurs', () => {
  const start = new T.Vector3(2, 0, -1),
    end = start.clone()
  const knee = bendJoint(start, end, new T.Vector3(0, -1, 0), 0.455, 0.421)
  assert.ok(Math.abs(knee.distanceTo(start) - 0.455) < 1e-8)
  assert.ok(Math.abs(knee.distanceTo(end) - 0.421) < 1e-8)
})
