import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createCourse, advanceCourse, instruction, targetAngle, gates, halfGate } from '../src/ft-course.js'
import { turretControl } from '../src/turret-control.js'
import { runningGear } from '../src/ft-running-gear.js'

function move(s, input, until) {
  for (let i = 0; i < 60 * 60; i++) {
    advanceCourse(s, input, 1 / 60)
    if (until(s)) return
  }
  assert.fail('Arrêt prématuré · ' + instruction(s))
}

test('Renault FT • parcours complet des deux postes, observation et arrêt', () => {
  const s = createCourse()
  move(s, { drive: 1 }, (s) => s.distance >= 14)
  assert.equal(s.stage, 1)
  assert.ok(s.speed <= 1.94)
  s.station = 'commander'
  move(s, { steer: 1 }, (s) => Math.abs(targetAngle(s)) < 0.03)
  const { x, z } = s
  for (let i = 0; i < 60; i++) advanceCourse(s, { drive: 1, brake: true }, 1 / 60)
  assert.ok(s.scan > 0.6 && s.scan < 1)
  advanceCourse(s, {}, 1 / 60)
  assert.equal(s.scan, 0)
  move(s, { brake: true }, (s) => s.stage === 2)
  assert.equal(s.x, x)
  assert.equal(s.z, z)
  assert.equal(s.yaw, 0)
  s.station = 'driver'
  move(s, { drive: 1, steer: -1 }, (s) => s.yaw < -0.418)
  assert.ok(s.left < s.right)
  move(s, { drive: 1 }, (s) => s.distance >= 31)
  assert.equal(s.stage, 3)
  move(s, { brake: true }, (s) => s.stage === 4)
  assert.match(instruction(s), /réussi/)
  assert.equal(s.contacts, 0)
  const finish = structuredClone(s)
  advanceCourse(s, { drive: -1 }, 1 / 60)
  assert.deepEqual(s, finish)
})

test('Renault FT • collision du piquet, recul et refus de progression hors parcours', () => {
  const s = createCourse()
  s.x = gates[0].x + halfGate
  move(s, { drive: 1 }, (s) => s.bumped)
  assert.equal(s.contacts, 1)
  assert.equal(s.speed, 0)
  const z = s.z
  move(s, { drive: -1 }, (s) => s.z > z + 0.8)
  s.x = 8
  move(s, { drive: 1 }, (s) => s.z < -15)
  assert.equal(s.stage, 0)
  assert.match(instruction(s), /manquée/)
})

test('Renault FT • GLB du musée, pivots, yeux et articulation des deux trains', async (t) => {
  // Le chargeur Node décode les maillages. Le test Chromium vérifie les textures.
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  t.after(() => {
    delete globalThis.self
    delete globalThis.createImageBitmap
  })
  const bytes = await readFile(new URL('../public/models/renault-ft.glb', import.meta.url))
  const model = (await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '')).scene
  const tank = model.clone(true)
  const pilot = tank.getObjectByName('SOCKET_driver')
  const chief = tank.getObjectByName('SOCKET_commander')
  const v = () => new T.Vector3()
  const seat = pilot.getWorldPosition(v())
  assert.ok(Math.abs(seat.y - 1.218) < 0.005)
  assert.ok(Math.abs(chief.getWorldPosition(v()).y - 1.983) < 0.005)
  const turn = turretControl(tank.getObjectByName('PIVOT_TURRET'))
  turn(90)
  assert.ok(chief.getWorldDirection(v()).x < -0.99)
  assert.ok(pilot.getWorldPosition(v()).distanceTo(seat) < 1e-6)
  const gear = runningGear(tank)
  gear.update({ left: 0, right: 0 })
  const tracks = []
  tank.traverse((m) => {
    if (m.isInstancedMesh) tracks.push(m)
  })
  assert.equal(tracks.length, 4)
  assert.ok(tracks.every((mesh) => mesh.count === 64))
  const positions = () => Array.from(tracks[0].instanceMatrix.array)
  const initial = positions()
  gear.update({ left: 0.73, right: 0 })
  const next = positions()
  assert.notDeepEqual(next.slice(0, 512), initial.slice(0, 512))
  assert.deepEqual(next.slice(512), initial.slice(512))
  assert.ok(model.getObjectByName('Tuiles').visible)
  gear.dispose()
})
