// Exercice local des vrais matériaux et du rendu HDR. Chromium et Playwright requis.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  let browser
  const errors = []
  const dir = process.env.IRON_SHOTS
  if (dir) await mkdir(dir, { recursive: true })
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 864, height: 486 } })
    page.on('pageerror', (e) => errors.push(e.stack))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(
      async ({ quality, mapId }) => {
        const { createScene } = await import('/src/play.js')
        const { createSim } = await import('/src/sim.js')
        const { terrainFor } = await import('/src/terrain.js')
        const { roadX, height } = terrainFor(mapId)
        const canvas = document.createElement('canvas')
        const scene = createScene(canvas, { quality }, mapId)
        scene.resize()
        const gl = canvas.getContext('webgl2')
        const capture = document.createElement('canvas')
        capture.width = canvas.width
        capture.height = canvas.height
        const ctx = capture.getContext('2d', { willReadFrequently: true })
        const sim = createSim('training', 'clear', { mapId })
        window.clean = () => scene.dispose()
        window.lighting = (name) => {
          const [condition, angle] = name.split('-')
          const night = condition === 'night'
          const weather = night ? (mapId === 'cimes' ? 'rain' : 'dusk') : condition
          const z = angle === 'hangar' ? sim.z : 712
          const x = roadX(z)
          const s = {
            ...sim,
            weather,
            night,
            x,
            z,
            y: height(x, z),
            engine: true,
            time: 23,
            yaw: Math.atan2(roadX(z - 6) - x, 6),
          }
          const role = ['driver', 'commander'].includes(angle) ? angle : 'outside'
          const view = { stable: true, pitch: -0.035, yaw: 0, optic: false, pairFirst: true }
          if (role === 'outside') {
            const behind = angle === 'rear'
            view.orbit = {
              rotation: behind ? 3.47 : 0.9,
              tilt: behind ? 0.19 : 0.21,
              zoom: behind ? 9.5 : 7.1,
            }
          }
          scene.render(s, role, view, 1 / 60)
          ctx.drawImage(canvas, 0, 0)
          const pixels = ctx.getImageData(0, 0, capture.width, capture.height).data
          let luminance = 0,
            clipped = 0
          for (let i = 0; i < pixels.length; i += 4) {
            luminance += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
            if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) >= 254) clipped++
          }
          const count = pixels.length / 4
          return {
            luminance: luminance / count,
            clipped: clipped / count,
            stats: scene.diagnostics(),
            glError: gl.getError(),
            jpg: capture.toDataURL('image/jpeg', 0.95).split(',')[1],
          }
        }
      },
      { quality: Number(process.env.QUALITY ?? 2), mapId: process.env.MAP_ID || 'orne' },
    )
    await page.waitForLoadState('networkidle')
    const samples = {}
    for (const name of [
      'clear-hangar',
      'clear-front',
      'clear-rear',
      'clear-driver',
      'rain-rear',
      'dusk-rear',
      'night-rear',
      'night-driver',
      'night-front',
      'night-commander',
      'night-hangar',
    ]) {
      const { luminance, clipped, glError, jpg, stats } = await page.evaluate(
        (name) => window.lighting(name),
        name,
      )
      assert.deepEqual(errors, [])
      assert.equal(glError, 0, name)
      samples[name] = luminance
      console.log(
        name,
        'moyenne',
        luminance.toFixed(2),
        'blanc saturé',
        (100 * clipped).toFixed(2) + '%',
        stats.calls,
        'appels',
        stats.textures,
        'textures',
      )
      if (dir) await writeFile(dir + '/' + name + '.jpg', Buffer.from(jpg, 'base64'))
      assert.ok(luminance > 10 && luminance < 235 && clipped < 0.15, name)
    }
    assert.ok(samples['clear-hangar'] > samples['night-hangar'])
    assert.ok(samples['clear-rear'] > samples['rain-rear'])
    assert.ok(samples['rain-rear'] > samples['night-rear'])
    await page.evaluate(() => window.clean())
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
