// Optional production smoke test. Install Playwright separately and set
// CHROMIUM when an existing system browser is used.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { readFileSync, mkdirSync } = require('node:fs')
const { resolve } = require('node:path')
const catalog = JSON.parse(readFileSync(resolve('assets/vehicles/catalog.json')))
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader', '--js-flags=--expose-gc'],
  })
  try {
    const errors = []
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.setDefaultTimeout(60000)
    mkdirSync('build/vehicles/browser', { recursive: true })
    const ready = () => page.waitForSelector('[data-m=fit]:enabled')
    const click = (selector) => page.locator(selector).first().click()
    await page.goto(process.argv[2] || 'http://127.0.0.1:3000/')
    await click('[data-act=museum]')
    await ready()
    assert.equal(await page.locator('[data-index]').count(), 30)
    const heaps = []
    for (let i = 0; i < catalog.length; i++) {
      await page.evaluate((index) => document.querySelector('[data-index="' + index + '"]').click(), i)
      await ready()
      await click('[data-tab=seats]')
      assert.equal(await page.locator('[data-seat]:enabled').count(), catalog[i].crew.length)
      if (['renault-ft', 'tiger-i', 'mark-iv-male', 't72m1'].includes(catalog[i].id)) {
        await click('[data-m=enter]')
        const title = page.locator('.mu-seat-title strong')
        assert.equal(await title.textContent(), catalog[i].crew[0].label)
        await page.screenshot({
          path: 'build/vehicles/browser/' + catalog[i].id + '-inside.jpg',
          quality: 94,
        })
        await click('[data-m=next-seat]')
        assert.equal(await title.textContent(), catalog[i].crew[1].label)
        await click('[data-m=lamp]')
        assert.equal(await page.locator('[data-m=lamp]').getAttribute('aria-pressed'), 'false')
        await click('[data-m=lamp]')
        if (catalog[i].id === 'renault-ft') {
          await click('[data-m=turret]')
          await page.locator('#mu-traverse input').evaluate((slider) => {
            slider.value = '90'
            slider.dispatchEvent(new Event('input', { bubbles: true }))
          })
          await page.waitForFunction(() => document.querySelector('.mu-gaze').textContent.includes('Droite'))
          await click('[data-m=center]')
          await click('[data-m=turret]')
        }
        await click('[data-m=leave]')
      }
      await click('[data-tab=sheet]')
      if (['renault-ft', 'mark-iv-male', 'tiger-i', 't72m1'].includes(catalog[i].id)) {
        await page.screenshot({ path: 'build/vehicles/browser/' + catalog[i].id + '.jpg', quality: 94 })
        await click('[data-view=profile]')
        await click('[data-m=cut]')
        await page.screenshot({ path: 'build/vehicles/browser/' + catalog[i].id + '-cut.jpg', quality: 94 })
        await click('[data-m=cut]')
        await click('[data-view=orbit]')
      }
      if (i % 5 === 4)
        heaps.push(
          await page.evaluate(() => {
            window.gc?.()
            return performance.memory?.usedJSHeapSize
          }),
        )
      console.log(catalog[i].id, 'loaded with', catalog[i].crew.length, 'camera sockets')
    }
    await page.fill('input[type=search]', 'zzzz-inexistant')
    assert.match(await page.locator('.mu-empty').innerText(), /Aucun véhicule/)
    await click('[data-m=reset]')
    await page.fill('input[type=search]', 'renault')
    assert.equal(await page.locator('[data-index]').count(), 1)
    await click('[data-index="0"]')
    await ready()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: 'build/vehicles/browser/mobile.jpg', quality: 94 })
    await click('[data-m=record]')
    await click('[data-tab=sources]')
    assert.ok((await page.locator('.mu-content a[href^="http"]').count()) >= 2)
    await click('.mu-record [data-m=dismiss]')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#museum').count(), 0)
    assert.ok(await page.locator('#menu').isVisible())
    assert.equal(new URL(page.url()).hash, '')
    await page.goto(new URL('#musee/renault-ft/commander', page.url()).href)
    await page.waitForSelector('.mu-seat-title:not([hidden])')
    assert.equal(await page.locator('.mu-seat-title strong').textContent(), catalog[0].crew[1].label)
    await click('[data-m=next-seat]')
    assert.equal(new URL(page.url()).hash, '#musee/renault-ft/driver')
    await click('[data-m=exit]')
    assert.equal(new URL(page.url()).hash, '')
    assert.deepEqual(errors, [])
    console.log('JS heap bytes every five models', heaps)
    console.log('Production gallery smoke test passed')
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
