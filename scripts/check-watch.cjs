// Exécute la commande réelle de chaque poste sous Chromium. L'horloge
// commandée dissocie le rendu du navigateur des pas de physique à 60 Hz.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  const errors = []
  let browser, page
  const shot = async (name) => {
    if (!process.env.IRON_SHOTS) return
    mkdirSync(process.env.IRON_SHOTS, { recursive: true })
    await page.screenshot({ path: process.env.IRON_SHOTS + '/' + name + '.jpg', quality: 94 })
  }
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    page = await browser.newPage({ viewport: { width: 1184, height: 690 } })
    page.setDefaultTimeout(110000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 320))
    })
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({
          quality: 0,
          help: 0,
          mute: true,
          boarding: true,
          shake: false,
          captions: false,
          touch: false,
        }),
      ),
    )
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const tick = Play.prototype.tick
      const draw = Play.prototype.frame
      Play.prototype.frame = function () {
        window.session = this
        if (!window.drawScene || this.ended || this.paused) return
        window.drawScene = false
        draw.call(this, performance.now())
      }
      Play.prototype.tick = function () {}
      window.advance = (n) => {
        if (session.paused) throw Error('Session en pause')
        for (let i = 0; i < n; i++) tick.call(session, session.last + 100)
        return session.s
      }
      window.preview = () => {
        window.drawScene = true
        session.frame()
      }
    })
    const act = (name) =>
      page
        .locator('[data-act="' + name + '"]')
        .first()
        .click()
    const advance = (n) => page.evaluate((n) => window.advance(n), n)
    const key = (k) => page.keyboard.press(k)
    await act('aim')
    await act('deploy')
    await page.waitForFunction(() => window.session && !session.paused)
    await key('n')
    assert.equal((await advance(8)).access.steps.driver, 1)
    await key('n')
    await advance(8)
    await page.keyboard.down('Shift')
    await advance(2)
    await page.keyboard.up('Shift')
    assert.equal((await advance(10)).access.lids.driver, 1)
    await page.keyboard.down('Shift')
    await advance(8)
    await page.keyboard.up('Shift')
    const held = (await advance(5)).access.lids.driver
    assert.ok(held > 0 && held < 1)
    assert.equal((await advance(6)).access.lids.driver, held)
    await page.keyboard.down('Shift')
    await advance(20)
    await page.keyboard.up('Shift')
    assert.equal((await advance(1)).access.lids.driver, 0)
    console.log('Marchepied et sangle à mi-course', held)
    await key('e')
    assert.ok((await advance(20)).access.crossings.driver.exit)
    assert.ok(!(await advance(95)).access.crossings.driver)
    await key('e')
    assert.equal((await advance(20)).access.crossings.driver.exit, false)
    await advance(100)
    assert.ok(await page.evaluate(() => !session.walker && !session.s.access.crossings.driver))
    await key('Escape')
    for (const [weather, fault] of [
      ['night', 'none'],
      ['rain', 'weak'],
    ]) {
      await page.selectOption('#trial-sky', weather)
      await page.selectOption('#trial-fault', fault)
      await act('trial')
      await key('f')
      await page.keyboard.down('w')
      const s = await advance(45)
      await page.keyboard.up('w')
      assert.ok(s.trial.done && s.guide.reconfirm)
      console.log(weather, fault, s.trial.distance)
      await page.evaluate(() => window.preview())
      await shot(weather)
      await key('Escape')
    }
    assert.equal(await page.locator('.logbook tbody tr').count(), 2)
    await page.locator('.logbook table').scrollIntoViewIfNeeded()
    await shot('banc')
    await act('pinFilm')
    await page.locator('.event-clip').first().click()
    await page.locator('#compare').check()
    await page.locator('#seek').evaluate((slider) => {
      slider.value = Number(slider.max) - 0.5
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await page.waitForFunction(
      () =>
        Math.abs(
          Number(document.querySelector('#camera-labels').dataset.time) -
            Number(document.querySelector('#seek').max) +
            0.5,
        ) < 0.03,
    )
    // L’épingle restaure maintenant le poste de conduite en vue principale.
    assert.equal(await page.locator('#angle').inputValue(), 'driver')
    assert.equal(await page.locator('#second').inputValue(), 'outside')
    assert.match(await page.locator('#review output').innerText(), /Guide perdu/)
    await shot('duo')
    console.log('Extrait épinglé, analyse et comparaison simultanée')
    await act('exitCinema')
    await act('fitFilm')
    const frame = async () => Number(await page.locator('#review output').getAttribute('data-frame'))
    await page.waitForFunction(() => document.querySelector('#review output')?.dataset.frame)
    const f0 = await frame()
    await page.click('#nextPose')
    await page.waitForFunction(
      (f) => Number(document.querySelector('#review output')?.dataset.frame) === f + 1,
      f0,
    )
    if (process.env.IRON_REFERENCE) {
      await page.locator('#fitCover').check()
      await page.setInputFiles('#referenceFile', process.env.IRON_REFERENCE)
      await page.waitForFunction(() => document.querySelector('#poseDistance').textContent.includes(' mm'))
      assert.match(await page.locator('#referenceOpen').textContent(), /Retirer/)
      console.log(await page.locator('#poseDistance').textContent())
      await page.locator('#referenceOpen').click()
      assert.equal(await page.locator('#poseDistance').textContent(), '')
    }
    await shot('contacts')
    await page.selectOption('#fitSeat', 'gunner')
    await page.locator('#boardEyes').check()
    await page.click('#prevPose')
    await page.waitForFunction(
      (f) => Number(document.querySelector('#review output')?.dataset.frame) === f,
      f0,
    )
    await shot('yeux')
    await act('exitCinema')
    assert.equal(await page.evaluate(() => session.stops.length), 2)
    assert.deepEqual(errors, [])
    console.log('Examen des contacts avant/arrière, changement de poste et retour en pause réussis.')
  } catch (e) {
    if (page) await shot('erreur')
    throw e
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
