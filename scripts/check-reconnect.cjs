// Exerce le client WebGL et le véritable serveur avec une coupure pendant
// la saisie à l'interphone. Exécuter depuis la racine avec Playwright.
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { chromium } = require('playwright')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  let browser
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 980, height: 700 } })
    page.setDefaultTimeout(90000)
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.addInitScript(() => {
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 0, help: 0, mute: true, shake: false, touch: false }),
      )
      window.frames = []
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args)
          if (new URL(this.url).pathname !== '/crew') return
          window.crewSocket = this
          const record = {}
          window.frames.push(record)
          this.addEventListener('message', ({ data }) => {
            const msg = JSON.parse(data)
            if (msg.type === 'state') window.completeFrame = msg
            if (msg.type === 'joined') {
              record.code = msg.code
              record.role = msg.role
            }
            if (msg.type === 'state' || msg.type === 'patch') {
              record.first ??= msg.type
              record.operation ??= msg.state.operation
              record.time ??= msg.state.time
              record.last = msg.state.time ?? record.last
              record.radio ??= msg.state.radio?.find((line) => line.text === 'Liaison vérifiée')?.role
            }
          })
        }
      }
    })
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    await click('crew')
    await page.selectOption('#operation', 'escorte')
    await click('role:gunner')
    await click('deploy')
    await page.waitForSelector('#game:not([hidden])')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelector('#crewLink')?.textContent.includes('ms'))
    await page.locator('#radio input').fill('Liaison vérifiée')
    await page.evaluate(() => {
      window.crewSocket.addEventListener(
        'close',
        () => {
          document.querySelector('#radio').requestSubmit()
          window.statusAtLoss = document.querySelector('#crewLink').textContent
        },
        { once: true },
      )
      window.crewSocket.close(4000)
    })
    await page.waitForFunction(
      () => window.frames[1]?.first && document.querySelector('#crewLink')?.textContent.includes('ms'),
    )
    assert.match(await page.evaluate(() => window.statusAtLoss), /Reconnexion/)
    assert.equal(await page.locator('#radio input').inputValue(), 'Liaison vérifiée')
    await page.locator('#radio input').press('Enter')
    await page.waitForFunction(() => window.frames[1]?.radio)
    const [before, after] = await page.evaluate(() => window.frames)
    assert.equal(after.first, 'state')
    assert.equal(after.operation, 'escorte')
    assert.equal(after.code, before.code)
    assert.equal(after.role, 'gunner')
    assert.equal(after.radio, 'gunner')
    assert.ok(after.time >= before.last)
    await page.keyboard.press('Escape')
    await page.locator('#crewLink').waitFor()
    // La reprise ci-dessus utilise le serveur réel. Pour exercer la toute
    // fin sans patienter 24 minutes, rejouer deux fois une trame de victoire
    // pendant que l'équipier est resté dans le menu.
    await page.evaluate(() => {
      const final = structuredClone(window.completeFrame)
      Object.assign(final.state, { phase: 'won', deliveries: 2, outcome: 'Aurore de retour.' })
      for (let n = 0; n < 2; n++)
        window.crewSocket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(final) }))
    })
    await page.waitForFunction(() => document.querySelector('#heading')?.textContent === 'Mission accomplie')
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem('iron04.stats')))
    assert.equal(log.wins, 1)
    assert.equal(log.history.length, 1)
    assert.equal(log.history[0].local, false)
    assert.deepEqual(log.fleet, {})
    await click('leave')
    assert.deepEqual(errors, [])
    console.log(
      'Reprise d’Escorte dans Chromium, siège, groupe, chronomètre, latence et brouillon radio vérifiés.',
    )
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
