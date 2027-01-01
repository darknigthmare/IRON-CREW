// Optional WebGL 2 smoke test. Run from the repository root with Playwright available.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
;(async function () {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.route('http://optics.test/**', async (route) => {
      const file = new URL(route.request().url()).pathname
      if (file === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html>
        <script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
        <section id="game"><canvas width="321" height="173"></canvas></section><div id="overlay"></div>`,
        })
      if (!/^\/(src|node_modules\/three)\/[\w./-]+\.js$/.test(file)) return route.abort()
      return route.fulfill({ contentType: 'text/javascript', path: resolve('.' + file) })
    })
    await page.goto('http://optics.test/')
    const data = await page.evaluate(async () => {
      const { pipeline } = await import('/src/render.js')
      const T = await import('three')
      const canvas = document.querySelector('canvas')
      const renderer = new T.WebGLRenderer({ canvas })
      const camera = new T.PerspectiveCamera(73, 1, 0.022, 2400)
      const gl = renderer.getContext()
      const scene = new T.Scene()
      scene.background = new T.Color()
      const post = pipeline(renderer, scene, camera, { low: false, cinematic: true })
      if (canvas.dataset.metering !== 'hdr') throw Error('Profil Cinéma indisponible')
      const s = { x: 0, z: 0, time: 0, hatch: 0, weather: 'clear' }
      const rgba = new Uint8Array(4)
      function sample(grey, dt, role = 'driver', view = {}, scale = 1) {
        scene.background.setScalar(grey)
        s.time += dt
        post.render(s, role, view, dt, scale)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
        return rgba[0]
      }
      const dark = sample(0.02, 0.2)
      const glare = sample(0.26, 0.02)
      const settling = sample(0.26, 0.1)
      const bright = sample(0.26, 0.1, 'gunner')
      const closing = sample(0.02, 0.05, 'gunner')
      const recovery = sample(0.02, 0.25, 'gunner')
      const cut = sample(0.02, 0.001, 'loader')
      const minus = sample(0.1, 0.01, 'driver', { orbit: {}, ev: -1 })
      const neutral = sample(0.1, 0.01, 'driver', { orbit: {}, ev: 0 })
      const plus = sample(0.1, 0.01, 'driver', { orbit: {}, ev: 1 })
      const before = renderer.info.memory.textures
      for (let i = 0; i < 6; i++) {
        renderer.setSize(300 + 17 * i, 200 + i * 3)
        sample(0.1, 0.1, 'gunner', {}, 0.68)
      }
      const after = renderer.info.memory.textures
      post.dispose()
      const retained = renderer.info.memory.textures
      renderer.dispose()
      return {
        dark,
        glare,
        settling,
        bright,
        closing,
        recovery,
        cut,
        minus,
        neutral,
        plus,
        before,
        after,
        retained,
        glError: gl.getError(),
      }
    })
    console.log(data, errors)
    assert.deepEqual(errors, [])
    assert.equal(data.glError, 0)
    assert.ok(data.glare > data.settling && data.settling > data.bright)
    assert.ok(data.closing < data.recovery && data.recovery < data.cut)
    assert.equal(data.cut, data.dark)
    assert.ok(data.minus < data.neutral && data.neutral < data.plus)
    assert.equal(data.before, data.after)
    assert.equal(data.retained, 0)
    await page.evaluate(async () => {
      const { cinema } = await import('/src/cinema.js')
      const scene = {
        canvas: document.querySelector('canvas'),
        render(s, role, view) {
          window.angle = { role, ...view }
        },
      }
      window.openFilm = (vehicle, replay = false) =>
        cinema(
          {
            scene,
            s: { time: 2, vehicle },
            recorder: { start: 0, end: 3, pose: (time) => ({ time, vehicle }) },
          },
          replay,
          () => {},
          () => {},
        )
      window.cleanup = window.openFilm('belier')
    })
    assert.equal(await page.locator('#angle optgroup option').count(), 4)
    await page.selectOption('#angle', 'loader')
    await page.mouse.move(20, 25)
    await page.mouse.down()
    await page.mouse.move(158, 95, { steps: 5 })
    await page.mouse.up()
    await page.fill('#filmEv', '0.7')
    await page.waitForFunction(
      () => window.angle.yaw > 0 && window.angle.pitch < 0 && window.angle.ev === 0.7,
    )
    await page.mouse.dblclick(180, 45)
    await page.waitForFunction(() => window.angle.yaw === 0 && window.angle.pitch === 0)
    await page.selectOption('#angle', 'portrait-loader')
    await page.waitForFunction(() => window.angle.portrait && window.angle.role === 'loader')
    await page.evaluate(() => {
      window.cleanup()
      window.cleanup = window.openFilm('belierA', true)
    })
    assert.equal(await page.locator('#angle optgroup option').count(), 3)
    assert.equal(await page.locator('#angle [value="portrait-loader"]').count(), 0)
    await page.selectOption('#angle', 'portrait-commander')
    await page.waitForFunction(() => window.angle.portrait && window.angle.role === 'commander')
    await page.evaluate(() => window.cleanup())
    assert.equal(await page.locator('#cinema').count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
