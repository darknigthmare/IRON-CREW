const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')
;(async () => {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1024, height: 576 } })
    p.setDefaultTimeout(120000)
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200))
    })
    await p.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 1, boarding: true, mute: true, shake: false }),
      ),
    )
    await p.goto('http://127.0.0.1:' + service.server.address().port + '/')
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]')
        .first()
        .click()
        .then(() => console.log(a))
    await p.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const board = Play.prototype.board
      Play.prototype.board = function (dt) {
        window.session = this
        if (window.stopAt !== null) this.view.boarding = window.stopAt ?? 0.3
        return board.call(this, window.stopAt === null ? dt : 0)
      }
    })
    await click('solo')
    await click('deploy')
    await p.waitForFunction(() => window.session?.view.boarding > 0)
    const dir = process.env.IRON_SHOTS
    if (dir) {
      mkdirSync(dir, { recursive: true })
      for (const time of (process.env.TIMES || '1.8,4.2,6.1,8.5,10.2,12.5,14.2,16').split(',').map(Number)) {
        await p.evaluate((t) => {
          window.stopAt = t
        }, time)
        await p.waitForFunction((t) => window.session.view.boarding === t, time)
        await p.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
            ),
        )
        await p.screenshot({ path: dir + '/t' + time + '.jpg', quality: 94 })
        console.log(time)
      }
    }
    assert.equal(await p.evaluate(() => session.s.time), 0)
    await click('skipBoard')
    await p.waitForFunction(() => session.view.boarding === undefined && session.s.time > 0)
    assert.equal(await p.evaluate(() => session.role), 'driver')
    assert.deepEqual(errors, [])
    console.log('Embarquement, horloge arrêtée et prise de poste contrôlés.')
  } finally {
    await b.close()
    await service.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
