// Exerce les commandes du jeu dans Chromium, y compris le clic sur le
// pupitre 3D et le dessin après un changement d'échelle de la carte.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')

async function check() {
  const { createServer } = await import('../server.js')
  const server = await createServer({ dev: true })
  const errors = []
  let browser
  try {
    server.server.listen(0, '127.0.0.1')
    await once(server.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 1080, height: 660 } })
    page.setDefaultTimeout(75000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({
          quality: 0,
          help: 0,
          mute: true,
          boarding: false,
          shake: false,
          captions: false,
          touch: false,
        }),
      ),
    )
    const shot = async (name) => {
      if (!process.env.IRON_SHOTS) return
      mkdirSync(process.env.IRON_SHOTS, { recursive: true })
      await page.screenshot({ path: process.env.IRON_SHOTS + '/' + name + '.jpg', quality: 94 })
    }
    await page.goto('http://127.0.0.1:' + server.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const tick = Play.prototype.tick
      const frame = Play.prototype.frame
      const start = Play.prototype.start
      Play.prototype.start = function (...args) {
        const render = this.scene.render
        this.scene.render = function (...args) {
          const ok = render.apply(this, args)
          if (ok) window.drawn = args[0].time
          return ok
        }
        return start.apply(this, args)
      }
      Play.prototype.frame = function (now) {
        if (this.paused || this.ended) return
        if (this.s.time !== window.drawn) frame.call(this, now)
        else this.animation = requestAnimationFrame(this.frame)
      }
      Play.prototype.tick = function () {
        window.session = this
      }
      window.advance = (n) => {
        if (session.paused) throw Error('Session en pause')
        for (let i = 0; i < n; i++) tick.call(session, session.last + 100)
        return session.s
      }
    })
    const act = (name) =>
      page
        .locator('[data-act="' + name + '"]')
        .first()
        .click()
    const cabin = (name) => page.locator('[data-cabin="' + name + '"]').click()
    const advance = (n) => page.evaluate((n) => window.advance(n), n)
    const key = (k) => page.keyboard.press(k)
    const render = () => page.waitForFunction(() => window.drawn === session.s.time)
    await act('aim')
    await act('deploy')
    await page.waitForFunction(() => window.session && !session.paused)
    await key('i')
    assert.equal((await advance(5)).cabinCall.seats.driver.lit, false)
    await render()
    const button = () =>
      page.evaluate(() => {
        const points = []
        for (let y = 0; y < innerHeight; y += 5)
          for (let x = 0; x < innerWidth; x += 5) {
            if (session.scene.panelAction(session.role, x, y) === 'Y') points.push([x, y])
          }
        if (!points.length) throw Error('Poussoir absent du champ de vision')
        return [0, 1].map((k) => points.reduce((a, p) => a + p[k], 0) / points.length)
      })
    const pt = await button()
    console.log('Poussoir de présence', pt)
    await shot('pupitre')
    await page.mouse.click(...pt)
    assert.equal((await advance(2)).cabinCall.seats.driver.lit, true)
    await key('m')
    await page.locator('#cabin summary').click()
    await cabin('release')
    await cabin('offer')
    await cabin('decline')
    assert.equal(await page.evaluate(() => session.s.wheel.reason), 'declined')
    await cabin('offer')
    await key('m')
    await key('y')
    assert.equal((await advance(2)).wheel.phase, 'accepted')
    await key('y')
    assert.equal((await advance(2)).wheel.phase, 'manual')
    await key('m')
    await page.locator('#cabin summary').click()
    await page.locator('[data-scale="local"]').click()
    const map = page.locator('canvas.map')
    const bounds = await map.boundingBox()
    await page.locator('.pencil input').fill('Déviation')
    await page.locator('.pencil button').first().click()
    const xy = (x, y) => [bounds.x + bounds.width * x, bounds.y + bounds.height * y]
    await page.mouse.move(...xy(0.46, 0.51))
    await page.mouse.down()
    await page.mouse.move(...xy(0.61, 0.45), { steps: 10 })
    await page.mouse.move(...xy(0.61, 0.36), { steps: 10 })
    await page.mouse.move(...xy(0.53, 0.32), { steps: 20 })
    await page.mouse.up()
    const line = await page.evaluate(() => session.s.sketch?.[0])
    assert.equal(line?.label, 'Déviation')
    assert.equal(line.name, 'Malik Fall')
    assert.equal(line.points.length, 32)
    console.log('Tracé', line.points[0], line.points.at(-1))
    await shot('croquis')
    await page.locator('[data-scale="sector"]').click()
    await page.locator('.pencil button').last().click()
    assert.equal(await page.evaluate(() => session.s.sketch.length), 0)
    await cabin('launch')
    await key('m')
    await key('f')
    await page.keyboard.down('w')
    assert.ok((await advance(15)).speed > 2)
    await key('g')
    const stopped = await advance(16)
    assert.equal(stopped.silentDrill.stage, 'stopped')
    assert.equal(stopped.speed, 0)
    await render()
    await shot('interphone')
    await key('g')
    await advance(2)
    await render()
    await shot('reprise')
    const complete = await advance(10)
    assert.equal(complete.silentDrill.stage, 'complete')
    assert.ok(complete.speed > 0)
    await page.keyboard.up('w')
    console.log('Reprise au voyant', complete.silentDrill)
    for (const [role, id] of [
      ['gunner', '2'],
      ['loader', '3'],
      ['commander', '4'],
    ]) {
      await key(id)
      await key('i')
      await advance(4)
      await render()
      assert.equal(await page.evaluate(() => session.role), role)
      const point = await button()
      console.log('Poussoir ' + role, point)
      await page.mouse.click(...point)
      const next = await advance(1)
      assert.ok(next.cabinCall.seats[role].lit)
      assert.ok(next.cabinCall.seats[role].pressed > 0)
      await render()
      await shot(role)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
