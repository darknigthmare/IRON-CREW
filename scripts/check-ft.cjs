const assert = require('node:assert/strict')
const { chromium } = require('playwright')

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
    const page = await browser.newPage({ viewport: { width: 854, height: 560 } })
    page.setDefaultTimeout(110000)
    const errors = []
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.error(err.stack)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 320))
    })
    await page.goto('http://127.0.0.1:' + service.httpServer.address().port + '/#musee/renault-ft')
    console.log('Musée chargé')
    await page.click('[data-m=drive-ft]')
    console.log('Piste lancée')
    const keyboard = page.keyboard
    const canvas = page.locator('#museum canvas')
    await page.waitForSelector('[data-ft-view=driver]')
    const photo = async (view) => {
      await page.waitForTimeout(500)
      if (process.env.FT_SHOTS)
        await page.screenshot({ path: process.env.FT_SHOTS + '/ft-' + view + '.jpg', quality: 90 })
      console.log(view, await page.locator('.ft-brief b').innerText())
    }
    const until = (field, value, sign = 1) =>
      page.waitForFunction(
        ([field, value, sign]) => {
          const c = document.querySelector('#museum canvas')
          return Number(c?.dataset[field]) * sign >= value * sign
        },
        [field, value, sign],
        { polling: 25 },
      )
    await photo('driver')
    await keyboard.press('v')
    await photo('outside')
    await keyboard.down('w')
    await until('ftDistance', 14)
    await keyboard.up('w')
    await keyboard.press('2')
    await photo('commander')
    await keyboard.down('d')
    await until('ftTurret', 70)
    await keyboard.up('d')
    await keyboard.down('Space')
    await until('ftStage', 2)
    await keyboard.up('Space')
    await photo('signal')
    await keyboard.press('1')
    await keyboard.press('v')
    await keyboard.down('w')
    await keyboard.down('a')
    await until('ftHeading', -24, -1)
    await keyboard.up('a')
    await until('ftStage', 3)
    await until('ftDistance', 31)
    await keyboard.up('w')
    await keyboard.down('Space')
    await until('ftStage', 4)
    await keyboard.up('Space')
    await photo('finish')
    await keyboard.press('r')
    assert.equal(await canvas.getAttribute('data-ft-view'), 'driver')
    await keyboard.press('Escape')
    await page.waitForSelector('[data-m=drive-ft]')
    await page.click('[data-m=enter]')
    await page.waitForSelector('.mu-seat-title strong')
    assert.equal(await page.locator('.mu-seat-title strong').innerText(), 'Conducteur')
    assert.deepEqual(errors, [])
    console.log('Renault FT · piste terminée, deux postes et retour au musée.')
  } finally {
    await browser?.close()
    await service.close()
  }
}
test().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
