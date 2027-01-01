const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { mkdir } = require('node:fs/promises')
const catalog = require('../assets/vehicles/catalog.json')

async function test() {
  const { createServer } = await import('vite')
  const service = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
  let browser
  try {
    await service.listen()
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const shots = process.env.IRON_SHOTS
    if (shots) await mkdir(shots, { recursive: true })
    const errors = []
    const page = await browser.newPage({ viewport: { width: 1200, height: 716 } })
    page.setDefaultTimeout(75000)
    page.on('pageerror', (err) => {
      errors.push(err.stack)
      console.error(err.stack)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text())
        console.error(m.text().slice(0, 360))
      }
    })
    const keyboard = page.keyboard
    const canvas = page.locator('#museum canvas')
    const models = process.env.IRON_MODELS
      ? process.env.IRON_MODELS.split(',')
      : process.argv.includes('--all')
        ? catalog.map((c) => c.id)
        : ['tiger-i', 'mark-iv-male', 't72m1', 'churchill-vii', 'renault-ft']
    const photo = async (id, suffix) => {
      if (!shots) return
      await page.waitForTimeout(740)
      await page.screenshot({ path: shots + '/' + id + '-' + suffix + '.jpg', quality: 92 })
    }
    await page.goto('http://127.0.0.1:' + service.httpServer.address().port + '/#musee/' + models[0])
    for (const [i, id] of models.entries()) {
      if (i) await page.click('#museum .mu-list [data-index="' + catalog.findIndex((c) => c.id === id) + '"]')
      await page.waitForSelector('[data-m=speed-run]')
      await photo(id, 'fiche')
      await page.click('[data-m=speed-run]')
      await page.waitForSelector('[data-ft-view=driver]')
      assert.match(
        await page.locator('.ft-brief small').textContent(),
        new RegExp(catalog.find((c) => c.id === id).year),
      )
      await keyboard.down('w')
      await page.waitForFunction(
        () => Number(document.querySelector('#museum canvas').dataset.ftDistance) > 0.4,
      )
      assert.equal(await page.locator('.ft-brief').isVisible(), false)
      await photo(id, 'driver')
      await keyboard.up('w')
      await keyboard.press('v')
      await keyboard.down('w')
      await page.waitForSelector('[data-ft-view=outside]')
      await photo(id, 'outside')
      const peak = Number(await canvas.getAttribute('data-ft-speed'))
      assert.ok(peak > 0)
      await keyboard.up('w')
      await keyboard.down('Space')
      await page.waitForFunction(() => !Number(document.querySelector('#museum canvas').dataset.ftSpeed))
      await keyboard.up('Space')
      await keyboard.press('b')
      await page.waitForSelector('.ft-report:not([hidden])')
      assert.match(await page.locator('.ft-report').textContent(), /Freinage/)
      await photo(id, 'report')
      await keyboard.press('b')
      await keyboard.press('r')
      await page.waitForSelector('[data-ft-view=driver][data-ft-distance="0.00"]')
      await keyboard.press('Escape')
      await page.waitForSelector('[data-m=speed-run]')
      assert.equal(await canvas.getAttribute('data-ft-speed'), null)
      assert.deepEqual(errors, [])
      console.log(id, peak, 'km/h · démarrage, conduite, freinage et retour')
    }
  } finally {
    await browser?.close()
    await service.close()
  }
}
test().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
