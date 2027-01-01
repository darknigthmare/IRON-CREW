import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { MAPS, terrainFor } from '../src/terrain.js'
import { approachNotice, bends, forkNotices, foundation, milestones } from '../src/world-placement.js'
import { outposts, subsidence } from '../src/world-outposts.js'
import { cablePoint, landmarks } from '../src/world-landmarks.js'

function panel(terrain, { x, z, yaw }, half) {
  for (const k of [-half, 0, half]) {
    const xx = x + k * Math.cos(yaw),
      zz = z - k * Math.sin(yaw)
    assert.ok(!terrain.onRoad(xx, zz), 'Panneau sur la piste à ' + zz)
    assert.ok(!terrain.blocked(xx, zz, 0.1), 'Panneau dans un obstacle à ' + zz)
  }
}

for (const { id } of MAPS) {
  const terrain = terrainFor(id)
  const { height, roadX, trainingGoal, route } = terrain
  test(id + ' • présignalisation à 60 m de trajet et virages dégagés sur les deux pistes', () => {
    for (const stop of [...route, trainingGoal])
      for (const step of stop === trainingGoal ? [-1] : [1, -1]) {
        const notice = approachNotice(terrain, stop, step)
        assert.equal(Math.sign(Math.cos(notice.yaw)), step)
        panel(terrain, notice, 2.38)
        let { x, z } = stop,
          y = height(x, z),
          distance = 0
        while ((notice.z - z) * step > 0) {
          const zz = Math.abs(notice.z - z) < 0.125 ? notice.z : z + 0.125 * step
          const xx = roadX(zz),
            yy = height(xx, zz)
          distance += Math.hypot(xx - x, yy - y, zz - z)
          x = xx
          y = yy
          z = zz
        }
        assert.ok(Math.abs(distance - 60) < 0.03)
        assert.equal(notice.y, height(notice.x, notice.z))
      }
    const forks = forkNotices(terrain)
    for (const fork of forks) panel(terrain, fork, 3.06)
    assert.equal(forks.length, terrain.branches.length * 2)
    for (const [i, b] of terrain.branches.entries()) {
      const pair = forks.slice(i * 2, i * 2 + 2)
      assert.equal(pair[0].split, -pair[1].split)
      assert.ok(pair[0].z > b.start && pair[1].z < b.end)
      assert.ok(pair.every((p) => p.name === b.name))
    }
    const turns = bends(terrain, forks)
    assert.ok(turns.length)
    for (const turn of turns) {
      panel(terrain, turn, 0.99)
      assert.ok(forks.every((fork) => Math.abs(turn.z - fork.z) >= 18))
      const centre = turn.secondary ? terrain.alternateX(turn.z) : roadX(turn.z)
      assert.equal(Math.sign(centre - turn.x), turn.direction)
    }
    assert.ok(turns.some((t) => t.secondary && t.z < -1000))
    const marks = milestones(terrain, [...turns, ...forks])
    assert.ok(marks.length >= 5)
    let z = terrain.garage.z,
      metres = 0
    for (const mark of marks) {
      panel(terrain, mark, 0.88)
      while (z > mark.z) {
        const next = Math.max(mark.z, z - 0.25)
        metres += Math.hypot(roadX(next) - roadX(z), next - z)
        z = next
      }
      assert.ok(Math.abs(metres - mark.km * 1000) < 0.1)
    }
  })

  test(id + ' • les fondations des habitations et des repères suivent les pentes au sec', () => {
    for (const site of [...terrain.buildings, ...terrain.landmarks, ...terrain.outposts]) {
      const { x, z, w, d } = site
      const { y, depth } = foundation(site, height)
      assert.ok(terrain.blocked(x, z))
      for (const a of [-0.5, 0.5])
        for (const b of [-0.5, 0.5]) {
          const ground = height(x + a * w, z + b * d)
          assert.ok(y - depth < ground && ground < y)
          assert.ok(!terrain.water(x + a * w, z + b * d))
        }
    }
  })

  test(id + ' • pièces animées et reprise à l’heure de simulation', (t) => {
    const brushes = new Proxy(
      {},
      { get: (_, key) => (key === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
    t.after(() => {
      delete globalThis.document
    })
    const plates = []
    const kit = new Proxy(
      {
        textures: { low: true },
        plaque() {
          const p = {}
          plates.push(p)
          return p
        },
      },
      { get: (kit, method) => kit[method] ?? ((...args) => assert.ok(args.every(Number.isFinite))) },
    )
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    const run = landmarks(scene, kit, terrain)
    assert.deepEqual(
      plates.map((p) => p.name),
      terrain.landmarks.map((p) => p.label),
    )
    const runNorth = outposts(scene, kit, terrain)
    const roles = {
      orne: 'Roue de la scierie',
      cimes: 'Anémomètre',
      delta: 'Antenne du sémaphore',
    }
    const rotor = scene.getObjectByName(roles[id])
    assert.ok(rotor)
    camera.position.copy(rotor.position)
    runNorth({ time: 12 }, camera, false)
    const orientation = rotor.quaternion.clone()
    runNorth({ time: 16 }, camera, false)
    assert.ok(rotor.visible && !orientation.equals(rotor.quaternion))
    runNorth({ time: 1 }, camera, true)
    assert.ok(!rotor.visible)
    runNorth({ time: 12 }, camera, false)
    assert.ok(rotor.visible && orientation.equals(rotor.quaternion))
    camera.position.z += 780
    runNorth({ time: 12 }, camera, false)
    assert.ok(!rotor.visible)
    const markers = [],
      rubble = []
    subsidence(
      {
        ...kit,
        box() {},
        drum() {},
        light() {},
        spire(x, y, z) {
          markers.push({ x, z })
        },
        rock(x, y, z) {
          rubble.push({ x, z })
        },
      },
      terrain,
    )
    const fork = terrain.branches[3]
    const mid = (fork.start + fork.end) / 2
    assert.ok(markers.length && rubble.length)
    for (const { x, z } of [...markers, ...rubble]) {
      assert.ok(Math.abs(z - mid) <= 20)
      assert.ok(Math.abs(x - terrain.roadX(z)) / terrain.roadScale(z) < 6.5)
      assert.ok(Math.abs(x - terrain.alternateX(z)) > 200)
    }
    const names = {
      orne: ['Ailes du moulin'],
      cimes: ['Cabine amont', 'Cabine aval'],
      delta: ['Chariot du portique', 'Optique tournante'],
    }
    for (const name of names[id]) {
      const part = scene.getObjectByName(name)
      assert.ok(part)
      run({ time: 1 }, camera, false)
      camera.position.copy(part.position)
      function sample(time) {
        run({ time }, camera, false)
        assert.ok(part.visible)
        part.updateMatrixWorld()
        return part.matrixWorld.clone()
      }
      const initial = sample(1)
      assert.ok(!initial.equals(sample(8)))
      run({ time: 9 }, camera, true)
      assert.ok(!part.visible)
      assert.ok(initial.equals(sample(1)))
      camera.position.x += 600
      run({ time: 1 }, camera, false)
      assert.ok(!part.visible)
    }
  })
}

test('Cimes • les cabines restent à plus de 10 m du versant sur les deux câbles', () => {
  const { height, landmarks } = terrainFor('cimes')
  const station = (kind) => {
    const site = landmarks.find((p) => p.kind === kind)
    return { ...site, ...foundation(site, height) }
  }
  const a = station('lift'),
    b = station('pylon')
  for (let i = 0; i <= 200; i++)
    for (const side of [-1, 1]) {
      const { x, y, z } = cablePoint(a, b, side, i / 200)
      assert.ok(y - 4.48 - height(x, z) > 10)
    }
})
