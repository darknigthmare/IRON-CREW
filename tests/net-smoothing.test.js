import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeSnapshot, SnapshotBuffer } from '../src/net.js'
import { createSim } from '../src/sim.js'

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' ≠ ' + expected)
function snapshot(time, mapId = 'cimes') {
  const s = createSim('mission', 'clear', { mapId, operation: 'echo' })
  Object.assign(s, { time, x: time * 10, speed: 10, distance: time * 10 })
  Object.assign(s.targets[0], { active: true, x: 50 + time, y: 1 + time * 0.5 })
  return s
}

test('interpolation angulaire, piste mobile et absence de tir anticipé', () => {
  const poses = new SnapshotBuffer()
  const a = Object.assign(snapshot(0), { yaw: 3.12, turret: -3.12, loading: 0.2 })
  const b = Object.assign(snapshot(0.05), { yaw: -3.12, turret: 3.12, loading: 0.3, shots: 1, recoil: 1 })
  const originals = structuredClone([a, b])
  poses.push(a, 1000)
  poses.push(b, 1050)
  const pose = poses.pose(1075)
  close(pose.time, 0.025)
  close(pose.x, 0.25)
  close(pose.distance, 0.25)
  close(pose.yaw, Math.PI)
  close(pose.turret, -Math.PI)
  close(pose.loading, 0.25)
  close(pose.targets[0].x, 50.025)
  close(pose.targets[0].y, 1.0125)
  assert.equal(pose.targets[1], a.targets[1])
  assert.equal(pose.shots, 0)
  assert.equal(pose.recoil, 0)
  assert.equal(poses.pose(1120), b)
  assert.deepEqual([a, b], originals)
})

test('gigue de 20 à 80 ms, défilement monotone et mémoire bornée', (t) => {
  const poses = new SnapshotBuffer()
  let packet = 0,
    last = 0,
    maximum = 0,
    frozen = 0
  for (let now = 0; now <= 5000; now += 10) {
    while (now >= packet * 50 + (packet % 2 ? 30 : 0)) {
      poses.push(snapshot(packet * 0.05), now)
      packet++
    }
    const pose = poses.pose(now)
    assert.ok(poses.frames.length <= 6)
    assert.ok(pose.time <= (packet - 1) * 0.05)
    assert.ok(pose.time >= last)
    if (now >= 500) {
      maximum = Math.max(maximum, now - 1000 * pose.time)
      if (pose.time === last) frozen++
      assert.ok(pose.time - last < 0.013)
    }
    last = pose.time
  }
  assert.equal(frozen, 0)
  assert.ok(maximum < 180)
  t.diagnostic('Retard visuel simulé maximal après stabilisation • ' + Math.round(maximum) + ' ms')
})

test('un arrêt prolongé, un changement de carte ou un nouveau départ réinitialisent la pose', () => {
  const poses = new SnapshotBuffer()
  assert.equal(poses.pose(0), undefined)
  poses.push(snapshot(0), 0)
  const last = snapshot(0.05)
  poses.push(last, 50)
  assert.equal(poses.pose(600), last)
  const resume = snapshot(0.8)
  poses.push(resume, 800)
  assert.equal(poses.pose(800), resume)
  const other = snapshot(0.85, 'delta')
  assert.equal(encodeSnapshot(resume, other, {}).type, 'state')
  poses.push(other, 850)
  assert.equal(poses.pose(850), other)
  const restart = snapshot(0, 'delta')
  poses.push(restart, 900)
  assert.equal(poses.pose(900), restart)
  assert.equal(poses.frames.length, 1)
})
