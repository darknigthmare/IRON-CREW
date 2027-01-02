// Lieux-dits, arbre couché, brume des creux, sol détrempé et lueurs d'orage.
// MAP_ID=orne|cimes|delta|chaine, QUALITY=0..2, IRON_SHOTS=dossier pour garder les vues.
const { chromium } = require('playwright')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')

async function check() {
  const { createServer } = await import('../server.js')
  const service = await createServer({ dev: true })
  const map = process.env.MAP_ID || 'orne'
  const quality = Number(process.env.QUALITY ?? 1)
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
    const page = await browser.newPage({ viewport: { width: 864, height: 486 } })
    page.setDefaultTimeout(180000)
    page.on('pageerror', (e) => errors.push(e.stack))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto('http://127.0.0.1:' + service.server.address().port + '/')
    const list = await page.evaluate(
      async ({ mapId, quality }) => {
        const { createScene } = await import('/src/play.js')
        const { createSim } = await import('/src/sim.js')
        const { terrainFor } = await import('/src/terrain.js')
        const { roadSites, roadside } = await import('/src/road-events.js')
        const { hollowMist } = await import('/src/ground-mist.js')
        const { watchPosts } = await import('/src/watch-posts.js')
        const { bolt } = await import('/src/sky-cycle.js')
        const t = terrainFor(mapId)
        const canvas = document.createElement('canvas')
        const prefs = { quality, adaptive: false, advanced: true }
        const scene = createScene(canvas, prefs, mapId)
        scene.resize()
        const copy = document.createElement('canvas')
        copy.width = canvas.width
        copy.height = canvas.height
        const ctx = copy.getContext('2d', { willReadFrequently: true })
        const sim = createSim('mission', 'clear', { mapId, operation: 'endurance' })
        const tree = roadSites(t).find((p) => p.kind === 'tree')
        // Creux le plus embrumé de la route.
        let hollow = { density: -1 }
        for (let z = 400; z > t.route.at(-1).z; z -= 40) {
          const m = hollowMist({ ...sim, z, x: t.roadX(z), weather: 'dusk' }, t)
          if (m.density > hollow.density) hollow = { ...m, z }
        }
        let strike
        for (let n = 1; !strike; n++) strike = bolt(n)
        const state = (z, more) => {
          const x = t.roadX(z)
          const yaw = Math.atan2(t.roadX(z - 6) - x, 6)
          return { ...sim, x, z, y: t.height(x, z), yaw, engine: true, time: 23, ...more }
        }
        const look = (from, to, pitch = -0.04) => ({
          walker: { x: from.x, z: from.z, stride: 0 },
          yaw: Math.atan2(to.x - from.x, from.z - to.z),
          pitch,
        })
        const views = {
          arbre: () => ({
            s: state(tree.z + 60),
            ...look(roadside(t, tree, false, 19, 1.5), roadside(t, tree, false, 0, 0), -0.08),
          }),
          arbreOuvert: () => ({
            s: state(tree.z + 60, {
              road: { seen: { [tree.id + 'n']: 'cleared' }, active: null, rounds: 0 },
            }),
            ...look(roadside(t, tree, false, 19, 1.5), roadside(t, tree, false, 0, 0), -0.08),
          }),
          // Même creux avec puis sans la nappe, vu de la route en y descendant.
          brume: () => {
            const at = { x: t.roadX(hollow.z + 130), z: hollow.z + 130 }
            return {
              s: state(hollow.z + 90, { weather: 'dusk' }),
              ...look(at, { x: t.roadX(hollow.z), z: hollow.z }, -0.05),
            }
          },
          sansBrume: () => views.brume(),
          solDebut: () => ({
            s: state(tree.z + 200, { weather: 'rain', time: 5 }),
            yaw: 0,
            pitch: -0.1,
            orbit: { rotation: 0.3, tilt: 0.2, zoom: 13 },
          }),
          solFin: () => ({
            s: state(tree.z + 200, { weather: 'rain', time: 2405 }),
            yaw: 0,
            pitch: -0.1,
            orbit: { rotation: 0.3, tilt: 0.2, zoom: 13 },
          }),
          calme: () => ({
            s: state(tree.z + 200, { weather: 'rain', night: true, time: strike.at - 0.5 }),
            ...look(
              roadside(t, tree, false, 190, 2),
              {
                x: t.roadX(tree.z + 190) + 60 * Math.cos(strike.azimuth),
                z: tree.z + 190 + 60 * Math.sin(strike.azimuth),
              },
              0.16,
            ),
          }),
          eclair: () => ({
            ...views.calme(),
            s: state(tree.z + 200, { weather: 'rain', night: true, time: strike.at + 0.08 }),
          }),
        }
        const herd = roadSites(t).find((p) => p.kind === 'herd')
        const back = { z: t.garage.z }
        const meet = (time, panic = false) =>
          state(herd.z - 45, {
            goal: back,
            yaw: Math.PI,
            road: {
              seen: {},
              rounds: 0,
              active: { key: herd.id + 's', site: herd.id, kind: 'herd', time, panic },
            },
          })
        const fromHerd = (s) => ({
          s,
          ...look(roadside(t, herd, false, -17, 3), roadside(t, herd, false, 0, 0), -0.08),
        })
        views.troupeau = () => fromHerd(meet(0))
        views.troupeauPasse = () => fromHerd(meet(9))
        const post = watchPosts(t)[0]
        views.fanion = () => ({
          s: state(post.at + 120, { goal: t.route.at(-1) }),
          ...look(roadside(t, { z: post.at }, false, 24, 0), post, 0.04),
        })
        views.fanionVert = () => ({
          ...views.fanion(),
          s: state(post.at + 120, {
            goal: t.route.at(-1),
            road: {
              seen: Object.fromEntries(roadSites(t).map((p) => [p.id + 'n', 'clean'])),
              rounds: 0,
              active: null,
            },
          }),
        })
        const bird = t.places.find((p) => ['foin', 'ruine', 'croix'].includes(p.kind))
        views.oiseaux = () => ({
          s: state(bird.at + 20, { speed: 8 }),
          ...look({ x: t.roadX(bird.at - 26), z: bird.at - 26 }, bird, 0.16),
          flight: 2.2,
        })
        const seen = new Set()
        for (const p of t.places) {
          if (seen.has(p.kind)) continue
          seen.add(p.kind)
          views[p.kind] = () => {
            const at = { x: t.roadX(p.at + 11) - p.side * 1.5, z: p.at + 11 }
            return { s: state(p.at + 40), ...look(at, p, 0) }
          }
        }
        const pixels = {}
        window.shoot = (name, role) => {
          const { s, walker, flight = 0, ...view } = views[name]()
          prefs.mist = name !== 'sansBrume'
          for (let i = 0; i < 3; i++)
            scene.render(
              { ...s, time: s.time + (i ? flight : 0) },
              role ?? 'outside',
              { stable: true, optic: false, pairFirst: true, ...view },
              i ? 1 / 60 : 20,
              walker,
            )
          ctx.drawImage(canvas, 0, 0)
          pixels[name] = ctx.getImageData(0, 0, copy.width, copy.height).data
          let sum = 0
          for (let i = 0; i < pixels[name].length; i += 4) sum += pixels[name][i + 1]
          return {
            jpg: copy.toDataURL('image/jpeg', 0.94).split(',')[1],
            mean: (4 * sum) / pixels[name].length,
            error: canvas.getContext('webgl2').getError(),
          }
        }
        window.differ = (a, b) => {
          let n = 0
          for (let i = 0; i < pixels[a].length; i += 4) n += Math.abs(pixels[a][i + 1] - pixels[b][i + 1]) > 8
          return (400 * n) / pixels[a].length
        }
        // Écart rouge moins vert le plus marqué au centre, là où flotte le fanion.
        window.tint = (name, sign) => {
          let strongest = -255
          for (let y = copy.height * 0.3; y < copy.height * 0.6; y++)
            for (let x = copy.width * 0.45; x < copy.width * 0.55; x++) {
              const i = 4 * (Math.floor(y) * copy.width + Math.floor(x))
              strongest = Math.max(strongest, sign * (pixels[name][i] - pixels[name][i + 1]))
            }
          return strongest
        }
        window.finish = () => scene.dispose()
        return Object.keys(views)
      },
      { mapId: map, quality },
    )
    await page.waitForLoadState('networkidle')
    // Première image à vide, le temps de compiler et d'envoyer les textures.
    await page.evaluate((key) => window.shoot(key), list[0])
    await page.waitForLoadState('networkidle')
    const means = {}
    for (const name of process.env.SCENES?.split(',') ?? list) {
      const { jpg, mean, error } = await page.evaluate((key) => window.shoot(key), name)
      means[name] = mean
      if (dir) await writeFile(dir + '/' + map + '-' + name + '.jpg', Buffer.from(jpg, 'base64'))
      assert.equal(error, 0, name)
      assert.ok(mean > 2 && mean < 250, name + ' ' + mean)
    }
    const differ = (a, b) => page.evaluate(([x, y]) => window.differ(x, y), [a, b])
    if (!process.env.SCENES) {
      const results = {
        arbre: await differ('arbre', 'arbreOuvert'),
        troupeau: await differ('troupeau', 'troupeauPasse'),
        fanionOrange: await page.evaluate(() => window.tint('fanion', 1)),
        fanionVert: await page.evaluate(() => window.tint('fanionVert', -1)),
        brume: await differ('brume', 'sansBrume'),
        sol: await differ('solDebut', 'solFin'),
        orage: await differ('calme', 'eclair'),
      }
      console.log(map, 'pixels modifiés en %', results)
      assert.ok(results.arbre > 4, 'Arbre dégagé invisible')
      assert.ok(results.troupeau > 1, 'Troupeau immobile')
      assert.ok(results.fanionOrange > 60, 'Fanion orange illisible')
      assert.ok(results.fanionVert > 40, 'Fanion vert illisible')
      assert.ok(results.brume > 3, 'Brume invisible')
      // La neige des Cimes ne forme ni flaque ni orage.
      if (map !== 'cimes') {
        assert.ok(results.sol > 1, 'Sol inchangé après quarante minutes de pluie')
        assert.ok(means.eclair > means.calme + 1, 'Éclair invisible')
        assert.ok(means.eclair < means.calme + 70, 'Éclair trop violent')
      }
    }
    assert.deepEqual(errors, [])
    await page.evaluate(() => window.finish())
    console.log(map, list.length + ' vues contrôlées, profil ' + quality)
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
