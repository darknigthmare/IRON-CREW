// Exercice hors connexion du menu de patrouille et d’une vraie reprise en
// cours de ravitaillement. Générer d’abord la page avec npm run portable.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { createSim, step } = require('../src/sim.js')
const { mkdirSync } = require('node:fs')

async function patrol() {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ viewport: { width: 1366, height: 900 }, offline: true })
    page.setDefaultTimeout(120000)
    const errors = []
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 800))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    const url = 'http://localhost/jeu'
    await page.route(url, (r) =>
      r.fulfill({ path: 'build/IRON-CREW.html', contentType: 'text/html; charset=utf-8' }),
    )
    await page.addInitScript(() => {
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ boarding: false, quality: 0, touch: false, mute: true, shake: false }),
      )
      window.framesDone = 0
      const gl = WebGL2RenderingContext.prototype,
        fence = gl.fenceSync
      gl.fenceSync = function (...args) {
        window.framesDone++
        return fence.apply(this, args)
      }
    })
    await page.goto(url)
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    const frame = () => page.waitForFunction(() => window.framesDone > 0, null, { polling: 200 })
    const picture = async (name) => {
      if (!process.env.IRON_SHOTS) return
      mkdirSync(process.env.IRON_SHOTS, { recursive: true })
      await page.screenshot({ path: process.env.IRON_SHOTS + '/' + name + '.jpg', quality: 94 })
    }
    await click('solo')
    await page.evaluate(() => document.fonts.ready)
    for (const id of ['orne', 'delta', 'cimes']) {
      await click('sector:' + id)
      await click('longRoute:traversee')
      assert.equal(await page.locator('#operation').inputValue(), 'traversee')
      assert.match(await page.locator('.atlas-caption').innerText(), /64 km²/)
      assert.match(await page.locator('.fork').innerText(), /1[01]\s?\d{3} m/i)
      await picture(id)
      await click('longRoute:endurance')
      assert.match(await page.locator('.fork').innerText(), /2[03]\s?\d{3} m/i)
      await page.locator('[data-scale=local]').click()
      assert.equal(await page.locator('.map').getAttribute('data-local'), 'true')
      await page.locator('.map').click()
      assert.equal(await page.locator('.map').getAttribute('data-local'), 'false')
    }
    await picture('veille')
    await click('custom')
    await click('stop:7')
    assert.match(await page.locator('.map').getAttribute('aria-label'), /Observatoire/)
    await click('stop:4')
    assert.equal(await page.locator('.stops button[aria-pressed=true]').count(), 4)
    await click('applyRules')
    await click('back')
    // Sauvegarder la partie obtenue par la conduite IA. L'atelier s'achève
    // peu après la reprise et provoque un changement d'étape automatique.
    const s = createSim('mission', 'rain', { mapId: 'cimes', operation: 'endurance', branch: true })
    while (s.phase === 'playing' && !(s.goal.task === 'supply' && s.atStop > 7.72)) step(s, {}, 1 / 20)
    assert.equal(s.phase, 'playing')
    await page.evaluate(
      ([s, manual]) => {
        localStorage.setItem(
          'iron04.expedition-v1',
          JSON.stringify({ role: 'gunner', s, runId: 'patrouille' }),
        )
        localStorage.setItem(
          'iron04.mission-v1',
          JSON.stringify({ role: 'driver', s: manual, runId: 'manuel' }),
        )
      },
      [s, createSim()],
    )
    await click('solo')
    await click('autoRestore')
    await frame()
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('iron04.expedition-v1')).s.resupplied === 8,
    )
    await page.keyboard.press('m')
    await page.locator('.chart').waitFor()
    await page.locator('[data-scale=local]').click()
    await picture('reprise')
    const [automatic, manual] = await page.evaluate(() =>
      ['expedition-v1', 'mission-v1'].map((k) => JSON.parse(localStorage.getItem('iron04.' + k))),
    )
    assert.equal(automatic.s.stage, s.stage + 1)
    assert.equal(automatic.s.goal.label, 'Relais météo')
    assert.equal(automatic.s.branch, true)
    assert.equal(manual.runId, 'manuel')
    await click('leave')
    await click('aim')
    await click('role:commander')
    await page.evaluate(() => (window.framesDone = 0))
    await click('deploy')
    await frame()
    await page.keyboard.press('m')
    await page.selectOption('#destination', '7')
    await page.evaluate(() => (window.framesDone = 0))
    await click('visit')
    await frame()
    await page.waitForFunction(() => document.querySelector('#captions').textContent.includes('Observatoire'))
    await page.keyboard.press('m')
    await page.locator('.chart').waitFor()
    assert.equal(await page.locator('#destination').inputValue(), '7')
    await picture('destination')
    await click('leave')
    assert.deepEqual(errors, [])
    console.log(
      'Trois grandes cartes, deux échelles, huit haltes, reprise automatique et ordre de conduite vérifiés.',
    )
  } finally {
    await b.close()
  }
}
patrol().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
