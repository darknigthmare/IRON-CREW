// Exercice WebGL et IndexedDB. Seule la panne est injectée, au poste tireur.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
;(async () => {
  const { createServer } = await import('../server.js')
  const host = await createServer({ dev: true })
  host.server.listen(0, '127.0.0.1')
  await once(host.server, 'listening')
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1080, height: 722 } })
    const errors = []
    p.setDefaultTimeout(155000)
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 200))
    })
    await p.addInitScript(() =>
      localStorage.setItem('iron04.options', JSON.stringify({ boarding: false, mute: true, quality: 0 })),
    )
    await p.goto('http://127.0.0.1:' + host.server.address().port + '/')
    const click = (key) =>
      p
        .locator('[data-act="' + key + '"]')
        .first()
        .click()
    await p.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const tick = Play.prototype.tick
      Play.prototype.tick = function (now) {
        window.run = this
        tick.call(this, now)
      }
    })
    await click('solo')
    await click('traverse')
    assert.match(await p.locator('.atlas-caption').innerText(), /256/)
    assert.match(await p.locator('[data-scale=sector]').innerText(), /16/)
    await click('branch')
    await click('role:gunner')
    await click('deploy')
    await p.waitForFunction(() => window.run?.s.time > 0.55)
    const { time, txt } = await p.evaluate(async () => {
      const { breakdown, say } = await import('/src/mission-flow.js')
      const s = run.s
      if (s.mapId !== 'chaine' || !s.branch) throw Error('Mauvais parcours')
      breakdown(s, 'tracks')
      say(s, 'driver', 'Arrêt pour inspection des chenilles.')
      return { time: s.time, txt: s.radio.at(-1).text }
    })
    await p.waitForFunction((t) => run.s.time > t + 0.45, time)
    await p.keyboard.press('1')
    await p.waitForFunction(() => run.role === 'driver')
    await p.keyboard.press('Escape')
    await click('archive')
    await p.waitForFunction(() => document.querySelector('#notice').textContent.includes('enregistré'))
    await p.reload()
    await click('career')
    await click('archives')
    await p.locator('[data-act^="film:"]').first().click()
    await p.waitForSelector('#markers')
    assert.match(await p.locator('#markers option:checked').innerText(), /chenilles/)
    assert.equal(await p.locator('#angle').inputValue(), 'gunner')
    assert.ok(Math.abs(+(await p.locator('#seek').inputValue()) - time) < 0.15)
    await p.waitForSelector('#filmRadio:not(:empty)')
    assert.ok((await p.locator('#filmRadio').innerText()).includes(txt))
    await p.selectOption('#markers', { index: 0 })
    assert.ok(+(await p.locator('#seek').inputValue()) < time)
    await click('exitCinema')
    await p.waitForSelector('[data-act^="film:"]')
    assert.deepEqual(errors, [])
    console.log('La Chaîne, archive locale, reprise au marqueur, poste et radio vérifiés après rechargement.')
  } finally {
    await b.close()
    await host.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
