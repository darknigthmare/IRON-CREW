import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { FogExp2, Scene, PerspectiveCamera, Frustum, Matrix4, DoubleSide } from 'three'

// Vite résout les imports de surface WebP. Ce contrôle géométrique ne
// nécessite ni téléchargement, ni DOM, ni contexte WebGL.
test('le filtrage préserve panneaux de face, vitrages et objets projetant une ombre', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { props } = await vite.ssrLoadModule('/src/world-props.js')
  for (const low of [true, false]) {
    const scene = new Scene()
    const kit = props(scene, low, {
      region: 'orne',
      low,
      steel: null,
      steelN: null,
      tiles: null,
      tilesN: null,
      concrete: null,
      concreteN: null,
    })
    const sign = kit.plaque(0, 0, -10, 2, 1, null)
    const back = kit.plaque(0, 0, -10.1, 2, 1, null, Math.PI)
    const glass = kit.plaque(0, 0, -12, 1, 1, null, Math.PI)
    glass.material.side = DoubleSide
    const slab = kit.plaque(0, -1, -10, 12, 12, null, 0, -Math.PI / 2)
    kit.box(20, 0, -10, 2, 60, 2, 0xffffff)
    kit.bake()
    const far = kit.plaque(1800, 0, -5540, 3, 1, null)
    const distant = kit.plaque(0, 0, -250, 2, 1, null)
    const margin = kit.plaque(105, 0, -225, 2, 1, null)
    const block = scene.getObjectByProperty('isInstancedMesh', true)
    const camera = new PerspectiveCamera(60, 1, 0.05, 100)
    function look(x, z, orientation = 0) {
      camera.position.set(x, 0, z)
      camera.rotation.y = orientation
      camera.updateMatrixWorld()
      const view = new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      kit.cull(camera, false, view)
    }
    look(0, 0)
    assert.ok(sign.visible && glass.visible && slab.visible)
    assert.equal(back.visible, false)
    assert.equal(block.visible, !low)
    look(20, 0)
    assert.ok(block.visible)
    look(0, -20, Math.PI)
    assert.ok(back.visible && glass.visible && slab.visible)
    assert.equal(sign.visible, false)
    assert.ok(!far.parent.visible)
    camera.far = 600
    camera.updateProjectionMatrix()
    scene.fog = new FogExp2(0xcccccc, 0.01)
    look(0, 0)
    assert.ok(!distant.visible && margin.visible)
    scene.fog.density = 0.004
    look(0, 0)
    assert.ok(distant.visible && margin.visible)
    look(1800, -5500)
    assert.ok(far.parent.visible && far.visible)
    assert.ok(!sign.parent.visible)
    kit.cull(camera, true)
    assert.ok(!far.parent.visible)
    look(0, 0)
    assert.ok(sign.parent.visible && sign.visible && !far.parent.visible)
  }
})
