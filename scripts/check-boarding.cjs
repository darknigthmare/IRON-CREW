const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')
;(async () => {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  service.server.listen(0, '127.0.0.1')
  await once(service.server, 'listening')
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1024, height: 576 } })
    p.setDefaultTimeout(120000)
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200))
    })
    await p.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({ quality: 1, boarding: true, mute: true, shake: false }),
      ),
    )
    await p.goto('http://127.0.0.1:' + service.server.address().port + '/')
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]')
        .first()
        .click()
        .then(() => console.log(a))
    await p.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const board = Play.prototype.board
      Play.prototype.board = function (dt) {
        window.session = this
        if (window.stopAt !== null) this.view.boarding = window.stopAt ?? 0.3
        return board.call(this, window.stopAt === null ? dt : 0)
      }
    })
    // Tester le GLB livré, après application des os. Les tests Node des
    // appuis n'ont pas besoin de charger les textures de la combinaison.
    const cuffs = await p.evaluate(async () => {
      const { forge } = await import('/src/forge.js')
      const { createWalker, boardingPose } = await import('/src/boarding.js')
      const f = forge({ low: true })
      const actor = createWalker(f, { add() {} }, 'driver')
      f.finish()
      if (!(await actor.ready)) throw new Error('Modèle du conducteur absent')
      let suit
      actor.root.traverse((o) => {
        if (o.isSkinnedMesh) suit = o
      })
      const feet = ['Botte gauche', 'Botte droite'].map((n) =>
        actor.root.getObjectByName(n).getObjectByName('Tige'),
      )
      const { position } = suit.geometry.attributes
      let samples = 0,
        maxRadius = 0
      const pt = actor.root.position.clone()
      for (const t of [0, 1.3, 3.8, 4.2, 5.4, 6.1, 7.5, 8.35, 9.3]) {
        const pose = boardingPose('driver', t)
        actor.root.position.set(pose.x, pose.y, pose.z)
        actor.root.rotation.y = pose.yaw
        actor.update(t, pose)
        actor.root.updateMatrixWorld()
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) > -1.48) continue
          suit.getVertexPosition(i, pt)
          suit.localToWorld(pt)
          feet[Number(position.getX(i) > 0)].worldToLocal(pt)
          maxRadius = Math.max(maxRadius, Math.hypot(pt.x, pt.z))
          samples++
        }
      }
      return { samples, maxRadius }
    })
    console.log('Bas du pantalon dans la tige', cuffs)
    assert.ok(cuffs.samples > 500 && cuffs.maxRadius < 0.069)
    const seating = await p.evaluate(async () => {
      const { forge } = await import('/src/forge.js')
      const { crew } = await import('/src/crew-mesh.js')
      const { seats } = await import('/src/seats.js')
      const { createWalker, boardingPose, boardingDuration } = await import('/src/boarding.js')
      const f = forge({ low: true })
      const errors = {}
      for (const [role, seat] of Object.entries(seats)) {
        const actor = createWalker(f, { add() {} }, role)
        const cabin = crew(f, actor.root.clone(false), seat, role)
        f.finish()
        if (!(await actor.ready) || !(await cabin.ready)) throw new Error('Uniforme absent ' + role)
        let suit
        actor.root.traverse((o) => {
          if (o.isSkinnedMesh) suit = o
        })
        const atRest = cabin.suit.getObjectByName('Coverall')
        cabin.animate({ time: 0, recoil: 0, speed: 0, radio: [] }, false)
        cabin.person.updateMatrixWorld()
        const pose = boardingPose(role, boardingDuration)
        actor.root.position.set(pose.x, pose.y, pose.z)
        actor.update(boardingDuration, pose)
        actor.root.updateMatrixWorld()
        let max = 0
        const a = actor.root.position.clone(),
          b = a.clone()
        for (let i = 0; i < suit.geometry.attributes.position.count; i++) {
          suit.getVertexPosition(i, a)
          atRest.getVertexPosition(i, b)
          max = Math.max(max, suit.localToWorld(a).distanceTo(atRest.localToWorld(b)))
        }
        errors[role] = max
      }
      return errors
    })
    console.log('Écart entre la tenue de marche en fin de descente et le patron assis, en mètres', seating)
    for (const d of Object.values(seating)) assert.ok(d < 0.008)
    await click('solo')
    await click('deploy')
    await p.waitForFunction(() => window.session?.view.boarding > 0)
    const dir = process.env.IRON_SHOTS
    if (dir) {
      mkdirSync(dir, { recursive: true })
      for (const time of (process.env.TIMES || '1.8,4.2,6.1,8.5,10.2,12.5,14.2,16').split(',').map(Number)) {
        await p.evaluate((t) => {
          window.stopAt = t
        }, time)
        await p.waitForFunction((t) => window.session.view.boarding === t, time)
        await p.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
            ),
        )
        await p.screenshot({ path: dir + '/t' + time + '.jpg', quality: 94 })
        console.log(time)
      }
    }
    assert.equal(await p.evaluate(() => session.s.time), 0)
    await click('skipBoard')
    await p.waitForFunction(() => session.view.boarding === undefined && session.s.time > 0)
    assert.equal(await p.evaluate(() => session.role), 'driver')
    assert.deepEqual(errors, [])
    console.log('Embarquement, horloge arrêtée et prise de poste contrôlés.')
  } finally {
    await b.close()
    await service.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
