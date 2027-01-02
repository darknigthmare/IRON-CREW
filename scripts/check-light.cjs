// Lumière avancée du profil Cinéma, comparée au même cadrage sans elle.
// IRON_SHOTS=dossier conserve les paires. SCENES=nuit,eau limite les vues.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')

const scenes = {
  nuit: { map: 'orne', weather: 'dusk', night: true, z: 712, orbit: { rotation: 0.9, tilt: 0.12, zoom: 9 } },
  pluie: { map: 'orne', weather: 'rain', z: 712, orbit: { rotation: 2.2, tilt: 0.05, zoom: 12 } },
  eau: { map: 'delta', weather: 'clear', water: true },
  bois: { map: 'orne', weather: 'dusk', z: 600, sun: true },
  poste: { map: 'orne', weather: 'clear', z: 712, role: 'loader' },
}

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  const dir = process.env.IRON_SHOTS
  if (dir) await mkdir(dir, { recursive: true })
  const wanted = (process.env.SCENES || Object.keys(scenes).join()).split(',')
  let browser
  const errors = []
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 864, height: 486 } })
    page.setDefaultTimeout(180000)
    page.on('pageerror', (e) => errors.push(e.stack))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    for (const map of new Set(wanted.map((name) => scenes[name].map))) {
      await page.evaluate(async (mapId) => {
        const { createScene } = await import('/src/play.js')
        const { createSim } = await import('/src/sim.js')
        const { terrainFor } = await import('/src/terrain.js')
        const terrain = terrainFor(mapId)
        const canvas = document.createElement('canvas')
        const prefs = { quality: 2, adaptive: false, advanced: true }
        const scene = createScene(canvas, prefs, mapId)
        scene.resize()
        const gl = canvas.getContext('webgl2')
        const copy = document.createElement('canvas')
        copy.width = canvas.width
        copy.height = canvas.height
        const ctx = copy.getContext('2d', { willReadFrequently: true })
        const sim = createSim('training', 'clear', { mapId })
        window.release = () => scene.dispose()
        // Première rive visible depuis la route, à hauteur d'homme.
        function shore() {
          for (let z = 700; z > -6000; z -= 20)
            for (const side of [-1, 1]) {
              const x = terrain.roadX(z)
              let wet = 0
              for (let d = 14; d < 70; d += 4)
                wet += terrain.height(x + side * d, z) < terrain.waterLevel - 0.1
              if (wet > 8) return { x: x + side * 15, z, side }
            }
          throw Error('Aucune rive')
        }
        window.shoot = (setup) => {
          const z = setup.z ?? 712
          const x = terrain.roadX(z)
          const s = {
            ...sim,
            weather: setup.weather,
            night: !!setup.night,
            x,
            z,
            y: terrain.height(x, z),
            engine: true,
            time: 23,
            yaw: Math.atan2(terrain.roadX(z - 6) - x, 6),
          }
          const view = { stable: true, pitch: -0.035, yaw: 0, optic: false, pairFirst: true }
          let walker
          if (setup.orbit) view.orbit = setup.orbit
          else if (setup.water) {
            const bank = shore()
            walker = { x: bank.x, z: bank.z, stride: 0 }
            Object.assign(s, { x: bank.x - bank.side * 15, z: bank.z, y: terrain.height(bank.x, bank.z) })
            view.yaw = bank.side * 0.75
            view.pitch = -0.07
          } else if (setup.sun) {
            walker = { x: x + 9, z: z + 8, stride: 0 }
            view.yaw = -0.76
            view.pitch = 0.04
          }
          const pictures = {}
          const pixels = {}
          // Compiler les deux variantes avant toute mesure.
          for (const mode of ['off', 'on', 'off', 'on']) {
            prefs.advanced = mode === 'on'
            // Quelques images suffisent à mélanger l'historique des rayons.
            const started = performance.now()
            for (let i = 0; i < 5; i++)
              scene.render({ ...s, time: s.time + i / 60 }, setup.role ?? 'outside', view, 1 / 60, walker)
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
            pictures[mode + 'Ms'] = (performance.now() - started) / 5
            scene.render({ ...s, time: s.time + 0.1 }, setup.role ?? 'outside', view, 1 / 60, walker)
            ctx.drawImage(canvas, 0, 0)
            pixels[mode] = ctx.getImageData(0, 0, copy.width, copy.height).data
            pictures[mode] = copy.toDataURL('image/jpeg', 0.95).split(',')[1]
          }
          let changed = 0,
            strongest = 0,
            black = 0,
            drift = 0
          for (let i = 0; i < pixels.on.length; i += 4) {
            const luma = (a) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
            const delta = luma(pixels.on) - luma(pixels.off)
            drift += delta
            if (Math.abs(delta) > 6) changed++
            strongest = Math.max(strongest, Math.abs(delta))
            if (luma(pixels.on) < 1 && luma(pixels.off) > 12) black++
          }
          const n = pixels.on.length / 4
          return {
            ...pictures,
            changed: changed / n,
            strongest,
            drift: drift / n,
            black,
            error: gl.getError(),
            pipeline: scene.diagnostics().pipeline,
          }
        }
      }, map)
      await page.waitForLoadState('networkidle')
      for (const name of wanted.filter((name) => scenes[name].map === map)) {
        const r = await page.evaluate((setup) => window.shoot(setup), scenes[name])
        console.log(
          name.padEnd(6),
          'pixels modifiés ' + (100 * r.changed).toFixed(1) + ' %',
          'écart max ' + r.strongest.toFixed(0),
          'dérive ' + r.drift.toFixed(2),
          'image ' + r.offMs.toFixed(0) + ' → ' + r.onMs.toFixed(0) + ' ms (rendu logiciel)',
        )
        if (dir)
          for (const mode of ['off', 'on'])
            await writeFile(dir + '/' + name + '-' + mode + '.jpg', Buffer.from(r[mode], 'base64'))
        assert.deepEqual(errors, [])
        assert.equal(r.error, 0, name)
        assert.equal(r.black, 0, name + ' : pixels éteints par la passe avancée')
        assert.ok(r.changed > 0.004 && r.strongest > 12, name + ' : effet invisible')
        assert.ok(Math.abs(r.drift) < 9, name + ' : exposition moyenne déplacée')
      }
      await page.evaluate(() => window.release())
    }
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
