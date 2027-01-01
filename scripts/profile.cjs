const { chromium } = require('playwright')
const { resolve } = require('node:path')
const source = resolve(process.argv[2] || 'build/IRON-CREW.html')
const native = process.env.CHROMIUM || undefined
// Compare portable files with the same Chromium binary, viewport, seed,
// software WebGL backend and settings. The simulator is left unmodified.
;(async () => {
  const b = await chromium.launch({
    executablePath: native,
    args: ['--enable-unsafe-swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'],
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
      return r.fulfill({ path: source, contentType: 'text/html' })
    })
    await page.addInitScript(() => {
      let seed = 444
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 1, help: 0, mute: true, shake: false }),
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
    const rows = []
    console.log({ source, chromium: b.version() })
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        window.metrics = []
        window.begin = performance.now()
        document.querySelector('[data-act=garage]').click()
      })
      await page.waitForFunction(() => window.metrics.length >= 16, null, { timeout: 120000, polling: 200 })
      const run = await page.evaluate(() => {
        const t = window.metrics.slice(3, 16)
        return {
          start: Math.round(window.metrics[0].t - window.begin),
          frames: t.slice(1).map((v, i) => Math.round(v.t - t[i].t)),
          heap: Math.round(performance.memory.usedJSHeapSize / 1048576),
          calls: t.at(-1).calls,
        }
      })
      rows.push(...run.frames)
      console.log(run)
      await page.keyboard.press('Escape')
      await page.locator('[data-act=leave]').click()
    }
    rows.sort((a, b) => a - b)
    const middle = rows.length / 2
    console.log({
      samples: rows.length,
      median: (rows[middle - 1] + rows[middle]) / 2,
      p95: rows[Math.ceil(0.95 * rows.length) - 1],
      max: rows.at(-1),
    })
  } finally {
    await b.close()
  }
})()
