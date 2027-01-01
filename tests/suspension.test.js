import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Matrix4, Vector3 } from 'three'
import { createSim, step } from '../src/sim.js'
import { MAPS, terrainFor } from '../src/terrain.js'
import { readCheckpoint } from '../src/career.js'
import { Recorder } from '../src/recorder.js'
import {
  Suspension,
  halfGauge,
  hubHeight,
  armHeight,
  armLength,
  pivotZ,
  shoeCount,
} from '../src/suspension.js'

const orientation = (s) => new Matrix4().makeRotationFromEuler(new Euler(s.pitch, -s.yaw, s.roll, 'YXZ'))

test('suspension • un relief isolé comprime un seul galet et le débattement est borné', () => {
  const belt = new Suspension()
  const s = createSim()
  const m = orientation(s).elements
  const cliff = (x, z) => (x > 0 && Math.abs(z - s.z - 0.413) < 0.2 ? 3 : x > 0 ? 0 : -3)
  belt.sample(s, m, cliff, halfGauge)
  for (let i = 0; i < 6; i++) {
    assert.ok(Math.abs(belt.wheelY[i] - hubHeight - (i === 3 ? 0.125 : 0)) < 1e-8)
    const length = Math.hypot(belt.wheelY[i] - armHeight, belt.wheelZ[i] - pivotZ(i))
    assert.ok(Math.abs(length - armLength) < 1e-8)
  }
  belt.sample(s, m, cliff, -halfGauge)
  assert.ok(belt.wheelY.every((y) => Math.abs(y - hubHeight + 0.145) < 1e-8))
})

for (const { id } of MAPS) {
  test(id + ' • appuis des douze galets et régularité des deux rubans tous les 25 m en Z', () => {
    const t = terrainFor(id)
    const belt = new Suspension()
    const foot = new Vector3()
    let positions = 0
    for (const xAt of [t.roadX, t.alternateX]) {
      for (let z = 780; z > -6690; z -= 25) {
        const x = xAt(z),
          y = t.height(x, z)
        const yaw = Math.atan2(xAt(z - 0.5) - xAt(z + 0.5), 1)
        const sin = Math.sin(yaw),
          cos = Math.cos(yaw)
        // Inclinaison de la route et oscillations de caisse à l'allure maximale.
        const slope = (dx, dz) => t.height(x + dx, z + dz) - t.height(x - dx, z - dz)
        const pitch = Math.atan2(slope(2.6 * sin, -2.6 * cos), 5.2) + Math.sin(z * 1.17) * 0.009
        const roll = Math.atan2(slope(1.5 * cos, 1.5 * sin), 3) + Math.cos(z * 0.69) * 0.009
        const s = { x, y, z, pitch, yaw, roll }
        const m = orientation(s)
        for (const side of [-halfGauge, halfGauge]) {
          belt.sample(s, m.elements, t.height, side)
          assert.ok(Math.abs(belt.length / (shoeCount * belt.pitch) - 1) < 0.003)
          for (let i = 0; i < 6; i++) {
            foot.set(side, belt.wheelY[i] - hubHeight, belt.wheelZ[i]).applyMatrix4(m)
            assert.ok(Math.abs(t.height(x + foot.x, z + foot.z) - y - foot.y) < 0.001)
          }
        }
        positions++
      }
    }
    assert.equal(positions, 598)
  })
}

test('chenilles • maillons joints en butée et après de longs trajets signés', () => {
  const belt = new Suspension()
  const s = createSim()
  belt.sample(s, orientation(s).elements, (_, z) => 0.08 * Math.sin(z * 3), halfGauge)
  for (const travel of [-24048.1, -0.002, 0, 0.002, 41927.6]) {
    const shoes = []
    belt.shoes(travel, halfGauge, 0, {
      at(i, x, y, z, angle) {
        shoes[i] = { x, y, z, angle }
      },
    })
    assert.equal(shoes.length, shoeCount)
    for (let i = 0; i < shoeCount; i++) {
      const a = shoes[i],
        b = shoes[(i + 1) % shoeCount]
      const gap = Math.hypot(
        a.y - b.y - ((Math.sin(a.angle) + Math.sin(b.angle)) * belt.pitch) / 2,
        a.z - b.z + ((Math.cos(a.angle) + Math.cos(b.angle)) * belt.pitch) / 2,
      )
      assert.ok(gap < 0.005)
    }
  }
})

test('chenilles • marche arrière, pivot au-delà de π, replay, reprise et migration 0.7', () => {
  const s = createSim()
  s.engine = true
  s.yaw = Math.PI - 0.01
  s.steering = 1
  const tape = new Recorder()
  tape.add(s)
  for (let i = 0; i < 6; i++) step(s, { driver: { steer: 1 } }, 1 / 60)
  tape.add(s)
  const amount = halfGauge * 0.95 * 0.1
  assert.ok(s.yaw < 0 && Math.abs(s.trackLeft - amount) < 1e-8 && Math.abs(s.trackRight + amount) < 1e-8)
  const half = tape.pose(0.05)
  assert.ok(Math.abs(half.trackLeft - amount / 2) < 1e-8 && Math.abs(half.trackRight + amount / 2) < 1e-8)
  s.steering = 0
  for (let i = 0; i < 50; i++) step(s, { driver: { drive: -1 } }, 1 / 60)
  tape.add(s)
  assert.ok(s.trackLeft < 0 && s.trackRight < 0)
  assert.ok(Math.abs(s.trackLeft + s.trackRight + 2 * s.distance) < 1e-8)
  assert.deepEqual(tape.pose(0.05), half)
  const slot = JSON.parse(JSON.stringify({ role: 'driver', s }))
  const resumed = readCheckpoint(slot).s
  assert.equal(resumed.trackLeft, s.trackLeft)
  assert.equal(resumed.trackRight, s.trackRight)
  delete slot.s.trackLeft
  delete slot.s.trackRight
  const migrated = readCheckpoint(slot).s
  assert.equal(migrated.trackLeft, 0)
  assert.equal(migrated.trackRight, 0)
})
