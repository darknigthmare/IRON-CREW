import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { Box3, Vector3, Matrix4, Quaternion } from 'three'

const root = new URL('../../', import.meta.url)
export const catalog = JSON.parse(await readFile(new URL('assets/vehicles/catalog.json', root)))
const temporary = new Vector3()

export async function inspectVehicle(item, base = new URL('public/models/', root)) {
  const bytes = await readFile(new URL(item.id + '.glb', base))
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, item.id)
  assert.equal(bytes.readUInt32LE(4), 2)
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const size = bytes.readUInt32LE(12)
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a)
  const data = JSON.parse(bytes.subarray(20, 20 + size).toString())
  const binStart = 28 + size
  assert.equal(bytes.readUInt32LE(binStart - 4), 0x004e4942)
  assert.ok(data.images?.length > 0)
  assert.ok(data.images.every((image) => image.bufferView !== undefined && !image.uri))
  assert.equal(data.buffers.length, 1)
  assert.equal(data.buffers[0].uri, undefined)
  assert.equal(data.extras?.surfaceFidelity, undefined)
  const bounds = new Box3()
  const seats = new Set()
  const nodes = new Set()
  let triangles = 0
  let vertices = 0
  const shapes = new Set()
  function traverse(index, parentMatrix, interior = false, chain = new Set()) {
    assert.ok(!chain.has(index), 'Cycle in glTF node graph')
    const node = data.nodes[index]
    nodes.add(node.name)
    if (node.name?.startsWith('SOCKET_')) seats.add(node.name.slice(7))
    const local = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3().fromArray(node.translation || [0, 0, 0]),
          new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]),
          new Vector3().fromArray(node.scale || [1, 1, 1]),
        )
    const matrix = new Matrix4().multiplyMatrices(parentMatrix, local)
    interior ||= node.name?.startsWith('INTERIOR_') || node.name?.startsWith('ESTIMATE_')
    if (node.mesh !== undefined) {
      for (const primitive of data.meshes[node.mesh].primitives) {
        const accessor = data.accessors[primitive.attributes.POSITION]
        assert.equal(accessor.componentType, 5126)
        assert.equal(accessor.type, 'VEC3')
        const view = data.bufferViews[accessor.bufferView]
        const offset = binStart + (view.byteOffset || 0) + (accessor.byteOffset || 0)
        const stride = view.byteStride || 12
        for (let i = 0; i < accessor.count; i++) {
          const pos = offset + i * stride
          const xyz = [0, 4, 8].map((n) => bytes.readFloatLE(pos + n))
          assert.ok(xyz.every(Number.isFinite), item.id + ' invalid vertex')
          if (!interior) bounds.expandByPoint(temporary.fromArray(xyz).applyMatrix4(matrix))
        }
        shapes.add(accessor.count + ':' + accessor.min + ':' + accessor.max)
        vertices += accessor.count
        const indices = data.accessors[primitive.indices]
        assert.equal(indices.count % 3, 0)
        triangles += indices.count / 3
      }
    }
    for (const child of node.children || []) traverse(child, matrix, interior, new Set([...chain, index]))
  }
  for (const index of data.scenes[data.scene || 0].nodes) traverse(index, new Matrix4())
  const measured = bounds.getSize(new Vector3())
  const target = item.dimensions
  const width = target.widthWithSkirts || target.width
  assert.ok(Math.abs(measured.x - width) < 0.001, item.id + ' width')
  assert.ok(Math.abs(measured.y - target.height) < 0.001, item.id + ' height')
  assert.ok(Math.abs(bounds.min.y) < 0.001, item.id + ' contact with ground')
  if (target.lengthOverall)
    assert.ok(Math.abs(measured.z - target.lengthOverall) < 0.001, item.id + ' length')
  assert.deepEqual([...seats].sort(), item.crew.map((p) => p.role).sort(), item.id + ' crew topology')
  assert.ok(nodes.has('EXTERIOR_HULL'))
  assert.ok(nodes.has('INTERIOR_LAYOUT'))
  assert.ok(triangles > 10000)
  assert.ok(
    data.materials.some((mat) => mat.normalTexture),
    item.id + ' · relief',
  )
  if (item.id === 'renault-ft') {
    assert.ok(nodes.has('FT_TAIL'))
    assert.ok(data.nodes.find((node) => node.name === 'EXTERIOR_HULL').extras?.hollow)
  } else {
    assert.ok(nodes.has('LINER_HULL'), item.id + ' · parois de caisse')
    if (nodes.has('PIVOT_TURRET')) assert.ok(nodes.has('LINER_TURRET'), item.id + ' · parois de tourelle')
  }
  const rootNode = data.nodes.find((node) => node.name === item.id)
  if (['renault-ft', 'tiger-i'].includes(item.id))
    assert.ok((rootNode.scale || [1, 1, 1]).every((v) => Math.abs(v - 1) < 1e-6))
  return {
    id: item.id,
    name: item.name,
    bytes: bytes.length,
    triangles,
    vertices,
    actualEnvelope: { width: measured.x, height: measured.y, length: measured.z, ground: bounds.min.y },
    referenceDimensions: target,
    sockets: seats.size,
    geometrySignature: [...shapes].sort().join('|'),
    gltfEnvelopeCalibration: {
      scale: rootNode?.scale || [1, 1, 1],
      translation: rootNode?.translation || [0, 0, 0],
    },
    surfaceFidelity: 'unverified',
    interiorFidelity: 'estimated furnishings and viewpoints, not surveyed',
  }
}

export async function inspectAll() {
  assert.equal(catalog.length, 30)
  assert.equal(new Set(catalog.map((v) => v.id)).size, 30)
  const rows = []
  for (const item of catalog) rows.push(await inspectVehicle(item))
  assert.equal(new Set(rows.map((v) => v.geometrySignature)).size, 30, 'Distinct exported geometry')
  return rows.map(({ geometrySignature, ...row }) => row)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const vehicles = await inspectAll()
  const report = {
    scope: 'Export integrity, embedded resources, crew sockets and calibrated external envelopes only',
    fidelity1to1: 'Not established. No surveyed internal coordinates or full surface comparison.',
    vehicles,
  }
  await mkdir(new URL('build/vehicles/', root), { recursive: true })
  await writeFile(new URL('build/vehicles/verification.json', root), JSON.stringify(report, null, 2))
  console.log(vehicles.length, 'GLB exports verified. Surface and interior fidelity remain unverified.')
  console.log(
    'Triangles',
    vehicles.reduce((sum, v) => sum + v.triangles, 0),
  )
  console.log(
    'Bytes',
    vehicles.reduce((sum, v) => sum + v.bytes, 0),
  )
}
