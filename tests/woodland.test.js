import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAPS, terrainFor } from '../src/terrain.js'
import { canopyShade, reservation, roadDistance, vergeProfile, woodland } from '../src/world-woodland.js'

for (const { id } of MAPS) {
  const region = terrainFor(id)
  test(id + ' • forêt déterministe à chaque retour, deux chaussées dégagées aux cinq bifurcations', () => {
    const reserved = reservation(region)
    const cells = woodland(region, reserved)
    const { x, z } = region.garage
    const base = cells(x, z, 285)
    const first = structuredClone(base)
    assert.ok(first.size && [...first.values()].some((cell) => cell.trees.length))
    for (const p of [...region.buildings, ...region.landmarks, ...region.outposts]) {
      assert.ok(reserved(p.x, p.z))
      assert.ok(reserved(p.x - p.w / 2, p.z + p.d / 2))
    }
    for (const b of region.branches) {
      const cz = (b.start + b.end) / 2
      for (const cx of [region.roadX(cz), region.alternateX(cz)]) {
        const window = cells(cx, cz, 285)
        let close = 0
        for (const cell of window.values()) {
          for (const t of cell.trees) {
            assert.ok(Math.abs(t.x - cell.x) <= 48 && Math.abs(t.z - cell.z) <= 48)
            assert.ok(!reserved(t.x, t.z) && !region.water(t.x, t.z))
            assert.ok(roadDistance(region, t.x, t.z) >= (t.shrub ? 8.7 : 11.2))
            if ((cx - t.x) ** 2 + (cz - t.z) ** 2 < 135 ** 2) close++
          }
        }
        assert.ok(close > 0, 'Végétation au bord de ' + b.name)
      }
    }
    assert.ok([...base.keys()].every((k) => !first.has(k)))
    assert.deepEqual(structuredClone(cells(x, z, 285)), first)
  })

  test(id + ' • profil de bas-côté interpolé à un centimètre près', () => {
    const profile = vergeProfile(region, 52)
    for (const b of region.branches) {
      for (let center = Math.round(b.start); center > b.end - 48; center -= 96) {
        profile.move(center)
        for (let z = center - 52.75; z < center + 53; z += 1.5) {
          for (const x of [region.roadX(z) - 7, region.alternateX(z) + 8]) {
            assert.ok(Math.abs(roadDistance(region, x, z) - profile.distance(x, z)) < 0.01)
          }
        }
      }
    }
  })
}

test('la fenêtre de visibilité évacue ses anciennes cellules en traversant les 8 km', () => {
  const region = terrainFor('orne')
  const cells = woodland(region)
  const { minZ, maxZ } = region.bounds
  for (let z = maxZ; z > minZ; z -= 185) {
    const x = region.alternateX(z)
    const window = cells(x, z, 525)
    // 525 m plus la demi-diagonale de 68 m, au plus 13 centres par axe.
    assert.ok(window.size > 0 && window.size <= 13 ** 2)
    for (const cell of window.values()) assert.ok(Math.hypot(cell.x - x, cell.z - z) < 593)
  }
  assert.ok(cells(0, 0, 227).size <= 7 ** 2)
})

test('les ombres de contact restent alignées, sans répétition à 2 km, sur une seule texture de 256 Kio', () => {
  const { texture, refresh } = canopyShade({ buildings: [], landmarks: [], outposts: [], places: [] })
  const { data } = texture.image
  const origin = texture.userData.origin
  const tree = { x: 83, z: -6417, w: 12, h: 17 }
  const shade = () => {
    const u = Math.floor((tree.x - origin.x) / 2 + 256)
    const v = Math.floor((tree.z - origin.y) / 2 + 256)
    return data[u + v * 512]
  }
  const near = [{ trees: [tree] }]
  refresh(near, 0, -6400, 525)
  const before = shade(),
    version = texture.version
  assert.ok(before < 180)
  refresh(near, 2, -6401, 525)
  assert.equal(texture.version, version)
  refresh(near, 98, -6401, 525)
  assert.equal(texture.version, version + 1)
  assert.equal(shade(), before)
  refresh([], 98, -6401 + 2048, 525)
  assert.equal(texture.image.data, data)
  assert.equal(data.byteLength, 256 * 1024)
  assert.ok(data.every((pixel) => pixel === 255))
})
