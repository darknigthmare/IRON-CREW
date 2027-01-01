const { chromium } = require('playwright')
const fs = require('node:fs')
const { resolve } = require('node:path')
const url = new URL('/atelier', process.argv[2] || 'http://127.0.0.1:3000/').href
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await b.newPage({ viewport: { width: 720, height: 800 } })
    page.on('console', (m) => {
      if (m.type() !== 'debug') console.log(m.text().slice(-500))
    })
    page.on('pageerror', console.log)
    await page.route(url, (r) => r.fulfill({ contentType: 'text/html', body: '<canvas id=scene></canvas>' }))
    await page.goto(url)
    await page.evaluate(async () => {
      const { studio } = await import('/scripts/crew/studio.js')
      await studio()
    })
    for (const [role, a] of [
      ['gunner', -0.29],
      ['commander', 0.32],
      ['loader', -0.38],
      ['driver', 0.24],
    ]) {
      const { portrait, model } = await page.evaluate(
        (args) => window.shot(...args),
        [role, a, process.argv.includes('--export')],
      )
      if (model) {
        fs.mkdirSync('build/crew', { recursive: true })
        fs.writeFileSync(resolve('build/crew', role + '.glb'), Buffer.from(model, 'base64'))
        console.log('GLB', role)
      }
      fs.writeFileSync(resolve('src/crew', role + '.webp'), Buffer.from(portrait, 'base64'))
    }
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
