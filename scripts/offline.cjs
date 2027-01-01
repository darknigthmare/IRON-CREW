const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const source = resolve(process.argv.slice(2).find((arg) => arg !== '--file') || 'build/IRON-CREW.html')
const assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const errors = []
    const page = await b.newPage({ viewport: { width: 840, height: 500 }, offline: true })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text())
        console.log(m.text().slice(-800))
      }
    })
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e)
    })
    page.setDefaultTimeout(75000)
    const direct = process.argv.includes('--file')
    const entry = direct ? pathToFileURL(source).href : 'http://localhost:3000/'
    if (!direct) {
      // Provide only the bytes of the portable file. No request reaches an HTTP server.
      await page.route(entry, (route) => route.fulfill({ path: source, contentType: 'text/html' }))
    }
    page.on('request', (req) => {
      if (req.url() !== entry && /^(https?|file|wss?):/.test(req.url()))
        errors.push('Dépendance externe ' + req.url())
    })
    const now = new Date('2027-01-01T00:00:00Z')
    await page.clock.install({ time: now })
    await page.clock.pauseAt(new Date(now.getTime() + 4000))
    await page.addInitScript(() => {
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 0, help: 2, mute: true, shake: false }),
      )
      // Limit draws in the software test without slowing the gameplay clock.
      const request = window.requestAnimationFrame.bind(window)
      let i = 0
      window.requestAnimationFrame = (fn) =>
        request(function pump(t) {
          if (
            !document.querySelector('#game')?.hidden &&
            document.querySelector('#overlay')?.hidden &&
            ++i % 12 !== 1
          )
            return request(pump)
          return fn(t)
        })
    })
    await page.goto(entry)
    const click = (key) =>
      page.evaluate(
        (a) => [...document.querySelectorAll('[data-act="' + a + '"]')].find((x) => x.offsetHeight).click(),
        key,
      )
    const key = (k) => page.keyboard.press(k)
    const play = async () => {
      await page.clock.runFor(90)
      await page.waitForFunction(() => !document.querySelector('#game').hidden, null, { polling: 100 })
    }
    const helper = () => page.innerText('#guidance')
    await click('garage')
    await play()
    await page.clock.fastForward(530)
    await key('Escape')
    await click('exercise:tracks')
    await page.keyboard.down('w')
    await page.clock.fastForward(940)
    await page.clock.fastForward(775)
    await page.keyboard.up('w')
    console.log('Atelier', await helper())
    await key('r')
    for (let i = 0; i < 6; i++) await page.clock.fastForward(999)
    assert.match(await helper(), /100\s?%/)
    await key('e')
    await page.clock.fastForward(200)
    assert.match(await helper(), /moteur/)
    await key('Escape')
    await click('leave')
    await click('solo')
    await click('vehicle:belierA')
    await click('paint:ardoise')
    await page.selectOption('#operation', 'bastion', { force: true })
    await click('role:commander')
    await click('deploy')
    await play()
    await key('f')
    await key('o')
    await page.clock.fastForward(770)
    await page.clock.fastForward(1000)
    await page.clock.fastForward(1000)
    await key('Escape')
    await click('save')
    const s = await page.evaluate(() => JSON.parse(localStorage['iron04.mission-v1']).s)
    console.log('saved', s.time, s.hatch, s.distance, s.weather, s.hold, s.vehicle, s.operation, s.livery)
    assert.equal(s.vehicle, 'belierA')
    assert.equal(s.operation, 'bastion')
    assert.equal(s.livery, 'ardoise')
    assert.equal(s.hatchOpen, true)
    assert.equal(s.hold, false)
    await click('leave')
    await click('solo')
    await click('restore')
    await play()
    let last = ''
    for (let i = 0; i < 230; i++) {
      await page.clock.fastForward(988)
      const { hint, finished } = await page.evaluate(() => ({
        hint: document.querySelector('#guidance > div')?.innerText,
        finished: !document.querySelector('#overlay').hidden,
      }))
      if (finished) break
      if (hint !== last) {
        console.log(i, hint)
        last = hint
      }
      if (/Réparer|réparation/i.test(hint)) await key('r')
      else if (/confirmer|désigner/i.test(hint)) await key('Space')
    }
    await page.clock.runFor(300)
    console.log(await page.innerText('#overlay'))
    assert.equal(await page.textContent('#heading'), 'Mission accomplie')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage['iron04.stats']).tours.bastion.wins), 1)
    await click('replay')
    await page.clock.fastForward(550)
    assert.ok(await page.evaluate(() => Number(document.querySelector('#seek').max) > 120))
    const download = page.waitForEvent('download')
    await page.evaluate(() => document.querySelector('#still').click())
    for (let i = 0; i < 5; i++) {
      await page.clock.runFor(250)
      await page.waitForTimeout(500)
    }
    const png = await download
    assert.match(png.suggestedFilename(), /IRON-CREW-\d+\.png$/)
    const bytes = require('node:fs').readFileSync(await png.path())
    assert.equal(bytes.readUInt32BE(), 0x89504e47)
    console.log('Capture PNG', bytes.length)
    await key('Escape')
    await click('leave')
    await click('career')
    await click('tab:journal')
    console.log('history', await page.innerText('.event'))
    assert.deepEqual(errors, [])
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
