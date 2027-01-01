// Exécuter avec Playwright installé et CHROMIUM pointant sur Chromium.
// On rend le vrai graphe Web Audio dans un tampon stéréo sans sortie sonore.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
  try {
    const page = await browser.newPage({ offline: true })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.route('http://localhost/**', (route) => {
      const file = new URL(route.request().url()).pathname
      if (file === '/')
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Mix</title>' })
      if (!/^\/src\/[a-z-]+\.js$/.test(file)) return route.abort()
      return route.fulfill({
        contentType: 'text/javascript',
        path: path.resolve(__dirname, '..', file.slice(1)),
      })
    })
    await page.goto('http://localhost/')
    const report = await page.evaluate(async () => {
      const { AudioRig } = await import('/src/audio.js')
      const { createSim, step } = await import('/src/sim.js')
      const rate = 48000
      window.AudioContext = class extends OfflineAudioContext {
        constructor() {
          super(2, rate, rate)
        }
      }
      async function sample({
        mono = false,
        mute = false,
        priority = false,
        look = 0,
        distance = 4,
        hatch,
        route = false,
        wake = false,
      } = {}) {
        // Les comparaisons de niveau utilisent les mêmes échantillons de bruit.
        let seed = 444
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        const options = { volume: 0.55, mono, mute, radioPriority: priority }
        const rig = new AudioRig({ ...options, mute: wake })
        rig.unlock()
        if (wake) {
          if (rig.ctx) throw new Error('Démarrage à tort en mode muet')
          rig.configure(options)
        }
        const s = createSim('mission', 'rain', { operation: 'escorte' })
        s.engine = true
        if (route) {
          for (let i = 0; i < 600 && !s.dispatched; i++) step(s, {}, 1 / 20)
          if (!s.dispatched) throw new Error('Le camion ne part pas.')
          rig.update(s, 'commander', 0.05, null)
          for (let i = 0; i < 5; i++) step(s, {}, 1 / 20)
          rig.update(s, 'commander', 0.25, null)
          if (!rig.truck) throw new Error('Moteur du camion absent')
        } else if (hatch !== undefined) {
          s.hatch = hatch
          s.engine = false
          rig.update(s, 'commander', 1 / 60, null)
        } else rig.update(s, 'outside', 1 / 60, { x: s.x + distance, z: s.z + 2.67 }, look)
        if (mute) rig.configure(options)
        if (wake) {
          rig.blast(true, true)
          rig.idle()
          if (rig.impulses.size) throw new Error('Effets différés conservés pendant la pause')
          rig.update(s, 'outside', 1 / 60, { x: s.x + distance, z: s.z + 2.67 }, look)
          if (rig.impulses.size) throw new Error('Radio répétée à la reprise')
          rig.idle(true)
          rig.update(s, 'outside', 1 / 60, { x: s.x + distance, z: s.z + 2.67 }, look)
          if (!rig.impulses.size) throw new Error('Annonce de mission ignorée')
          rig.configure({ ...options, mute: true })
          rig.configure(options)
          rig.update(s, 'outside', 1 / 60, { x: s.x + distance, z: s.z + 2.67 }, look)
        }
        const rendered = await rig.ctx.startRendering()
        const rms = [0, 0]
        const l = rendered.getChannelData(0),
          r = rendered.getChannelData(1)
        let separation = 0
        for (let i = rate / 2; i < rate; i++) {
          rms[0] += l[i] * l[i]
          rms[1] += r[i] * r[i]
          separation = Math.max(separation, Math.abs(l[i] - r[i]))
        }
        return { rms: rms.map((sum) => Math.sqrt((2 * sum) / rate)), separation }
      }
      return {
        left: await sample(),
        right: await sample({ look: Math.PI }),
        far: await sample({ distance: 30 }),
        mono: await sample({ mono: true }),
        mute: await sample({ mute: true }),
        duck: await sample({ priority: true }),
        closed: await sample({ hatch: 0 }),
        open: await sample({ hatch: 1 }),
        convoy: await sample({ route: true }),
        wake: await sample({ wake: true }),
      }
    })
    console.log(JSON.stringify(report))
    const { left, right, far, mono, mute, duck, closed, open, convoy } = report
    const energy = ({ rms }) => Math.hypot(...rms)
    assert.ok(left.rms[0] > left.rms[1] && right.rms[0] < right.rms[1])
    assert.ok(energy(left) > energy(far))
    assert.ok(energy(open) > energy(closed))
    assert.equal(energy(mute), 0)
    assert.ok(energy(mono) > 0 && mono.separation < 1e-6)
    assert.ok(energy(duck) > 0 && energy(duck) < 0.6 * energy(left))
    assert.ok(energy(convoy) > 0)
    assert.ok(energy(report.wake) > 0)
    assert.deepEqual(errors, [])
    console.log(
      'Web Audio • stéréo, orientation, distance, écoutille, camion, priorité radio, mono, pause et reprise après sourdine vérifiés.',
    )
  } finally {
    await browser.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
