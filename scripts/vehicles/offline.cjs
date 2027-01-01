// Run after npm run portable:collection with Playwright available.
// Only the initial document is supplied, all networking remains disabled.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ offline: true, viewport: { width: 1240, height: 800 } })
    const errors = []
    page.setDefaultTimeout(45000)
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('request', (req) => {
      if (/^https?:/.test(req.url()) && req.url() !== 'http://localhost/portable.html') errors.push(req.url())
    })
    const click = (selector) => page.locator(selector).first().click()
    const ready = () => page.waitForSelector('[data-m=fit]:enabled')
    await page.route('http://localhost/portable.html', (r) =>
      r.fulfill({ path: 'build/IRON-CREW-MUSEE.html', contentType: 'text/html; charset=utf-8' }),
    )
    await page.goto('http://localhost/portable.html')
    const hashes = await page.evaluate(async () => {
      const result = {}
      for (const node of document.querySelectorAll('[id^=iron-model-]')) {
        const bytes = Uint8Array.fromBase64(node.textContent)
        const glb = await new Response(
          new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
        const hash = await crypto.subtle.digest('SHA-256', glb)
        result[node.id.slice(11)] = Array.from(new Uint8Array(hash), (v) =>
          v.toString(16).padStart(2, '0'),
        ).join('')
      }
      return result
    })
    assert.equal(Object.keys(hashes).length, 30)
    for (const [id, digest] of Object.entries(hashes))
      assert.equal(
        digest,
        createHash('sha256')
          .update(fs.readFileSync('public/models/' + id + '.glb'))
          .digest('hex'),
      )
    console.log('All 30 inline models byte-for-byte identical')
    await click('[data-act=museum]')
    await ready()
    for (const i of [0, 6, 27]) {
      if (i) {
        await click('[data-index="' + i + '"]')
        await ready()
      }
      await click('[data-m=enter]')
      await click('[data-m=next-seat]')
      console.log(i, await page.locator('.mu-seat-title strong').innerText())
      await click('[data-m=leave]')
    }
    await click('[data-m=exit]')
    await click('[data-act=solo]')
    await click('[data-act=deploy]')
    await page.waitForSelector('#game:not([hidden])')
    assert.deepEqual(errors, [])
    console.log('OK local HTML, HTTP intercepted offline, 3 visits, solo and no network')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
