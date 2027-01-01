// Validation du parcours solo, du partage des lampes et de la visée sur
// le vrai rendu. L’horloge est avancée à pas fixe pour traverser le col.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  let browser
  const errors = []
  const dir = process.env.IRON_SHOTS
  if (dir) await mkdir(dir, { recursive: true })
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 1140, height: 680 } })
    page.setDefaultTimeout(180000)
    page.on('pageerror', (e) => {
      errors.push(e.stack)
      console.error(e.stack)
    })
    page.on('console', (m) => {
      if (m.type() === 'warning' && m.text().includes('Chargement de la tenue')) errors.push(m.text())
      if (m.type() === 'error') {
        errors.push(m.text())
        console.error(m.text())
      }
    })
    await page.addInitScript(
      (quality) => {
        localStorage.setItem(
          'iron04.options',
          JSON.stringify({
            quality,
            beginner: false,
            help: 0,
            mute: true,
            boarding: false,
            shake: false,
            touch: false,
          }),
        )
      },
      Number(process.env.QUALITY ?? 1),
    )
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const { step } = await import('/src/sim.js')
      const { terrainFor } = await import('/src/terrain.js')
      const { veillePost, veilleBeacon } = await import('/src/veille-site.js')
      const { sightAngles } = await import('/src/pathfinder.js')
      Play.prototype.frame = function () {
        window.run = this
      }
      Play.prototype.tick = () => {}
      const terrain = terrainFor('cimes')
      window.patrol = (advance) => {
        const { s, view, scene } = run
        if (advance === 'init') {
          scene.render(s, 'commander', { ...view, pairFirst: true }, 1 / 60)
          return
        }
        const tick = () => {
          const controls = run.readInput(1 / 60)
          const inputs = { commander: controls }
          if (run.outside) {
            controls.outside = true
            inputs.driver = { actions: [] }
          }
          step(s, inputs, 1 / 60)
        }
        const walkTo = (x, z) => {
          for (let i = 0; i < 400; i++) {
            const dx = x - run.walker.x,
              dz = z - run.walker.z
            if (Math.hypot(dx, dz) < 0.075) return
            view.yaw = Math.atan2(dx, -dz)
            run.walk(1 / 60, { drive: 1, steer: 0 }, false)
            tick()
          }
          throw Error('Chemin bloqué à ' + JSON.stringify(run.walker))
        }
        if (advance === 'approche') {
          run.command('O')
          for (let i = 0; i < 8000 && !s.arrived; i++) tick()
          for (let i = 0; i < 60; i++) tick()
          if (!s.arrived) throw Error(s.objective)
          run.command('E')
          if (!run.outside) throw Error('Descente impossible')
          view.yaw = Math.PI / 2
          view.pitch = -0.07
        }
        if (advance === 'lampes') {
          for (const p of veillePost(terrain)) {
            walkTo(p.x - 1.04, p.z)
            run.command('R')
            for (let i = 0; i < 95; i++) tick()
          }
          walkTo(s.x + 4.66, s.z)
          view.yaw = Math.PI / 2
          view.pitch = -0.12
        }
        if (advance === 'jumelles') {
          run.command('E')
          if (run.outside) throw Error('Remontée impossible')
          run.command('F')
          for (let i = 0; i < 90; i++) tick()
          run.command('V')
          Object.assign(view, sightAngles(s, veilleBeacon(terrain)))
        }
        if (advance === 'portique') {
          run.command('Space')
          tick()
          run.command('V')
          if (s.stage !== 1) throw Error(s.radio.at(-1)?.text)
          view.yaw = 0
          view.pitch = -0.045
          for (let i = 0; i < 6000 && s.z > s.goal.z + 27; i++) tick()
        }
        if (advance === 'rapport') {
          for (let i = 0; i < 18000 && s.phase === 'playing'; i++) tick()
        }
        let jpg
        if (advance !== 'rapport') {
          scene.render(
            s,
            run.outside ? 'outside' : 'commander',
            { ...view, pairFirst: true },
            1 / 60,
            run.walker,
          )
          jpg = scene.canvas.toDataURL('image/jpeg', 0.95).split(',')[1]
        }
        return {
          jpg,
          stage: s.stage,
          lamps: s.lamps,
          glints: s.glints,
          phase: s.phase,
          night: s.night,
          distance: s.distance,
          seconds: s.time,
        }
      }
    })
    const act = (key) =>
      page
        .locator('[data-act="' + key + '"]')
        .first()
        .click()
    await act('solo')
    await act('veille')
    assert.ok(await page.locator('#weather').isDisabled())
    assert.equal(await page.locator('#weather').inputValue(), 'night')
    await act('role:commander')
    await act('deploy')
    await page.waitForFunction(() => window.run && !run.paused)
    await page.evaluate(async () => {
      // Un arrêt réseau ne garantit pas le décodage des deux uniformes GLB.
      // Repérer leurs groupes durant la première image, puis attendre que
      // chacun contienne réellement le maillage lié aux os des jambes.
      const { group } = await import('/src/forge.js')
      const proto = Object.getPrototypeOf(group({ add() {} }))
      const add = proto.add
      const children = []
      proto.add = function (...parts) {
        children.push(...parts)
        return add.apply(this, parts)
      }
      try {
        window.patrol('init')
      } finally {
        delete proto.add
      }
      window.agents = children.filter((part) => /^Relève [12]$/.test(part.name))
      if (agents.length !== 2) throw Error('Relève introuvable')
    })
    await page.waitForFunction(() =>
      agents.every((agent) => agent.getObjectByProperty('isSkinnedMesh', true)),
    )
    const capture = async (label) => {
      const { jpg, ...state } = await page.evaluate((key) => window.patrol(key), label)
      console.log(label, state)
      assert.deepEqual(errors, [])
      if (dir && jpg) await writeFile(dir + '/' + label + '.jpg', Buffer.from(jpg, 'base64'))
      return state
    }
    assert.equal((await capture('approche')).night, true)
    assert.ok(await page.evaluate(() => agents.every((agent) => agent.visible)))
    assert.equal((await capture('lampes')).lamps, 3)
    assert.equal((await capture('jumelles')).stage, 0)
    assert.equal((await capture('portique')).glints, 1)
    const result = await capture('rapport')
    assert.equal(result.phase, 'won')
    assert.equal(result.glints, 2)
  } finally {
    await browser?.close()
    await service.close()
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
