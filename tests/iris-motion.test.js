import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { irisCrew } from '../src/world-iris.js'
import { SnapshotBuffer } from '../src/net.js'
import { Recorder } from '../src/recorder.js'

// Contrôler les matrices qui sont réellement envoyées au GPU. Seul le
// dessin de la texture des deux ombres de contact dépend du navigateur.
function fixture(height = () => 0) {
  const scene = new T.Scene()
  const route = [{}, {}, { x: 0, z: 0 }, { x: 0, z: -45 }]
  const original = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }
  let draw
  try {
    draw = irisCrew(scene, { route, height })
  } finally {
    if (original) globalThis.document = original
    else delete globalThis.document
  }
  const layers = scene.children.filter((m) => m.isInstancedMesh)
  assert.equal(layers.length, 2)
  const fabric = layers.find((m) => m.geometry.type === 'CylinderGeometry')
  const balls = layers.find((m) => m !== fabric)
  const s = {
    mode: 'mission',
    operation: 'iris',
    rescued: true,
    arrived: true,
    goal: { task: 'rescue', ...route[2] },
    x: 0,
    z: 0,
    yaw: 0,
    time: 10,
    atStop: 0,
  }
  const point = (layer, index, x = 0, y = 0, z = 0) => {
    const matrix = new T.Matrix4()
    layer.getMatrixAt(index, matrix)
    return new T.Vector3(x, y, z).applyMatrix4(matrix)
  }
  draw(s)
  assert.equal(fabric.count, 52)
  assert.equal(balls.count, 64)
  const soles = []
  for (let i = 0; i < fabric.count; i++) {
    const c = new T.Color()
    fabric.getColorAt(i, c)
    if (c.getHex() === 0x1d1b19) soles.push(i)
  }
  assert.equal(soles.length, 4)
  return {
    draw,
    s,
    route,
    layers,
    balls,
    fabric,
    point,
    feet: () => soles.map((i) => point(fabric, i, 0, -1)),
  }
}

test('Iris • deuxième mécanicien immobile pendant le décalage, puis pieds joints à l’arrivée', () => {
  const { draw, s, feet } = fixture()
  const start = feet()
  draw({ ...s, atStop: 0.33, time: 124.6 })
  const delayed = feet()
  assert.deepEqual(delayed.slice(2), start.slice(2))
  assert.ok(delayed.some((foot, i) => foot.distanceTo(start[i]) > 0.15))
  draw({ ...s, atStop: 3.85, time: 31 })
  const end = feet()
  draw({ ...s, atStop: 3.99, time: 56 })
  assert.deepEqual(feet(), end)
  for (const foot of end) assert.ok(Math.abs(foot.y) < 1e-6)
})

test('Iris • appui sans glissement et flexion du genou sur une pente dans les deux sens', () => {
  const height = (x, z) => 0.075 * x - 0.035 * z
  const { draw, s, route, point, balls, fabric, feet } = fixture(height)
  for (const leaving of [false, true]) {
    if (leaving) Object.assign(s, { ...route[3], goal: { ...route[3], task: 'evac' } })
    let previous,
      seenRaised = false,
      lowest = 1,
      highest = -1
    for (let i = 0; i <= 240; i++) {
      draw({ ...s, time: 88 + i / 60, atStop: i / 60 })
      const soles = feet()
      const clearances = soles.map((p) => p.y - height(p.x, p.z))
      for (const pair of [0, 2]) {
        const lower = Math.min(clearances[pair], clearances[pair + 1])
        assert.ok(Math.abs(lower) < 0.001, 'appui à ' + lower + ' m du sol')
      }
      if (clearances.some((h) => h > 0.08)) seenRaised = true
      if (previous) {
        for (const [j, p] of soles.entries()) {
          const q = previous[j]
          if (Math.abs(clearances[j]) < 0.001 && Math.abs(q.y - height(q.x, q.z)) < 0.001)
            assert.ok(q.distanceTo(p) < 0.005, 'glissement au sol ' + q.distanceTo(p))
        }
      }
      previous = soles
      // Les deux axes des jambes passent par le même genou.
      const hip = point(balls, 0)
      const knee = point(balls, 16)
      const thigh = point(fabric, 11)
      const shin = point(fabric, 13)
      assert.ok(Math.abs(thigh.distanceTo(knee) - 0.215) < 1e-5)
      assert.ok(Math.abs(shin.distanceTo(knee) - 0.21) < 1e-5)
      const angle = thigh.clone().sub(knee).angleTo(shin.clone().sub(knee))
      highest = Math.max(highest, angle)
      lowest = Math.min(lowest, angle)
      assert.ok(hip.y > knee.y)
      assert.ok(Math.abs(point(balls, 8).y - point(balls, 21).y) < 1e-6, 'les deux verres suivent le visage')
    }
    assert.ok(seenRaised)
    assert.ok(highest - lowest > 0.4, 'le genou se plie pendant la marche')
  }
})

test('Iris • même pose en reprise tardive, sans déplacement si la distance est nulle', () => {
  const { s, draw, layers, feet } = fixture()
  const sample = () => layers.map((l) => Array.from(l.instanceMatrix.array))
  draw({ ...s, time: 12, atStop: 1.04 })
  const a = sample()
  draw({ ...s, time: 44, atStop: 3 })
  draw({ ...s, time: 55, atStop: 1.04 })
  assert.deepEqual(sample(), a)
  Object.assign(s, { x: -7.1, z: 3.85 })
  draw({ ...s, time: 0, atStop: 0 })
  const base = feet()
  draw({ ...s, time: 1.72, atStop: 1.72 })
  assert.deepEqual(feet().slice(0, 2), base.slice(0, 2))
})

test('Iris • lissage du transfert en réseau et replay sans retour arrière à la remise à zéro', () => {
  for (const end of [
    { atStop: 1.1 },
    { atStop: 0 },
    { atStop: 1.1, stage: 3 },
    { atStop: 1.1, rescued: true },
  ]) {
    const a = {
      stage: 2,
      rescued: false,
      time: 2,
      atStop: 1,
      phase: 'playing',
      targets: [],
      yaw: 0,
      turret: 0,
    }
    const b = { ...a, time: 2.1, ...end }
    const replay = new Recorder(),
      queue = new SnapshotBuffer()
    replay.add(a)
    replay.add(b)
    queue.push(a, 0)
    queue.push(b, 100)
    const expected = end.stage === 3 || end.rescued || end.atStop === 0 ? 1 : 1.05
    assert.ok(Math.abs(replay.pose(2.05).atStop - expected) < 1e-8)
    assert.ok(Math.abs(queue.pose(100).atStop - expected) < 1e-8)
    assert.equal(replay.pose(2.1).atStop, end.atStop)
  }
})
