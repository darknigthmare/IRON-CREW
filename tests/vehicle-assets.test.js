import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Vector3 } from 'three'
import { turretControl } from '../src/turret-control.js'
import { readFile } from 'node:fs/promises'
import { catalog, inspectVehicle } from '../scripts/vehicles/verify.mjs'

test('historical catalog keeps source references and declared uncertainty for every variant', async () => {
  assert.equal(catalog.length, 30)
  assert.equal(new Set(catalog.map((v) => v.id)).size, 30)
  const parts = await Promise.all(
    ['early', 'late'].map(async (group) =>
      JSON.parse(await readFile(new URL('../assets/vehicles/catalog-' + group + '.json', import.meta.url))),
    ),
  )
  assert.deepEqual(catalog, parts.flat())
  for (const v of catalog) {
    assert.ok(v.sources.length >= 2)
    assert.ok(v.sources.every((s) => /^https?:/.test(s.url) && s.title && s.note))
    assert.equal(v.geometryStatus, 'estimated')
    assert.ok(v.unknowns.length > 0)
    assert.equal(v.crew.length, new Set(v.crew.map((p) => p.role)).size)
    assert.ok(!v.crew.some((p) => p.xyz && p.xyz.length))
  }
})

for (const v of catalog)
  test(v.id + ' • exported envelope, metric ground, resources and individual crew sockets', async () => {
    await inspectVehicle(v)
  })

// Read just the exported transforms. This exercises the same pivot as the
// viewer without depending on WebGL or approximating the calibration matrix.
test('musée · 153 postes, rotation rigide des 25 tourelles et retour à zéro', async () => {
  let pivotCount = 0,
    seats = 0,
    rotating = 0
  for (const item of catalog) {
    const bytes = await readFile(new URL('../public/models/' + item.id + '.glb', import.meta.url))
    const { nodes, scenes, scene } = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
    function build(index) {
      const node = nodes[index]
      const obj = new Group()
      obj.name = node.name
      if (node.matrix) obj.applyMatrix4(new Matrix4().fromArray(node.matrix))
      if (node.translation) obj.position.fromArray(node.translation)
      if (node.scale) obj.scale.fromArray(node.scale)
      if (node.rotation) obj.quaternion.fromArray(node.rotation)
      for (const child of node.children || []) obj.add(build(child))
      return obj
    }
    const root = build(scenes[scene || 0].nodes[0])
    root.updateMatrixWorld(true)
    const pivot = root.getObjectByName('PIVOT_TURRET')
    const turn = turretControl(pivot)
    if (turn) pivotCount++
    const center = pivot?.getWorldPosition(new Vector3())
    const stations = item.crew.map(({ role }) => {
      const obj = root.getObjectByName('SOCKET_' + role)
      seats++
      assert.ok(obj, item.id + ' ' + role)
      const onboard = pivot?.getObjectByName(obj.name)
      if (onboard) rotating++
      return { obj, onboard, pos: obj.getWorldPosition(new Vector3()) }
    })
    for (const angle of [1, -30, 45, 73, 90, 180, -180, 0]) {
      turn?.(angle)
      for (const { obj, onboard, pos } of stations) {
        const expected = pos.clone()
        if (onboard)
          expected
            .sub(center)
            .applyAxisAngle(new Vector3(0, 1, 0), (-angle * Math.PI) / 180)
            .add(center)
        assert.ok(
          expected.distanceTo(obj.getWorldPosition(new Vector3())) < 1e-6,
          item.id + ' ' + obj.name + ' ' + angle,
        )
      }
    }
  }
  assert.deepEqual({ pivotCount, seats, rotating }, { pivotCount: 25, seats: 153, rotating: 66 })
})
