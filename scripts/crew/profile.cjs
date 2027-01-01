const { chromium } = require('playwright')
const { writeFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
// Profil SwiftShader contrôlé du poste tireur. Voir docs/EQUIPAGE.md.
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: [
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--js-flags=--expose-gc',
      '--enable-precise-memory-info',
    ],
  })
  try {
    const page = await b.newPage({ viewport: { width: 720, height: 405 }, offline: true })
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    page.on('pageerror', console.log)
    await page.route('http://localhost:3000/**', (r) => {
      if (new URL(r.request().url()).pathname !== '/') {
        console.log('external', r.request().url())
        return r.abort()
      }
      return r.fulfill({ path: process.argv[2] || 'build/IRON-CREW.html', contentType: 'text/html' })
    })
    await page.addInitScript(() => {
      let seed = 444
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ boarding: false, quality: 1, help: 0, mute: true, shake: false }),
      )
      const p = WebGL2RenderingContext.prototype
      window.metrics = []
      for (const key of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
        const orig = p[key]
        p[key] = function (...args) {
          window.calls = (window.calls || 0) + 1
          return orig.apply(this, args)
        }
      }
      const orig = p.fenceSync
      p.fenceSync = function (...args) {
        window.metrics.push({ calls: window.calls || 0, t: performance.now() })
        window.calls = 0
        return orig.apply(this, args)
      }
    })
    await page.goto('http://localhost:3000/')
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        window.metrics = []
        window.begin = performance.now()
        document.querySelector('[data-act=solo]').click()
        document.querySelector('[data-act="role:gunner"]').click()
        document.querySelector('[data-act=deploy]').click()
      })
      await page.waitForFunction(() => window.metrics.length >= 16, null, { timeout: 120000, polling: 200 })
      // Quinze intervalles réels, dont trois de chauffe. Seule la page
      // existante soumet des images. Ne pas créer de seconde boucle WebGL.
      if (process.env.IRON_PROFILE_DIR) {
        const dir = process.env.IRON_PROFILE_DIR
        mkdirSync(dir, { recursive: true })
        const csv = await page.evaluate(() => {
          const seq = window.metrics.slice(0, 16)
          return seq
            .slice(1)
            .map((m, k) => [m.t - seq[k].t, m.calls].join(','))
            .join('\n')
        })
        writeFileSync(join(dir, 'gunner-' + (i + 1) + '.csv'), 'frame_ms,draw_calls\n' + csv + '\n')
      }
      console.log(
        JSON.stringify(
          await page.evaluate(() => {
            const t = window.metrics.slice(3, 16)
            return {
              start: Math.round(window.metrics[0].t - window.begin),
              frames: t.slice(1).map((v, i) => Math.round(v.t - t[i].t)),
              heap: Math.round(performance.memory.usedJSHeapSize / 1048576),
              calls: t.at(-1).calls,
            }
          }),
        ),
      )
      await page.keyboard.press('Escape')
      await page.locator('[data-act=leave]').click()
    }
  } finally {
    await b.close()
  }
})()
