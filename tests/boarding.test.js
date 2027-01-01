import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { boardingPose, boardingLine, boardingDuration, bendJoint, boardCamera } from '../src/boarding.js'
import { PROFILES } from '../src/crew-profiles.js'
import { seats } from '../src/seats.js'
import { rolesFor } from '../src/crew-roles.js'
import { createSim } from '../src/sim.js'
import { createTank } from '../src/tank.js'

test('Appuis, trappes et prise de poste à 60 images par seconde', () => {
  const camera = new T.PerspectiveCamera()
  const s = createSim()
  for (const role of rolesFor()) {
    let prev = boardingPose(role, 0)
    let opening = false
    for (let i = 1; i <= Math.ceil(boardingDuration * 60); i++) {
      const t = i / 60
      const pose = boardingPose(role, t)
      assert.ok(Math.hypot(pose.x - prev.x, pose.y - prev.y) < 0.085, role + ' à ' + t)
      if (pose.lower > 0.03 && pose.lower < 0.96) {
        assert.equal(pose.lid, 1)
        opening = true
      }
      if (!prev.visible) assert.equal(pose.visible, false)
      prev = pose
      assert.notEqual(boardingLine(t, 'belierA')[1], 'loader')
      boardCamera(camera, s, t)
      assert.ok(Number.isFinite(camera.position.length()) && camera.position.y > 1)
    }
    assert.equal(opening, true)
    assert.equal(prev.lid, 0)
    assert.equal(prev.visible, false)
    assert.ok(Math.abs(prev.y + PROFILES[role].eyes - seats[role].y) < 0.00001)
    assert.ok(Math.hypot(prev.x - seats[role].x, prev.z - seats[role].z) < 0.1)
  }
})
test('Les segments du bras gardent leur longueur aux limites de leur course', () => {
  const start = new T.Vector3(),
    pole = new T.Vector3(0.2, 0.3, 0.1)
  for (const x of [0.001, 0.45, 0.83]) {
    const end = new T.Vector3(x, 0, 0)
    const elbow = bendJoint(start, end, pole, 0.309, 0.273)
    assert.ok(Math.abs(start.distanceTo(elbow) - 0.309) < 1e-6)
    assert.ok(Math.abs(elbow.distanceTo(end) - 0.273) < 1e-6)
  }
})
test('Le Bélier A ne fait pas monter de chargeur et ne laisse personne en double', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const brushes = new Proxy({}, { get: () => () => brushes })
  globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
  try {
    const tank = createTank(scene, { low: true })
    const s = createSim('mission', 'clear', { vehicle: 'belierA' })
    const frame = (boarding) => tank.update(s, 'outside', { boarding, yaw: 0, pitch: 0 }, 1 / 60, camera)
    frame(1)
    const present = () => tank.root.children.filter((o) => o.visible && o.name.startsWith('À pied')).length
    assert.equal(present(), 3)
    frame(8.67)
    assert.ok(Math.abs(tank.root.getObjectByName('Accès gunner').rotation.x) > 1.2)
    assert.equal(tank.root.getObjectByName('Accès loader').rotation.x, 0)
    frame(undefined)
    assert.equal(present(), 0)
    for (const role of ['driver', 'gunner', 'loader'])
      assert.equal(tank.root.getObjectByName('Accès ' + role).rotation.x, 0)
  } finally {
    delete globalThis.document
  }
})
