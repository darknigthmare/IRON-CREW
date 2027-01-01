import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { crowd } from '../src/boarding.js'
import { forge } from '../src/forge.js'
import { createSim } from '../src/sim.js'
import { moveWalkers, transfer, finishWork } from '../src/crew-world.js'
import { advanceGait, planted, playerFeet, soleGround } from '../src/footwork.js'
import { createFootfalls, soleMaterial } from '../src/footfalls.js'
import { AudioRig } from '../src/audio.js'
import { SnapshotBuffer } from '../src/net.js'
import { onHull } from '../src/hulls.js'
import { terrainFor } from '../src/terrain.js'
import { PROFILES } from '../src/crew-profiles.js'

const dt = 1 / 60
const { height } = terrainFor()
const close = (a, b, eps = 1e-7) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b)
const walk = (w, vx, vz, yaw, s, role = 'loader') => {
  const x = w.x,
    z = w.z
  w.x += dt * vx
  w.z += dt * vz
  return advanceGait(w, x, z, yaw, dt, s, role)
}

function lab() {
  const scene = new T.Scene()
  const sounds = []
  const audio = { footfall: (...params) => sounds.push(params) }
  const stamps = createFootfalls(scene, 'orne')
  const mesh = scene.getObjectByName('Empreintes des bottes')
  return {
    mesh,
    sounds,
    scene,
    frame: (s, w = null) => stamps(s, w, { yaw: 0, vacant: w ? 'loader' : null }, audio),
  }
}

function boot(w, role, s, i) {
  const foot = playerFeet(w, role, height, s)[i]
  const side = (i ? 1 : -1) * ((0.139 * PROFILES[role].eyes) / 1.64 + foot.spread)
  const cos = Math.cos(w.yaw),
    sin = Math.sin(w.yaw)
  return {
    x: w.x + side * cos - foot.offset * sin,
    z: w.z + side * sin + foot.offset * cos,
    y: height(w.x, w.z) + foot.height,
    yaw: w.yaw - foot.yaw,
    support: foot.support,
  }
}

test('Bottes • regard fixe en recul et en pas chassé, appuis du modèle au point transmis', (t) => {
  const brush = new Proxy({}, { get: () => () => brush })
  globalThis.document = { createElement: () => ({ getContext: () => brush }) }
  t.after(() => delete globalThis.document)
  const scene = new T.Scene()
  const tank = new T.Group()
  for (const role of ['driver', 'gunner', 'loader']) {
    const lid = new T.Group()
    lid.name = 'Accès ' + role
    tank.add(lid)
  }
  const show = crowd(forge({ low: true }), tank, scene, new T.Group())
  const s = { ...createSim('training', 'clear'), walkers: {} }
  transfer(s, 'gunner', true)
  const w = s.walkers.gunner
  const p = PROFILES.gunner
  const point = new T.Vector3()
  for (const [steer, drive] of [
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    let count = 0
    for (let frame = 0; frame < 90; frame++) {
      moveWalkers(s, { gunner: { walk: { steer, drive, yaw: 0 }, actions: [] } }, dt)
      s.time += dt
      show(s, {}, height)
      scene.updateMatrixWorld()
      const actor = scene.getObjectByName('À pied · ' + p.name)
      close(actor.rotation.y, 0)
      if (!planted(w) || !w.contact.n) continue
      const i = w.contact.n % 2
      const shoe = actor.getObjectByName(i ? 'Botte droite' : 'Botte gauche')
      point.setFromMatrixPosition(shoe.matrixWorld)
      close(point.x, w.contact.x)
      close(point.z, w.contact.z)
      close(point.y - (0.0635 * p.eyes) / 1.64, soleGround(height, point.x, point.z))
      count++
    }
    assert.ok(count > 10)
  }
})

test('Semelles • les pas chassés ne croisent pas les jambes et le pivot conserve la pointe au sol', () => {
  for (const direction of [-1, 1]) {
    const w = { x: 4, z: 799 }
    for (let i = 0; i < 80; i++) {
      walk(w, direction * 3.65, 0, 0)
      const left = boot(w, 'loader', null, 0),
        right = boot(w, 'loader', null, 1)
      assert.ok(left.x < w.x - 0.065 && right.x > w.x + 0.065)
      if (planted(w)) {
        const look = { ...w, yaw: 0.27 }
        const foot = boot(look, 'loader', null, w.contact.n % 2)
        close(foot.x, w.contact.x)
        close(foot.z, w.contact.z)
        close(foot.yaw, w.contact.yaw)
      }
    }
  }
})

test('Semelles • un son et une trace par appui sur béton, métal, gravier puis boue, même au recul', () => {
  const { mesh, sounds, frame, scene } = lab()
  const s = createSim('training', 'rain')
  const w = { x: 3, z: 810 }
  frame(s, w)
  assert.equal(scene.children.length, 2)
  assert.equal(scene.getObjectByName('Caniveau en acier').position.z, 804.3)
  for (let i = 0; i < 620; i++) {
    walk(w, i > 230 ? 3.65 : 0, i > 230 ? 0 : -3.65, Math.PI, s)
    s.time += dt
    frame(s, w)
    frame(s, w)
    const n = Math.floor(w.steps)
    assert.equal(sounds.length, n)
    if (!n) continue
    assert.equal(mesh.geometry.drawRange.count, 6 * n)
    const c = w.contact
    const pos = mesh.geometry.attributes.position
    const left = (n - 1) * 4
    const angle = c.yaw + (n % 2 ? 0.064 : -0.064)
    for (const [key, fn, d] of [
      ['x', 'getX', -Math.sin(angle)],
      ['z', 'getZ', Math.cos(angle)],
    ]) {
      const centre = 0.5 * (pos[fn](left) + pos[fn](left + 3))
      close(centre, c[key] - 0.053 * d, 4e-5)
    }
    assert.equal(sounds.at(-1)[1], n % 2 ? 0.13 : -0.13)
  }
  assert.deepEqual([...new Set(sounds.map(([g]) => g.kind))], ['slab', 'metal', 'gravel', 'mud'])
  for (let i = 0; i < 120; i++) {
    assert.equal(walk(w, 0, 0, 0, s), false)
    s.time += dt
    frame(s, w)
  }
  assert.equal(sounds.length, Math.floor(w.steps))
  s.time += 60
  frame(s, w)
  assert.equal(mesh.visible, false)
})

test('Semelles • peloton audible des deux côtés, sans doublon local ni frappe contre la caisse', () => {
  const { mesh, sounds, frame } = lab()
  const s = { ...createSim('training', 'clear'), walkers: {} }
  transfer(s, 'loader', true)
  const w = s.walkers.loader
  const peer = { x: 7, z: 816 }
  s.platoon = { other: { x: 25, z: 810, yaw: 0, walkers: { loader: peer } } }
  frame(s, w)
  for (let i = 0; i < 135; i++) {
    moveWalkers(
      s,
      { loader: { walk: { yaw: 0, drive: i < 28 ? 1 : 0, steer: i < 28 ? 0 : -1 }, actions: [] } },
      dt,
    )
    if (i < 59) walk(peer, 0, -3.65, 0, s)
    s.time += dt
    frame(s, { ...w })
    for (const foot of [boot(w, 'loader', s, 0), boot(w, 'loader', s, 1)])
      assert.ok(!onHull(s, foot.x, foot.z, 0.19))
  }
  assert.equal(w.motion, 'idle')
  assert.equal(sounds.length, w.contact.n + peer.contact.n)
  assert.equal(mesh.geometry.drawRange.count, sounds.length * 6)
  assert.ok(sounds.some(([, pan, level]) => pan > 0.13 && level < 1))
  assert.ok(sounds.some(([, pan, level]) => pan === 0.13 && level === 1))
  s.time = 0
  frame(s, w)
  assert.equal(mesh.visible, false)
})

test('Réseau • latence de 150 ms et deux trames perdues, rattrapage après la levée de la botte', (t) => {
  const { sounds, frame } = lab()
  const w = { x: 4, z: 798, yaw: 0, motion: 'idle', stride: 0, steps: 0, stepLength: 0.62 }
  const frames = []
  for (let k = 0; k <= 120; k++) {
    if (k) for (let j = 0; j < 3; j++) walk(w, 0, k > 39 ? -6.4 : -3.65, 0)
    frames.push({
      time: k * 0.05,
      x: 0,
      z: 798,
      yaw: 0,
      turret: 0,
      hatch: 0,
      phase: 'playing',
      targets: [],
      mapId: 'orne',
      walkers: { loader: structuredClone(w) },
    })
  }
  const q = new SnapshotBuffer()
  let previous,
    observed = 0,
    recovery = false,
    stable = 0
  for (let now = 150; now <= 6050; now += 10) {
    const index = (now - 150) / 50
    if (Number.isInteger(index) && ![8, 9, 43, 44].includes(index)) q.push(frames[index], now)
    const pose = q.pose(now)
    const w = pose.walkers.loader
    frame(pose, w)
    if (planted(w)) {
      const foot = boot(w, 'loader', pose, w.contact.n % 2)
      close(foot.x, w.contact.x)
      close(foot.z, w.contact.z)
      assert.ok(foot.support)
      observed++
    }
    if (previous != null) {
      const shift = pose.time - previous
      assert.ok(shift >= 0 && shift <= 0.01201)
      if (now >= 650 && now <= 730 && planted(w)) {
        assert.ok(shift <= 0.01001)
        stable++
      }
      if (now >= 730 && shift > 0.01001) recovery = true
    }
    previous = pose.time
    assert.equal(sounds.length, Math.floor(w.steps))
  }
  assert.ok(stable > 0 && recovery)
  assert.ok(observed >= 100)
  assert.ok(5.9 - previous < 0.07)
  t.diagnostic(observed + ' poses avec appui, ' + sounds.length + ' contacts')
})

test('Réseau • un raccourci entre les trames ne traverse pas l’angle de la caisse', () => {
  const q = new SnapshotBuffer()
  const a = { x: 2.16, z: 3.25, yaw: 0, stride: 0, steps: 0, motion: 'walk' }
  const b = { ...a, x: 1.56, z: 3.86, stride: 1.21, steps: 0.75 }
  for (const [i, w] of [a, b].entries())
    q.push(
      { time: i * 0.2, x: 0, z: 0, yaw: 0, phase: 'playing', targets: [], walkers: { loader: w } },
      i * 200,
    )
  const s = q.pose(150)
  assert.ok(!onHull(s, s.walkers.loader.x, s.walkers.loader.z))
  for (const i of [0, 1]) {
    const p = boot(s.walkers.loader, 'loader', s, i)
    assert.ok(!onHull(s, p.x, p.z, 0.19))
  }
})

test('Semelles • tampon borné, panoramiques simultanés indépendants et silence sans contexte audio', () => {
  const { mesh, frame } = lab()
  const s = createSim('training', 'clear')
  const w = { x: 4, z: 793 }
  frame(s, w)
  for (let i = 0; i < 2900; i++) {
    walk(w, 0, -6.4, 0, s)
    s.time += dt
    frame(s, w)
  }
  assert.equal(mesh.geometry.drawRange.count, 128 * 6)
  assert.equal(mesh.geometry.attributes.position.count, 128 * 4)
  const rig = new AudioRig({ volume: 0.6 })
  const hits = []
  rig.pulse = (node, hz, volume) => hits.push([node.pan.value, hz, volume])
  const metal = soleMaterial(s, 0, 804.3)
  rig.footfall(metal, 0, 1)
  assert.equal(hits.length, 0)
  rig.ctx = { createStereoPanner: () => ({ pan: { value: 0 }, connect() {} }) }
  rig.boots = new Map()
  rig.footfall(metal, -0.7, 1)
  rig.footfall(metal, 0.7, 0.5)
  assert.ok(hits[0][0] < 0 && hits[3][0] > 0)
  close(hits[3][2], hits[0][2] * 0.5)
  assert.equal(rig.boots.size, 2)
})

test('Réparation • la clé vise le mécanisme autorisé jusqu’à la fin du geste', () => {
  for (const [key, dx, dz] of [
    ['tracks', 3, 0],
    ['radio', 0, -4],
    ['engine', 0, 4],
  ]) {
    const s = { ...createSim('training', 'clear'), walkers: {} }
    transfer(s, 'loader', true)
    const w = s.walkers.loader
    w.x = s.x + dx
    w.z = s.z + dz
    moveWalkers(s, { loader: { actions: ['repair'] } }, dt)
    assert.equal(w.serviceKey, key)
    assert.equal(w.tool, 'wrench')
    s.time = w.inspectUntil
    finishWork(s)
    assert.equal(w.serviceKey, undefined)
    assert.equal(w.tool, null)
  }
})
