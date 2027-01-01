// Ce test utilise exclusivement le micro fictif de Chromium. Un vrai char
// WebGL ouvre la partie et un second navigateur vérifie la réception radio.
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
    const origin = 'http://127.0.0.1:' + service.server.address().port
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    })
    const errors = []
    const open = async () => {
      const page = await browser.newPage({ viewport: { width: 1080, height: 740 } })
      page.setDefaultTimeout(75000)
      page.on('pageerror', (e) => {
        errors.push(e.message)
        console.error(e.stack)
      })
      return page
    }
    const radio = await open()
    await radio.goto(origin + '/src/lobby.js')
    await radio.setContent('<main></main>')
    const driver = await open()
    await driver.addInitScript(() => {
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 0, help: 0, mute: true, shake: false, touch: false }),
      )
      window.mics = []
      const media = navigator.mediaDevices
      const request = media.getUserMedia.bind(media)
      media.getUserMedia = async (constraints) => {
        const stream = await request(constraints)
        window.mics.push(stream)
        return stream
      }
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args)
          if (new URL(this.url).pathname !== '/crew') return
          window.wire = this
          this.addEventListener('message', ({ data }) => {
            if (typeof data !== 'string') return
            const m = JSON.parse(data)
            if (m.type === 'joined') window.identity = m
            if (m.state?.platoon) window.partner = m.state.platoon.other
            if (m.state?.walkers) window.walkers = m.state.walkers
            if (m.type === 'platoonFilm') window.film = m
          })
        }
      }
    })
    await driver.goto(origin)
    console.log('Jeu chargé')
    const click = (act) =>
      driver
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    await click('crew')
    await driver.selectOption('#mode', 'platoon')
    await click('role:driver')
    await click('deploy')
    console.log('Déploiement')
    await driver.waitForSelector('#game:not([hidden])')
    await driver.waitForFunction(() => window.identity?.platoon)
    const { code, team } = await driver.evaluate(() => window.identity)
    assert.equal(team, 'A')
    console.log('Char A démarré.')
    await radio.evaluate(async (code) => {
      const { CrewLink } = await import('/src/crew-link.js')
      const { crewUrl } = await import('/src/lobby.js')
      const { decodeSnapshot } = await import('/src/net.js')
      window.link = new CrewLink(crewUrl(), {
        signal: new AbortController().signal,
        canTalk: () => true,
        notify: () => {},
        status: () => {},
        joined: () => {},
        disconnected: () => {},
        interrupted: () => {},
        frame: (m) => (window.state = decodeSnapshot(window.state, m)),
        film: (m) => (window.film = m),
      })
      await window.link.connect({ code, role: 'driver', team: 'B' })
      document.querySelector('main').innerHTML = window.link.voice.controls()
    }, code)
    await radio.click('[data-interphone]')
    await radio.waitForFunction(() => window.link.voice.context?.state === 'running')
    await driver.waitForFunction(() => window.partner?.players === 1)
    await driver.keyboard.press('Escape')
    await driver.click('[data-interphone]')
    await driver.waitForSelector('[data-interphone][aria-pressed=true]')
    assert.equal(await driver.evaluate(() => window.mics.length), 0)
    await driver.keyboard.press('Escape')
    await driver.keyboard.down('p')
    await driver.waitForFunction(() => window.mics.some((s) => s.active))
    await radio.waitForFunction(() => window.link.voice.streams.get(0) > 0)
    await driver.keyboard.up('p')
    await driver.waitForFunction(() => !window.mics.some((s) => s.active))
    console.log('Écoute sans micro, réception de la voix via le serveur et coupure au relâchement vérifiées.')
    await driver.keyboard.press('e')
    await radio.waitForFunction(() => window.state.platoon.other.walkers.driver)
    await driver.waitForFunction(() => window.walkers?.driver)
    await radio.waitForFunction(() => window.state.platoon.other.access?.crossings?.driver?.exit)
    await radio.waitForFunction(() => !window.state.platoon.other.access?.crossings?.driver)
    await driver.keyboard.press('r')
    await radio.waitForFunction(() => window.state.platoon.other.walkers.driver?.tool === 'wrench')
    await driver.keyboard.down('s')
    await radio.waitForFunction(() => window.state.platoon.other.walkers.driver.stride > 0.25)
    await driver.keyboard.up('s')
    await driver.keyboard.press('Escape')
    await click('shareFilm')
    await radio.waitForFunction(() => window.film)
    await driver.waitForFunction(() => window.film)
    const received = await radio.evaluate(() => JSON.stringify(window.film))
    assert.ok(!received.includes('talking') && !received.includes('ticket'))
    assert.ok((await driver.evaluate(() => JSON.stringify(window.film))) === received)
    await click('sharedFilm')
    await driver.waitForFunction(() => document.querySelector('#camera-labels')?.dataset.time)
    await driver.locator('#filmTeam').selectOption('B')
    await driver.waitForFunction(() =>
      document.querySelector('#camera-labels span')?.textContent.startsWith('Char B'),
    )
    if (process.env.IRON_SHOTS) {
      require('node:fs').mkdirSync(process.env.IRON_SHOTS, { recursive: true })
      await driver.screenshot({ path: process.env.IRON_SHOTS + '/peloton.jpg', quality: 94 })
    }
    await click('exitCinema')
    console.log('Extrait sans voix reçu sur A et B. Deux points de vue synchronisés.')
    assert.deepEqual(errors, [])
    console.log('Équipier du char A vu en inspection puis en marche depuis B.')
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
