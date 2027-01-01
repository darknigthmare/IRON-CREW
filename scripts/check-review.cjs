// Exercice Chromium local, avec Playwright installé. CHROMIUM peut désigner
// le binaire système, IRON_SHOTS un répertoire pour les trois contrôles visuels.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  let browser, page
  const errors = []
  try {
    service.server.listen(0, '127.0.0.1')
    await once(service.server, 'listening')
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    })
    page = await browser.newPage({ viewport: { width: 1120, height: 680 } })
    page.setDefaultTimeout(75000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.stack)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 360))
    })
    await page.addInitScript(() =>
      localStorage.setItem(
        'iron04.options',
        JSON.stringify({
          quality: 0,
          help: 2,
          mute: true,
          boarding: false,
          shake: false,
          touch: false,
        }),
      ),
    )
    const click = (key) =>
      page
        .locator('[data-act="' + key + '"]')
        .first()
        .click()
    const shot = async (name) => {
      if (!process.env.IRON_SHOTS) return
      mkdirSync(process.env.IRON_SHOTS, { recursive: true })
      await page.screenshot({ path: process.env.IRON_SHOTS + '/' + name + '.jpg', quality: 92 })
    }
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    await page.evaluate(async () => {
      const { Play } = await import('/src/play.js')
      const { truckPose } = await import('/src/convoy.js')
      const { inSight } = await import('/src/base-guide.js')
      // Garder les vrais contrôles et les pas physiques de 1/60 s. Une
      // horloge commandée permet d’observer le croisement même sous SwiftShader.
      const tick = Play.prototype.tick
      const frame = Play.prototype.frame
      Play.prototype.tick = function () {
        window.session = this
      }
      Play.prototype.frame = function (now) {
        if (this.paused || this.ended) return
        if (this.s.time !== window.drawn) frame.call(this, now)
        else this.animation = requestAnimationFrame(this.frame)
      }
      window.advance = (seconds) => {
        if (session.paused) throw Error('Avance pendant la pause')
        const guiding = !!session.s.guide
        for (let i = 0; i < Math.round(seconds * 10); i++) {
          tick.call(session, session.last + 100)
          if (guiding && !session.s.guide) break
        }
        const s = session.s,
          g = s.guide
        return {
          time: s.time,
          z: s.z,
          speed: s.speed,
          guide: g?.motion,
          reconfirm: g?.reconfirm,
          visible: g && inSight(s, g, g.yaw),
          truck: truckPose(s)?.x,
          radio: s.radio.at(-1)?.text,
        }
      }
      // Observer les instances réellement mises à jour dans la scène.
      const source = performance.getEntriesByType('resource').find((r) => /\/three\.js(?:\?|$)/.test(r.name))
      const { InstancedMesh, Matrix4, Vector3 } = await import(source.name)
      const color = InstancedMesh.prototype.setColorAt
      InstancedMesh.prototype.setColorAt = function (i, shade) {
        if (this.renderOrder === 999 && this.geometry.type === 'SphereGeometry' && window.marks !== this) {
          window.marks = this
          const before = this.onBeforeRender
          this.onBeforeRender = function (renderer, scene, camera, ...rest) {
            before.call(this, renderer, scene, camera, ...rest)
            const rect = renderer.domElement.getBoundingClientRect()
            const mat = new Matrix4()
            window.screenFeet = Array.from({ length: this.count }, (_, j) => {
              this.getMatrixAt(j, mat)
              const v = new Vector3()
                .setFromMatrixPosition(mat)
                .applyMatrix4(this.matrixWorld)
                .project(camera)
              return {
                x: Math.round(rect.left + ((v.x + 1) * rect.width) / 2),
                y: Math.round(rect.top + ((1 - v.y) * rect.height) / 2),
              }
            })
          }
        }
        return color.call(this, i, shade)
      }
      const start = Play.prototype.start
      window.film = []
      window.rates = []
      Play.prototype.start = function (...args) {
        const render = this.scene.render
        let last
        this.scene.render = function (pose, role, view, dt, ...rest) {
          if (view.orbit && view.playing) {
            if (last !== undefined && dt > 0) rates.push((pose.time - last) / dt)
            last = pose.time
          }
          const result = render.call(this, pose, role, view, dt, ...rest)
          if (result) {
            if (view.orbit)
              window.film.push({
                time: pose.time,
                playing: view.playing,
                contacts: view.contacts,
                count: window.marks?.visible ? marks.count : 0,
              })
            else window.drawn = pose.time
          }
          return result
        }
        return start.apply(this, args)
      }
    })
    const advance = (seconds) => page.evaluate((t) => window.advance(t), seconds)
    const rendered = () => page.waitForFunction(() => window.drawn === session.s.time)
    await click('aim')
    await click('deploy')
    await page.waitForFunction(() => window.session && !session.paused)
    assert.equal(
      await page.evaluate(
        () => session.s.mode === 'training' && session.role === 'driver' && !session.socket,
      ),
      true,
    )
    await page.keyboard.press('m')
    await click('dispatch:I')
    await advance(8)
    assert.equal(await page.evaluate(() => session.s.departure.reply), 4)
    await page.keyboard.press('u')
    const checkMarker = await advance(0.1)
    assert.match(checkMarker.radio, /Fanion|Dernière vue/)
    await advance(7.9)
    await page.keyboard.press('Escape')
    await click('base:trafficGuide')
    assert.ok(await page.evaluate(() => session.s.guide.traffic))
    await page.keyboard.press('f')
    await page.keyboard.down('w')
    const stopped = await advance(4)
    console.log('Passage d’Aurore', stopped)
    assert.ok(Math.abs(stopped.truck) < 1)
    assert.equal(stopped.speed, 0)
    assert.equal(stopped.visible, false)
    assert.equal(stopped.guide, 'stop')
    assert.equal(stopped.reconfirm, true)
    await rendered()
    await shot('aurore')
    const clear = await advance(3)
    assert.equal(clear.z, stopped.z)
    assert.equal(clear.visible, true)
    assert.equal(clear.reconfirm, true)
    await page.keyboard.up('w')
    const ready = await advance(0.1)
    assert.equal(ready.guide, 'forward')
    assert.equal(ready.speed, 0)
    await page.keyboard.down('w')
    const end = await advance(5)
    await page.keyboard.up('w')
    await page.keyboard.press('Space')
    await advance(0.3)
    console.log('Reprise après confirmation', end)
    assert.ok(!end.guide && end.z > 805 && end.z < 807 && !end.truck)
    // Enregistrer de vrais pas du conducteur afin de vérifier les appuis du
    // modèle animé à la lecture, y compris les deux couleurs des repères.
    await page.keyboard.press('e')
    await page.keyboard.down('d')
    const walking = await advance(0.7)
    await page.keyboard.up('d')
    await advance(0.2)
    assert.ok(await page.evaluate(() => session.walker?.steps > 1))
    await page.keyboard.press('Escape')
    const pause = await page.evaluate(() => ({
      time: session.s.time,
      end: session.recorder.end,
      x: session.walker.x,
      z: session.walker.z,
    }))
    await click('incidentFilm')
    await page.waitForFunction(() => window.film.length > 1)
    const review = await page.evaluate(() => {
      const seek = document.querySelector('#seek')
      return {
        from: +seek.min,
        to: +seek.max,
        rate: +document.querySelector('#rate').value,
        supports: document.querySelector('#supports').checked,
        playing: film.at(-1).playing,
      }
    })
    console.log('Extrait', review)
    assert.equal(review.to, pause.end)
    assert.ok(Math.abs(review.to - review.from - 15) < 1e-6)
    assert.equal(review.rate, 0.25)
    assert.ok(review.supports && review.playing)
    assert.ok(await page.evaluate(() => rates.length > 0 && rates.every((r) => Math.abs(r - 0.25) < 1e-5)))
    await page.locator('#togglePlay').click()
    const seek = async (time) => {
      await page.locator('#seek').evaluate((slider, t) => {
        slider.value = String(t)
        slider.dispatchEvent(new Event('input', { bubbles: true }))
      }, time)
      await page.waitForFunction((t) => Math.abs(film.at(-1).time - t) < 0.02 && !film.at(-1).playing, time)
    }
    await seek(stopped.time)
    const report = await page.locator('#review output').innerText()
    console.log('Diagnostic de l’arrêt', report)
    assert.match(report, /Guide perdu/i)
    await shot('incident')
    await seek(walking.time - 0.3)
    const supports = await page.evaluate(() => {
      const m = window.marks
      return {
        count: film.at(-1).count,
        colors: m && [...m.instanceColor.array.slice(0, 6)],
        points: window.screenFeet,
        width: innerWidth,
        controls: document.querySelector('#cinema').getBoundingClientRect().top,
      }
    })
    console.log('Appuis', supports)
    assert.ok(supports.count >= 2)
    assert.notDeepEqual(supports.colors.slice(0, 3), supports.colors.slice(3, 6))
    await shot('appuis')
    assert.equal(supports.points.length, supports.count)
    for (const { x, y } of supports.points)
      assert.ok(
        x > 8 && x < supports.width - 8 && y > 8 && y < supports.controls - 8,
        'Appui hors du cadre libre',
      )
    await page.locator('#supports').uncheck()
    await page.waitForFunction(() => !film.at(-1).contacts && film.at(-1).count === 0)
    assert.ok(await page.locator('#review small').isHidden())
    await page.locator('#supports').check()
    await page.waitForFunction(() => film.at(-1).contacts && film.at(-1).count >= 2)
    await click('exitCinema')
    assert.equal(await page.locator('#cinema').count(), 0)
    assert.deepEqual(
      await page.evaluate(() => ({
        time: session.s.time,
        end: session.recorder.end,
        x: session.walker.x,
        z: session.walker.z,
      })),
      pause,
    )
    assert.ok(await page.evaluate(() => session.paused))
    await click('resume')
    const after = await advance(0.3)
    await rendered()
    assert.ok(after.time > pause.time)
    assert.ok(await page.evaluate(() => !session.paused && !window.marks.visible))
    // Revenir au flanc, lancer une panne et suivre le cliquet jusqu'au
    // rangement. Le corps et la caméra repartent du point d'inspection.
    await page.keyboard.down('a')
    await advance(0.7)
    await page.keyboard.up('a')
    const initial = await page.evaluate(() => [session.walker.x, session.walker.z])
    await page.keyboard.press('Escape')
    await click('exercise:tracks')
    await page.keyboard.press('r')
    await advance(2)
    assert.ok(await page.evaluate(() => session.s.repair > 0 && session.view.vacant === 'driver'))
    await rendered()
    await shot('atelier')
    await advance(3.2)
    await rendered()
    assert.deepEqual(await page.evaluate(() => [session.walker.x, session.walker.z]), initial)
    assert.ok(await page.evaluate(() => !session.s.incident && !session.view.mechanic))
    assert.deepEqual(errors, [])
    console.log('Retour en pause, reprise et disparition des repères vérifiés.')
  } catch (e) {
    if (page)
      console.error(
        await page
          .evaluate(() => ({
            text: document.body.innerText.slice(-750),
            state: window.session?.s.time,
            frame: window.film?.at(-1),
            drawn: window.drawn,
          }))
          .catch(() => null),
        errors,
      )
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
