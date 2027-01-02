// Imprévus de La Traversée sur le vrai rendu, avec les touches du chef de char.
// L'horloge avance à pas fixe pour parcourir la route sans attendre.
// IRON_SHOTS=dossier conserve les vues.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  const dir = process.env.IRON_SHOTS
  if (dir) await mkdir(dir, { recursive: true })
  let browser
  const errors = []
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 1140, height: 680 } })
    page.setDefaultTimeout(120000)
    page.on('pageerror', (e) => errors.push(e.stack))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({
          quality: 1,
          beginner: true,
          mute: true,
          boarding: false,
          shake: false,
          touch: false,
        }),
      ),
    )
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const { step } = await import('/src/sim.js')
      const { terrainFor } = await import('/src/terrain.js')
      const { roadSites, roadside } = await import('/src/road-events.js')
      Play.prototype.frame = function () {
        window.run = this
      }
      Play.prototype.tick = () => {}
      const terrain = terrainFor('orne')
      const site = (kind) => roadSites(terrain).find((p) => p.kind === kind)
      const ahead = (p) => (run.s.z - p.z) * terrain.roadScale(p.z)
      const advance = (until) => {
        for (let i = 0; i < 60000 && !until(); i++) {
          // Le chef garde ses missions ordinaires pendant la liaison.
          if (run.s.arrived && i % 120 === 0) {
            if (run.s.goal.task === 'recon' && !run.s.hatchOpen) run.command('F')
            run.command('Space')
          } else if (!run.s.arrived && run.s.hatchOpen && i % 120 === 0) run.command('F')
          step(run.s, { commander: run.readInput(1 / 60) }, 1 / 60)
        }
        if (!until())
          throw Error('Étape non atteinte • ' + run.s.objective + ' ' + JSON.stringify(run.s.road))
      }
      const shot = (view = {}) => {
        const { s, scene } = run
        for (let i = 0; i < 2; i++)
          scene.render(
            s,
            'outside',
            { ...run.view, yaw: 0, pitch: -0.05, pairFirst: true, ...view },
            1 / 60,
            view.walker,
          )
        return scene.canvas.toDataURL('image/jpeg', 0.93).split(',')[1]
      }
      const walker = (p, metres, side) => ({
        ...roadside(terrain, p, false, metres, side),
        stride: 0,
        steps: 0,
      })
      const look = (p, from, to) => {
        const a = walker(p, ...from),
          b = roadside(terrain, p, false, ...to)
        return { walker: a, yaw: Math.atan2(b.x - a.x, a.z - b.z) }
      }
      window.road = {
        cache() {
          const p = site('cache')
          run.command('O')
          advance(() => run.s.road.active?.kind === 'cache')
          advance(() => ahead(p) < 40)
          const jpg = shot(look(p, [15, 3], [0, 7]))
          advance(() => ahead(p) < 14)
          run.command('O')
          advance(() => !run.s.road.active)
          const after = shot(look(p, [15, 3], [0, 7]))
          run.command('O')
          return { jpg, after, road: run.s.road, ammo: run.s.ammo }
        },
        tree() {
          const p = site('tree')
          advance(() => run.s.road.active?.kind === 'tree')
          advance(() => ahead(p) < 95)
          run.command('O')
          advance(() => Math.abs(run.s.speed) < 0.1)
          const jpg = shot({ orbit: { rotation: -2.6, tilt: 0.16, zoom: 12 } })
          run.command('Space')
          advance(() => !run.s.road.active)
          const after = shot(look(p, [24, 2], [0, 0]))
          run.command('O')
          return { jpg, after, road: run.s.road, round: run.s.shot.round }
        },
        rut() {
          const p = site('rut')
          advance(() => run.s.road.active?.kind === 'rut')
          const jpg = shot(look(p, [136, 0], [90, 2]))
          run.command('L')
          const near = shot({ ...look(p, [52, 0], [0, 0]), pitch: -0.16 })
          advance(() => !run.s.road.active)
          run.command('L')
          return { jpg, after: near, road: run.s.road, tracks: run.s.systems.tracks }
        },
      }
    })
    const act = (key) =>
      page
        .locator('[data-act="' + key + '"]')
        .first()
        .click()
    await act('solo')
    await act('longRoute:traversee')
    await page.selectOption('#weather', 'clear')
    await act('role:commander')
    await act('deploy')
    await page.waitForFunction(() => window.run && !run.paused)
    for (const label of ['cache', 'rut', 'tree']) {
      const { jpg, after, ...state } = await page.evaluate((key) => window.road[key](), label)
      console.log(label, JSON.stringify(state))
      if (dir) {
        await writeFile(dir + '/' + label + '-1.jpg', Buffer.from(jpg, 'base64'))
        await writeFile(dir + '/' + label + '-2.jpg', Buffer.from(after, 'base64'))
      }
      const outcomes = Object.values(state.road.seen)
      assert.equal(outcomes.at(-1), { cache: 'taken', rut: 'clean', tree: 'cleared' }[label])
    }
    await page.keyboard.press('m')
    await page.locator('.map').first().waitFor()
    await page.locator('[data-scale=local]').click()
    await page.locator('.map').scrollIntoViewIfNeeded()
    if (dir) await page.screenshot({ path: dir + '/carte.jpg', quality: 92 })
    assert.deepEqual(errors, [])
    console.log('Réserve, ornières, arbre et carte vérifiées avec les touches du chef.')
  } finally {
    await browser?.close()
    await service.close?.()
    service.server.close()
  }
}
check().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
