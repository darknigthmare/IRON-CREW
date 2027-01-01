// Mission jouée par l'équipage simulé dans Chromium. Les ordres au bac,
// la pose des deux feux et la visée sont injectés à pas fixe pour atteindre
// la rampe sans attendre les kilomètres de route en temps réel.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  const errors = []
  let browser, page
  const shot = async (name) => {
    if (!process.env.IRON_SHOTS) return
    mkdirSync(process.env.IRON_SHOTS, { recursive: true })
    await page.screenshot({ path: process.env.IRON_SHOTS + '/' + name + '.jpg', quality: 94 })
  }
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    page = await browser.newPage({ viewport: { width: 1140, height: 690 } })
    page.setDefaultTimeout(90000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 320))
    })
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 0, help: 0, mute: true, boarding: false, shake: false, touch: false }),
      ),
    )
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const { step } = await import('/src/sim.js')
      const { fieldAction, signalBearing, issueIntervention, interventionActions } = await import(
        '/src/interventions.js'
      )
      const { floodPoint } = await import('/src/relief.js')
      Play.prototype.frame = function () {
        if (window.session === this) return
        window.session = this
        const render = this.scene.render
        let last,
          draws = 0
        this.scene.render = function (s, role, view, dt, walker) {
          const key = [s.time, view.cargo, view.fov].join()
          if (key !== last) draws = 0
          if (key === last && draws >= 3) return
          const ok = render.call(this, s, role, view, dt, walker)
          if (ok) {
            draws++
            if (draws === 3) window.angleName = view.cargo
            last = key
          }
          return ok
        }
      }
      Play.prototype.tick = function () {}
      window.driveTo = (stop) => {
        const s = session.s
        for (let i = 0; i < 35000 && s.phase === 'playing'; i++) {
          const chief = { actions: [] }
          if (!s.time) chief.actions.push('order')
          if (s.goal.task === 'truck' && !s.duty && interventionActions(s).length) break
          if (s.goal.task === 'crossing' && s.arrived && !s.crossing) {
            const site = floodPoint(s)
            if (site) fieldAction(s, site)
            issueIntervention(s, 'bac')
          }
          if (s.goal.task === 'semaphore' && s.arrived) {
            if (!s.hatchOpen) chief.actions.push('hatch')
            chief.binoculars = signalBearing(s)
            if (s.scan === 1) chief.actions.push('mark')
          }
          if (s.goal.task === 'evacuation' && !s.evacOrder) issueIntervention(s, 'Iris')
          step(s, { commander: chief }, 0.05)
          session.recorder.add(s, session.role)
          if (stop === 'ramp' && s.boarding > 0.77) break
          if (stop === 'bench' && s.evacuated && s.parking > 0.45) break
        }
        return {
          stage: s.stage,
          water: s.water,
          role: session.role,
          flood: s.flood,
          team: s.evacuated,
          choice: s.duty,
          boarding: s.boarding,
        }
      }
    })
    const act = (name) =>
      page
        .locator('[data-act="' + name + '"]')
        .first()
        .click()
    const drive = (name) => page.evaluate((stop) => window.driveTo(stop), name)
    await act('solo')
    await act('flood')
    await act('role:commander')
    await act('deploy')
    await page.waitForFunction(() => window.session && !session.paused)
    const start = await drive('truck')
    console.log(start)
    assert.ok(start.flood && start.role === 'commander')
    await page.keyboard.press('m')
    await act('field:beacons')
    for (const angle of ['ramp', 'bench']) {
      const record = await drive(angle)
      console.log(record)
      assert.ok(record.stage === 3 && record.boarding > 0.77 && record.choice === 'beacons')
      if (angle === 'bench') assert.equal(record.team, 'Iris')
      await page.keyboard.press('Escape')
      await act('save')
      await act('photo')
      await page.selectOption('#angle', angle)
      await page.waitForFunction((a) => window.angleName === a, angle)
      await shot(angle)
      await act('exitCinema')
      await act('resume')
    }
    assert.deepEqual(errors, [])
  } catch (e) {
    if (page) await shot('erreur')
    throw e
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
