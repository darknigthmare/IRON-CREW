// Exercice local facultatif, depuis la racine du dépôt avec Playwright installé.
// Utilise les modules du jeu, le vrai pipeline WebGL et les téléchargements du banc.
const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { readFile, mkdir } = require('node:fs/promises')
const assert = require('node:assert/strict')
;(async () => {
  const samples = Number(process.env.SAMPLES || 6)
  assert.ok([6, 30, 120, 300].includes(samples))
  const output = resolve(process.argv[2] || 'build/benchmark')
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({
      viewport: samples === 6 ? { width: 384, height: 216 } : { width: 720, height: 405 },
      acceptDownloads: true,
    })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
      if (message.text().startsWith('Parcours · ')) console.log(message.text())
    })
    await page.route('http://benchmark.test/**', async (request) => {
      const file = new URL(request.request().url()).pathname
      if (file === '/')
        return request.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><section id="game"></section><div id="overlay"></div><div id="menu"></div>',
        })
      if (/^\/src\/crew\/[\w-]+\.glb$/.test(file))
        return request.fulfill({ contentType: 'model/gltf-binary', path: resolve('.' + file) })
      if (/^\/src\/textures\/[\w-]+\.webp$/.test(file)) {
        const bytes = await readFile(resolve('.' + file))
        return request.fulfill({
          contentType: 'text/javascript',
          body: 'export default "data:image/webp;base64,' + bytes.toString('base64') + '"',
        })
      }
      if (!/^\/(src|node_modules\/three)\/[\w./-]+\.js$/.test(file)) return request.abort()
      return request.fulfill({ contentType: 'text/javascript', path: resolve('.' + file) })
    })
    await page.goto('http://benchmark.test/')
    await page.evaluate(async () => {
      window.closeBench = (await import('/src/benchmark.js')).openBenchmark()
      const progress = document.querySelector('#bench-status')
      new MutationObserver(() => console.log('Parcours · ' + progress.textContent)).observe(progress, {
        childList: true,
      })
    })
    await page.locator('#bench-label').fill('Chromium · contrôle local')
    await page.locator('#bench-samples').selectOption(String(samples))
    await page.locator('#bench-run').click()
    await page.waitForFunction(
      () =>
        document.querySelector('#bench-files a') ||
        document.getElementById('bench-status')?.textContent.includes('incomplet'),
      null,
      { timeout: Math.max(480000, samples * 16000), polling: 300 },
    )
    assert.equal(
      await page.locator('#bench-files a').count(),
      1,
      await page.locator('#bench-status').textContent(),
    )
    const files = page.locator('#bench-files a,#bench-results a')
    assert.equal(await files.count(), 10)
    let report
    for (const anchor of await files.all()) {
      const [file] = await Promise.all([page.waitForEvent('download'), anchor.click()])
      const name = file.suggestedFilename()
      const path = resolve(output, name)
      await file.saveAs(path)
      const contents = await readFile(path)
      if (name.endsWith('.json')) report = JSON.parse(contents)
      else {
        assert.equal(contents.toString('ascii', 1, 4), 'PNG')
        assert.ok(contents.length > 5000)
      }
    }
    assert.equal(report.runs.length, 3)
    for (const row of report.runs) {
      assert.equal(row.frameMs.n, report.samples)
      assert.ok(row.frameMs.p50 > 0 && row.frameMs.p99 >= row.frameMs.p95)
      assert.ok(row.buffers.peakBytes > 1e6 && row.triangles.p50 > 1000)
      assert.equal(row.captures.length, 3)
      console.log(
        row.preset,
        row.adapter.kind,
        row.width,
        row.height,
        row.frameMs,
        'peak',
        row.buffers.peakBytes,
      )
    }
    // Une fermeture en cours de chargement doit également libérer le canevas.
    await page.locator('#bench-run').click()
    await page.waitForSelector('#bench-view canvas', { state: 'attached' })
    await page.evaluate(() => window.closeBench())
    await page.waitForFunction(
      () => document.querySelectorAll('#bench-view canvas,#bench-results a,#bench-files a').length === 0,
    )
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})()
