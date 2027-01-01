// Essai WebGL réel de l'édition autonome. Aucun fichier distant.
const { chromium } = require('playwright')
const { mkdirSync } = require('node:fs')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const dir = 'build/crew'
    mkdirSync(dir, { recursive: true })
    const page = await b.newPage({ viewport: { width: 1280, height: 840 }, offline: true })
    const errors = []
    page.setDefaultTimeout(90000)
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    const shot = (name) => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })
    page.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('Chargement de la tenue'))
        errors.push(m.text().slice(-460))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    const url = 'http://localhost/jeu'
    page.on('request', (req) => {
      if (/^http/.test(req.url()) && req.url() !== url) errors.push(req.url())
    })
    await page.route(url, (r) =>
      r.fulfill({ path: 'build/IRON-CREW.html', contentType: 'text/html; charset=utf-8' }),
    )
    await page.addInitScript(() => {
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ boarding: false, quality: 1, touch: false, help: 2, mute: true, shake: false }),
      )
      const gl = WebGL2RenderingContext.prototype
      const old = gl.fenceSync
      window.framesDrawn = 0
      gl.fenceSync = function (...args) {
        window.framesDrawn++
        return old.apply(this, args)
      }
    })
    const frames = async (count) => {
      const next = await page.evaluate((n) => window.framesDrawn + n, count)
      await page.waitForFunction((n) => window.framesDrawn >= n, next, { polling: 200 })
    }
    await page.goto(url)
    await click('solo')
    assert.equal(await page.locator('.seats img').count(), 4)
    await click('role:commander')
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.seats img')].every((i) => i.naturalWidth > 100),
    )
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(280)
    await shot('briefing')
    await page.setViewportSize({ width: 375, height: 750 })
    await click('vehicle:belierA')
    assert.equal(await page.locator('.seats img').count(), 3)
    assert.equal(await page.locator('.seats button[data-act="role:loader"]').count(), 0)
    await page.locator('.seats').scrollIntoViewIfNeeded()
    await page.waitForTimeout(280)
    await shot('mobile')
    assert.ok(await page.locator('.panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await click('vehicle:belier')
    await page.setViewportSize({ width: 840, height: 525 })
    await click('deploy')
    await page.waitForSelector('#scene[data-pipeline]')
    await frames(3)
    for (const [key, expected] of [
      ['l', 'Allure normale'],
      ['x', 'Autoriser le tir'],
      ['o', 'Marche / halte'],
    ]) {
      await page.keyboard.press(key)
      await page.waitForFunction(
        (text) => document.querySelector('#guidance').textContent.includes(text),
        expected,
      )
    }
    await frames(2)
    await shot('chef')
    await page.keyboard.press('Escape')
    await page.locator('.seats').waitFor()
    const roles = await page.locator('.seats button').allInnerTexts()
    assert.equal(roles.filter((t) => t.includes('IA')).length, 3)
    console.log(roles)
    await page.waitForTimeout(280)
    await shot('equipe')
    await click('photo')
    for (const role of ['driver', 'gunner', 'commander', 'loader']) {
      await page.selectOption('#angle', 'portrait-' + role)
      await frames(2)
      await shot(role)
    }
    await click('exitCinema')
    await click('role:gunner')
    await frames(2)
    await page.keyboard.press('Escape')
    await click('map')
    assert.ok((await page.locator('.log').textContent()).includes('Tir suspendu'))
    assert.deepEqual(errors, [])
    console.log('Quatre portraits, clavier, relais et journal hors connexion validés.')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
