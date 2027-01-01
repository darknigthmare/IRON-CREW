// Parcours du pilote, des jumelles et du carnet dans la scène WebGL.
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
    page.setDefaultTimeout(105000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({
          quality: 0,
          help: 2,
          mute: false,
          voice: true,
          boarding: false,
          shake: false,
          captions: 1,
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
        .locator('[data-act="' + name + '"]:visible')
        .first()
        .click()

    const advance = (n) => page.evaluate((n) => window.advance(n), n)
    const key = (k) => page.keyboard.press(k)
    const render = () => page.waitForFunction(() => window.drawn === session.s.time)

    await act('solo')
    const beginner = page.locator('[data-pref="beginner"]')
    assert.equal(await beginner.isChecked(), false)
    await act('role:driver')
    await act('deploy')
    await page.waitForFunction(() => window.session && !session.paused)
    await advance(65)
    await render()
    assert.equal(await page.locator('#guidance').textContent(), '')
    await shot('simulation')
    await key('u')
    const first = await advance(2)
    assert.match(first.radio.at(-1).text, /Belvédère/)
    await page.waitForFunction(() => session.audio.spokenId === session.s.radio.at(-1).id)
    await advance(1)
    assert.equal(await page.locator('#captions').textContent(), '')
    await shot('pisteur-radio')
    await key('m')
    assert.equal(await page.locator('.map').getAttribute('data-navigation'), 'paper')
    assert.equal(
      await page
        .locator('.brief')
        .textContent()
        .then((t) => t.includes('m par la route')),
      false,
    )
    await act('settings')
    await beginner.evaluate((t) => t.click())
    await act('back')
    assert.equal(await page.locator('.map').getAttribute('data-navigation'), 'gps')
    await act('resume')
    await advance(4)
    await render()
    assert.match(await page.locator('#guidance').textContent(), /Moteur/)
    await shot('debutant')
    await key('Escape')
    await act('settings')
    await beginner.evaluate((t) => t.click())
    await act('back')
    await act('resume')
    await key('4')
    await advance(5)
    await key('f')
    await advance(23)
    await key('v')
    await key('+')
    await key('t')
    await key('u')
    const state = await advance(5)
    await render()
    await page.waitForFunction(() => session.photos.length === 1)
    assert.equal(await page.evaluate(() => session.photos[0].zoom), 7)
    assert.match(state.radio.at(-1).text, /Belvédère/)
    await shot('jumelles')
    await key('m')
    await page.locator('#cabin summary').click()
    await page.locator('[data-cabin="photo:0"]').click()
    assert.equal(await page.locator('.map').getAttribute('data-local'), 'true')
    assert.equal(await page.locator('.map').getAttribute('data-navigation'), 'paper')
    await shot('carnet')
    await page.locator('[data-cabin="keeper:gunner"]').click()
    assert.equal(await page.evaluate(() => session.s.keeper), 'gunner')
    await page.setViewportSize({ width: 400, height: 840 })
    await page.locator('.scout-photos').scrollIntoViewIfNeeded()
    await shot('carnet-mobile')
    assert.equal(
      await page.evaluate(
        () =>
          document.querySelector('.panel').scrollWidth <= document.querySelector('.panel').clientWidth + 1,
      ),
      true,
    )
    await page.setViewportSize({ width: 1080, height: 660 })
    await act('pause')
    await act('pinFilm')
    await act('save')
    await page.evaluate(() => (window.lastSession = session))
    await act('leave')
    await act('solo')
    await act('restore')
    await page.waitForFunction(
      () => session !== lastSession && !session.paused && session.photos.length === 1,
    )
    assert.equal(await page.evaluate(() => session.log.manual.at(-1)?.role), 'commander')
    assert.equal(await page.evaluate(() => session.photos[0].src === lastSession.photos[0].src), true)
    console.log(
      'Simulation, voix embarquée du pisteur, débutant, jumelles, carte papier et reprise du carnet avec sa photo et son film validés.',
    )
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
