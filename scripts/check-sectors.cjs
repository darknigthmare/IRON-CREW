// Essai autonome après npm run portable. Playwright et Chromium requis.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ viewport: { width: 1280, height: 850 }, offline: true })
    const errors = []
    const url = 'http://localhost/jeu'
    page.setDefaultTimeout(90000)
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 480))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (req) => {
      if (/^http/.test(req.url()) && req.url() !== url) errors.push(req.url())
    })
    await page.route(url, (r) =>
      r.fulfill({ path: 'build/IRON-CREW.html', contentType: 'text/html; charset=utf-8' }),
    )
    await page.addInitScript(() => {
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ boarding: false, quality: 0, touch: false, mute: true, shake: false }),
      )
      const p = WebGL2RenderingContext.prototype,
        original = p.fenceSync
      window.drawn = 0
      p.fenceSync = function (...args) {
        window.drawn++
        return original.apply(this, args)
      }
    })
    await page.goto(url)
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    const frame = async () => {
      await page.waitForFunction((n) => window.drawn > n, await page.evaluate(() => window.drawn), {
        polling: 200,
      })
    }
    const label = () => page.locator('.map').getAttribute('aria-label')
    const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('iron04.mission-v1')).s)
    await click('solo')
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.sectors img')].every((i) => i.naturalWidth > 100),
    )
    await click('sector:cimes')
    await click('branch')
    await page.selectOption('#operation', 'echo')
    assert.match(await label(), /Cimes de Sagne.*Col Blanc.*La Mine.*La Mine.*Retour/)
    assert.equal(await page.locator('#weather option:checked').innerText(), 'Neige')
    await click('role:commander')
    await click('deploy')
    await frame()
    await page.keyboard.press('m')
    await page.locator('.chart').waitFor()
    assert.match(await label(), /Cimes de Sagne/)
    assert.equal(await page.locator('.fork').getAttribute('aria-pressed'), 'true')
    await click('branch')
    await frame()
    await page.keyboard.press('Escape')
    await click('save')
    const s = await save()
    assert.equal(s.mapId, 'cimes')
    assert.equal(s.branch, false)
    await click('photo')
    await page.selectOption('#angle', 'aerial')
    await frame()
    await click('exitCinema')
    await click('leave')
    await click('solo')
    await click('sector:delta')
    await click('custom')
    await click('stop:3')
    assert.match(await label(), /Capitainerie/)
    await click('applyRules')
    await click('deploy')
    await frame()
    await page.keyboard.press('m')
    await page.locator('.chart').waitFor()
    assert.match(await label(), /Delta des Forges.*Capitainerie/)
    await click('leave')
    await click('solo')
    await click('restore')
    await frame()
    await page.keyboard.press('b')
    await frame()
    await page.keyboard.press('Escape')
    await click('save')
    const restored = await save()
    assert.equal(restored.mapId, 'cimes')
    assert.ok(restored.time > s.time)
    assert.equal(restored.branch, true)
    await click('leave')
    await page.setViewportSize({ width: 375, height: 812 })
    await click('aim')
    await click('foldMap')
    for (const id of ['orne', 'cimes', 'delta']) {
      await click('sector:' + id)
      assert.ok(await page.locator('.map').isVisible())
      assert.ok(await page.locator('.panel').evaluate((p) => p.scrollWidth <= p.clientWidth))
    }
    await click('back')
    await click('career')
    assert.equal(await page.locator('[data-act="sector:delta"]').getAttribute('aria-pressed'), 'true')
    assert.deepEqual(errors, [])
    console.log(
      'Trois cartes hors ligne, météo, bifurcation, photo aérienne, éditeur, reprise intercartes et mobile validés.',
    )
  } finally {
    await b.close()
  }
})()
