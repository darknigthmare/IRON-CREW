// Aller et retour sur un secteur entier. Vérifie que les textures quittées
// sont libérées, que le décor revenu est identique et que l'historique de
// lumière ne laisse pas de traînée en roulant. MAP_ID=orne|cimes|delta.
// TEMOIN=1 supprime la libération pour mesurer ce qu'elle apporte.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  let browser
  const errors = []
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
    page.setDefaultTimeout(240000)
    page.on('pageerror', (e) => errors.push(e.stack))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    const control = !!process.env.TEMOIN
    if (control)
      await page.route('**/src/streaming.js', async (route) => {
        const response = await route.fetch()
        const body = (await response.text()).replace('BEHIND = 260', 'BEHIND = Infinity')
        assert.match(body, /BEHIND = Infinity/)
        await route.fulfill({ response, body })
      })
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async (mapId) => {
      const { createScene } = await import('/src/play.js')
      const { createSim } = await import('/src/sim.js')
      const { terrainFor } = await import('/src/terrain.js')
      const { estimateMemory } = await import('/src/benchmark-memory.js')
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false })
      const memory = estimateMemory(gl)
      const prefs = { quality: 2, adaptive: false, advanced: true }
      const scene = createScene(canvas, prefs, mapId)
      scene.resize()
      const terrain = terrainFor(mapId)
      const sim = createSim('training', 'clear', { mapId })
      const size = gl.drawingBufferWidth * gl.drawingBufferHeight * 4
      const read = () => {
        const pixels = new Uint8Array(size)
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        return pixels
      }
      const mib = (n) => Math.round((n / 2 ** 20) * 10) / 10
      let clock = 20
      const at = (z, dt = 1 / 60, still = false) => {
        const x = terrain.roadX(z)
        const s = {
          ...sim,
          x,
          z,
          y: terrain.height(x, z),
          engine: true,
          time: still || (clock += dt),
          yaw: 0,
        }
        const orbit = { rotation: 3.47, tilt: 0.19, zoom: 9.5 }
        const view = { stable: true, pitch: 0, yaw: 0, pairFirst: true, orbit, playing: true }
        scene.render(s, 'outside', view, dt)
      }
      const gap = (a, b) => {
        let sum = 0
        for (let i = 0; i < size; i++) sum += Math.abs(a[i] - b[i])
        return sum / size
      }
      await new Promise((r) => setTimeout(r, 1500))
      const far = terrain.route.at(-1).z
      window.trip = () => {
        const start = 700
        const view = () => {
          prefs.advanced = false
          for (let i = 0; i < 6; i++) at(start, 1 / 60, 50)
          const pixels = read()
          prefs.advanced = true
          return pixels
        }
        const before = view()
        const series = []
        const legs = 40
        for (let i = 0; i <= legs; i++) {
          // Chaque étape dure plus longtemps que le délai de libération.
          at(start + ((far - start) * i) / legs, 2.5)
          if (i % 8 === 0) series.push(mib(memory.snapshot().textures))
        }
        for (let i = legs; i >= 0; i--) at(start + ((far - start) * i) / legs, 2.5)
        return { series, back: mib(memory.snapshot().textures), returned: gap(before, view()) }
      }
      window.drive = () => {
        // Référence : même pose sans historique, avec trois fois plus de rayons.
        const speed = 12 / 60
        for (let i = 0; i < 24; i++) at(640 - i * speed)
        const rolling = read()
        clock += 5
        at(640 - 23 * speed)
        return gap(rolling, read())
      }
      window.failure = () => gl.getError()
    }, process.env.MAP_ID || 'orne')
    const [trail, trip] = [
      await page.evaluate(() => window.drive()),
      await page.evaluate(() => window.trip()),
    ]
    console.log(
      (process.env.MAP_ID || 'orne') + (control ? ' témoin' : ''),
      'textures en Mio',
      trip.series.join(' '),
      'retour',
      trip.back,
      '• écart au retour',
      trip.returned.toFixed(3),
      '• écart en roulant',
      trail.toFixed(2),
    )
    assert.deepEqual(errors, [])
    assert.equal(await page.evaluate(() => window.failure()), 0)
    // L'herbe et les fanions bougent entre les deux vues, même sans libération.
    assert.ok(trip.returned < 1, 'Le décor a changé après son retour')
    assert.ok(trail < 3, 'Traînée visible en roulant')
    const [first] = trip.series
    const last = trip.series.at(-1)
    if (!control) assert.ok(last < first - 10, 'Les textures quittées restent en mémoire graphique')
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
