import { test } from 'node:test'
import assert from 'node:assert/strict'
import { timings, identify, route } from '../src/benchmark-run.js'
import { mipBytes, estimateMemory } from '../src/benchmark-memory.js'

test('banc · séries réelles, rang supérieur aux percentiles P50, P95 et P99', () => {
  const intervals = Array.from({ length: 100 }, (_, i) => 100 - i)
  assert.deepEqual(timings([...intervals, Infinity, 0, NaN]), { n: 100, p50: 50, p95: 95, p99: 99 })
  assert.deepEqual(timings([0.25, 4, 8]), { n: 3, p50: 4, p95: 8, p99: 8 })
  assert.equal(timings([]), null)
})
test('banc · identification du mode logiciel et prudence avec un adaptateur masqué', () => {
  for (const r of [
    'ANGLE (Google, Vulkan 1.3.0 SwiftShader Device)',
    'llvmpipe',
    'Microsoft Basic Render Driver',
    'Software Rasterizer',
  ])
    assert.equal(identify(r), 'software')
  assert.equal(identify('WebKit WebGL'), 'unknown')
  assert.equal(identify(''), 'unknown')
  assert.equal(identify('ANGLE (AMD, Radeon)'), 'adapter')
})
test('banc · même parcours simulé et mêmes poses sans dépendance au nombre d’images', () => {
  const a = route(31),
    b = route(61)
  for (let i = 0; i < a.length; i++) assert.deepEqual(a[i], b[2 * i])
  assert.equal(a[0].s.z, 820)
  assert.ok(a.at(-1).s.distance > 200 && a.at(-1).s.speed === 0)
  assert.equal(a[15].role, 'driver')
  assert.equal(a[0].s.time, 0)
  assert.ok(Math.abs(a.at(-1).s.time - 30) < 1e-8)
  assert.throws(() => route(Infinity), RangeError)
})
test('banc · mips 2D et 3D, cube et tableau de couches', () => {
  assert.equal(mipBytes(4, 8, 2, 1, 4), 4 * (16 + 4 + 2 + 1))
  assert.equal(mipBytes(8, 4, 4, 6, 3), 8 * 6 * (16 + 4 + 1))
  assert.equal(mipBytes(8, 4, 4, 8, 3, true), 8 * (16 * 8 + 4 * 4 + 2))
})
test('banc · estimation WebGL suit réallocations et suppressions, restaure les méthodes', () => {
  const proto = {
    RGBA8: 4,
    TEXTURE0: 0,
    TEXTURE_2D: 10,
    TEXTURE_CUBE_MAP: 11,
    TEXTURE_3D: 12,
    DEPTH_COMPONENT16: 55,
    bindTexture() {},
    texStorage2D() {},
    texStorage3D() {},
    deleteTexture() {},
    bufferData() {},
    bindBuffer() {},
    deleteBuffer() {},
    bindRenderbuffer() {},
    renderbufferStorageMultisample() {},
    deleteRenderbuffer() {},
  }
  const gl = Object.create(proto)
  const before = gl.texStorage2D
  const memory = estimateMemory(gl)
  const a = {},
    b = {},
    c = {}
  gl.bindTexture(11, a)
  gl.texStorage2D(11, 2, 4, 8, 8)
  gl.bindBuffer(20, b)
  gl.bufferData(20, new Float32Array(20))
  gl.bufferData(20, new Uint8Array(20), 0, 4)
  gl.bindRenderbuffer(30, c)
  gl.renderbufferStorageMultisample(30, 4, 55, 8, 8)
  assert.deepEqual(memory.snapshot(), {
    buffers: 16,
    textures: 1920,
    renderbuffers: 512,
    peakBytes: 2448,
    unknownFormats: 0,
  })
  gl.deleteRenderbuffer(c)
  gl.deleteBuffer(b)
  gl.deleteTexture(a)
  assert.deepEqual(memory.snapshot(), {
    buffers: 0,
    textures: 0,
    renderbuffers: 0,
    peakBytes: 2448,
    unknownFormats: 0,
  })
  memory.close()
  assert.equal(gl.texStorage2D, before)
  assert.ok(!Object.hasOwn(gl, 'texStorage2D'))
})
