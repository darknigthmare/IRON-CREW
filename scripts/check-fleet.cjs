// Exécuter avec Playwright après npm run portable. L'usure du châssis
// provient d'une campagne fictive terminée, sans toucher au profil du joueur.
const { chromium } = require('playwright')
const { mkdirSync } = require('node:fs')
const assert = require('node:assert/strict')
const { createSim, step } = require('../src/sim.js')
const { freshLog, record } = require('../src/career.js')
;(async () => {
  const log = freshLog()
  const mission = createSim('mission', 'clear', { operation: 'escorte', mapId: 'cimes' })
  while (mission.phase === 'playing' && mission.deliveries === 0) step(mission, {}, 1 / 20)
  assert.equal(mission.deliveries, 1)
  const prior = createSim('mission', 'clear', { operation: 'bastion', mapId: 'orne' })
  while (prior.phase === 'playing') {
    const skip = prior.canBypass && !prior.repair
    step(prior, skip ? { commander: { actions: ['mark'] } } : {}, 1 / 20)
  }
  assert.equal(prior.phase, 'won')
  assert.ok(prior.systems.tracks < 0.6)
  record(log, { s: prior, role: 'driver', duty: { driver: prior.time }, runId: 'retour' })
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const p = await browser.newPage({ offline: true, viewport: { width: 1366, height: 900 } })
    const failures = []
    p.on('pageerror', (e) => failures.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') failures.push(m.text().slice(0, 200))
    })
    p.setDefaultTimeout(120000)
    const url = 'http://localhost/parc'
    await p.route(url, (r) =>
      r.fulfill({ path: 'build/IRON-CREW.html', contentType: 'text/html;charset=utf-8' }),
    )
    await p.addInitScript(
      ({ log, mission }) => {
        localStorage.setItem(
          'iron04.options',
          JSON.stringify({ boarding: false, quality: 0, help: 2, mute: true, shake: false }),
        )
        localStorage.setItem('iron04.stats', JSON.stringify(log))
        localStorage.setItem(
          'iron04.mission-v1',
          JSON.stringify({ s: mission, role: 'driver', runId: 'aurore' }),
        )
      },
      { log, mission },
    )
    await p.goto(url)
    const click = (key) =>
      p
        .locator('[data-act="' + key + '"]')
        .first()
        .click()
    const key = (k) => p.keyboard.press(k)
    const picture = async (tag) => {
      if (!process.env.IRON_SHOTS) return
      mkdirSync(process.env.IRON_SHOTS, { recursive: true })
      await p.screenshot({ path: process.env.IRON_SHOTS + '/' + tag + '.jpg', quality: 94 })
    }
    await click('career')
    await click('tab:park')
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await p.locator('.book').count(), 2)
    await picture('parc')
    for (const width of [375, 820, 1280]) {
      await p.setViewportSize({ width, height: 820 })
      assert.ok(await p.locator('.panel').evaluate((el) => el.scrollWidth <= el.clientWidth), 'parc ' + width)
    }
    await click('back')
    await click('settings')
    await p.locator('[data-pref="persistentWear"]').check({ force: true })
    await click('back')
    await click('solo')
    await click('longRoute:escorte')
    assert.equal(await p.locator('#operation').inputValue(), 'escorte')
    await picture('briefing')
    await click('restore')
    await p.waitForSelector('#game:not([hidden])')
    await key('v')
    await p.waitForSelector('#optic.rear:not([hidden])')
    await picture('arriere')
    await key('m')
    await p.locator('.chart').waitFor()
    assert.match(await p.locator('.brief').innerText(), /1\s?\/\s?2 LIVRAISONS/i)
    await click('leave')
    await click('career')
    await click('tab:park')
    await click('maintain:belier')
    await p.waitForSelector('#game:not([hidden])')
    await key('Escape')
    await p.waitForSelector('[data-act=park]')
    assert.ok(
      await p
        .locator('.meters meter')
        .nth(1)
        .evaluate((el) => el.value < 60),
    )
    await picture('atelier')
    await click('resume')
    // Marche lente vers le flanc droit, depuis la place du mécanicien.
    await p.keyboard.down('w')
    try {
      await p.waitForFunction(() => document.querySelector('#guidance').textContent.includes('Chenilles · R'))
    } finally {
      await p.keyboard.up('w')
    }
    await key('r')
    await p.waitForFunction(
      () => JSON.parse(localStorage.getItem('iron04.stats')).fleet.belier.services === 1,
    )
    await key('Escape')
    await click('park')
    assert.equal(
      await p
        .locator('.book')
        .first()
        .locator('meter')
        .nth(1)
        .evaluate((el) => el.value),
      100,
    )
    await click('back')
    await click('solo')
    await click('deploy')
    await p.waitForSelector('#game:not([hidden])')
    await key('Escape')
    await click('save')
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('iron04.mission-v1')).s)
    assert.equal(saved.systems.tracks, 1)
    assert.equal(saved.systems.engine, prior.systems.engine)
    // Une défaite n'efface ni la sauvegarde manuelle ni la possibilité
    // de reprendre la même partie avec son identifiant.
    await click('leave')
    await p.evaluate(() => {
      const slot = JSON.parse(localStorage.getItem('iron04.mission-v1'))
      slot.s.time = slot.s.deadline - 0.1
      localStorage.setItem('iron04.mission-v1', JSON.stringify(slot))
    })
    await click('solo')
    await click('restore')
    await p.waitForFunction(() => document.querySelector('#heading')?.textContent === 'Mission échouée')
    assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('iron04.mission-v1'))?.runId))
    await click('leave')
    await click('solo')
    await p.locator('[data-act=restore]').waitFor()
    assert.deepEqual(failures, [])
    console.log(
      'Parc sur trois formats, choix d’Aurore, vue arrière, retour atelier, révision à pied et usure au départ suivant vérifiés.',
    )
  } finally {
    await browser.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
