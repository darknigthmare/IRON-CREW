import test from 'node:test'
import assert from 'node:assert/strict'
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
