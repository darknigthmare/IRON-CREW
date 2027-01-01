// Exercice local dans Chromium. Seule la réserve de temps du jeu est
// accélérée. La conduite, le diagnostic et les actions passent par la partie.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { once } = require('node:events')
const { mkdirSync } = require('node:fs')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  let browser, page
  const errors = []
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    page = await browser.newPage({ viewport: { width: 992, height: 620 } })
    page.setDefaultTimeout(120000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200))
    })
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 0, help: 2, boarding: false, mute: true, shake: false, touch: false }),
      ),
    )
    const click = (key) =>
      page
        .locator('[data-act="' + key + '"]')
        .first()
        .click()
    const shot = async (label) => {
      if (!process.env.IRON_SHOTS) return
      mkdirSync(process.env.IRON_SHOTS, { recursive: true })
      await page.screenshot({ path: process.env.IRON_SHOTS + '/' + label + '.jpg', quality: 90 })
    }
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      // Une vue par changement d'état suffit au contrôle logiciel WebGL.
      // L'horloge physique et les commandes continuent à 60 Hz.
      const frame = Play.prototype.frame
      Play.prototype.frame = function (now) {
        if (this.paused || this.ended) return
        const s = this.s
        const state = [s.stage, s.truckFault, s.hatchOpen, s.arrived, s.inspectorTime === 9].join('/')
        if (state !== this.lastScene || now - this.lastRender > 4500) {
          this.lastScene = state
          frame.call(this, now)
        } else this.animation = requestAnimationFrame(this.frame)
      }
      const tick = Play.prototype.tick
      Play.prototype.tick = function (now) {
        window.run = this
        if (!this.paused && this.s.interventions) {
          const s = this.s
          if (s.truckFault && s.truckDuty && s.hatchOpen) this.budget += 0.12
          else if (!s.hold && (!s.arrived || (s.goal.task === 'crossing' && s.crossing))) this.budget += 2
        }
        return tick.call(this, now)
      }
    })
    await click('solo')
    await click('interventions')
    await click('role:commander')
    await click('deploy')
    console.log('Déploiement dans le Delta.')
    await page.waitForFunction(() => window.run?.s.time > 0 && run.s.hold)
    assert.equal(
      await page.evaluate(() => run.s.interventions && run.role === 'commander' && run.s.mapId === 'delta'),
      true,
    )
    await page.keyboard.press('o')
    console.log('Ordre de marche transmis.')
    await page.waitForFunction(() => run.s.truckFault)
    console.log('Aurore en panne au pas de tir.')
    await page.keyboard.press('m')
    await page.waitForSelector('[data-act="field:human"]')
    await shot('ordres')
    await click('field:ai')
    await page.waitForFunction(() => run.s.truckDuty === 'ai' && !run.paused)
    assert.equal(await page.evaluate(() => run.s.inspectorTime), 0)
    await page.keyboard.press('f')
    await page.waitForFunction(() => run.s.inspectorTime > 0 || run.s.repairs === 1)
    await shot('surveillance')
    await page.waitForFunction(() => run.s.stage === 1 && run.s.arrived && run.s.truckSpeed < 0.6)
    assert.equal(await page.evaluate(() => !run.s.truckFault && run.s.repairs === 1), true)
    console.log('Inspection au capot, retour du tireur et redémarrage vérifiés.')
    await page.keyboard.press('m')
    await page.waitForSelector('[data-act="field:bac"]')
    await click('field:digue')
    await page.waitForFunction(() => run.s.stage === 2 && run.s.arrived)
    assert.equal(
      await page.evaluate(() => run.s.passedBridge && run.s.delay === 12 && run.s.truckLanes & 1),
      1,
    )
    await shot('semaphore')
    console.log('Passage par la digue vérifié pour les deux véhicules.')
    assert.deepEqual(errors, [])
  } catch (error) {
    if (page)
      console.error(
        await page.evaluate(() => ({
          screen: document.body.innerText.slice(0, 650),
          position: window.run?.s.z,
          objective: window.run?.s.objective,
          stage: window.run?.s.stage,
          paused: window.run?.paused,
        })),
        errors,
      )
    throw error
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
