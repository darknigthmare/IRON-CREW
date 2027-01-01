import { createSim, step } from './sim.js'
import { estimateMemory } from './benchmark-memory.js'

export const presets = ['Économie', 'Équilibré', 'Cinéma']
export const routeId = 'orne-04-v1'
export function timings(values) {
  const ordered = values.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b)
  const n = ordered.length
  if (!n) return null
  const percentile = (p) => Math.round(1000 * ordered[Math.ceil(p * n) - 1]) / 1000
  return { n, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) }
}
export function identify(renderer) {
  if (
    /swiftshader|llvmpipe|softpipe|software|lavapipe|warp rasterizer|microsoft basic render/i.test(renderer)
  )
    return 'software'
  if (!renderer || /^(WebKit WebGL|Mozilla|ANGLE|WebGL)$/i.test(renderer)) return 'unknown'
  return 'adapter'
}

// Trente secondes au Val d’Orne. Pré-calcul en pas fixes de 1/60 s, sans clavier,
// réseau, stockage local ni horloge murale. Les trois niveaux lisent les mêmes poses.
export function route(samples) {
  if (!Number.isInteger(samples) || samples < 6 || samples > 600)
    throw new RangeError('Nombre d’images invalide.')
  const state = createSim('training', 'clear', { mapId: 'orne' })
  const frames = []
  const idle = { actions: [] }
  let tick = 0
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1)
    const target = Math.round(t * 1800)
    while (tick < target) {
      const drive = tick < 176 ? 0.12 : tick < 1525 ? 0.59 : 0
      const actions = !tick ? ['engine'] : tick === 1525 ? ['brake'] : []
      step(
        state,
        { driver: { drive, steer: 0, actions }, commander: idle, gunner: idle, loader: idle },
        1 / 60,
      )
      tick++
    }
    const role = t < 0.31 ? 'outside' : t < 0.62 ? 'driver' : 'outside'
    const view = { stable: true, pitch: -0.13, yaw: 0, optic: false }
    if (role === 'outside') {
      const rotation = t < 0.31 ? 1.06 + t * 3.1 : 2.55 + (t - 0.62) * 5.35
      view.orbit = { rotation, tilt: t < 0.31 ? 0.22 : 0.35, zoom: t < 0.31 ? 6.5 : 9.5 }
    }
    frames.push({ s: structuredClone(state), role, view })
  }
  return frames
}

function adapter(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
  return {
    renderer,
    vendor: gl.getParameter(info?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
    kind: identify(renderer),
  }
}
// Mesure WebGL asynchrone quand le navigateur l'autorise. En cas de perte
// d'horloge, on écarte les données GPU du passage entier.
function clock(gl, software) {
  const ext = !software && gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let active = null,
    invalid = false
  const queries = []
  const values = []
  function poll() {
    if (!ext) return
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) invalid = true
    while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = queries.shift()
      values.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(query)
    }
  }
  function close() {
    if (active) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      gl.deleteQuery(active)
    }
    for (const query of queries) gl.deleteQuery(query)
  }
  return {
    poll,
    close,
    start() {
      if (ext && !invalid) {
        active = gl.createQuery()
        if (active) gl.beginQuery(ext.TIME_ELAPSED_EXT, active)
      }
    },
    end(submitted) {
      if (!active) return
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      if (submitted) queries.push(active)
      else gl.deleteQuery(active)
      active = null
    },
    results() {
      poll()
      return {
        status: invalid ? 'disjoint' : !ext ? 'unavailable' : queries.length ? 'incomplete' : 'ok',
        ms: invalid ? null : timings(values),
      }
    },
  }
}

function nextFrame(signal) {
  signal.throwIfAborted()
  if (document.hidden) throw Error('Onglet masqué pendant le test.')
  return new Promise((resolve, reject) => {
    const abort = () => {
      cancelAnimationFrame(id)
      reject(signal.reason)
    }
    const id = requestAnimationFrame(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    })
    signal.addEventListener('abort', abort, { once: true })
  })
}
function png(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('Échec de la capture.'))), 'image/png'),
  )
}
function checkpoint(gl) {
  // Lecture d'un pixel, hors de la série chronométrée. Inclut la première
  // compilation et le rendu effectif dans le coût de démarrage de la scène.
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
}
async function runPreset({ host, createScene, signal, onProgress }, frames, quality) {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'display:block;width:100%;height:auto'
  canvas.setAttribute('aria-label', 'Parcours de mesure · ' + presets[quality])
  host.replaceChildren(canvas)
  await nextFrame(signal)
  const started = performance.now()
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  })
  if (!gl) throw Error('WebGL 2 indisponible sur cet appareil.')
  const memory = estimateMemory(gl)
  const device = adapter(gl)
  const timer = clock(gl, device.kind === 'software')
  const framesMs = [],
    triangles = [],
    calls = []
  let scene,
    retries = 0
  const width = innerWidth,
    height = innerHeight
  async function render({ s, role, view }, measure = false) {
    while (true) {
      await nextFrame(signal)
      if (gl.isContextLost()) throw Error('Contexte WebGL perdu.')
      if (width !== innerWidth || height !== innerHeight)
        throw Error('Fenêtre redimensionnée. Relancez le parcours.')
      if (measure) {
        timer.poll()
        timer.start()
      }
      const submitted = scene.render(s, role, view, 1 / 60)
      if (measure) timer.end(submitted)
      if (submitted) return performance.now()
      if (submitted === false) throw Error('Rendu interrompu.')
      if (measure) retries++
    }
  }
  try {
    scene = createScene(canvas, { quality, adaptive: false }, 'orne')
    scene.resize()
    await render(frames[0])
    checkpoint(gl)
    const startupMs = Math.round(performance.now() - started)
    const indices = [0, Math.floor(frames.length / 2), frames.length - 1]
    // Un rendu de chaque point de vue pour amorcer tous les programmes.
    for (const i of indices) await render(frames[i])
    let last = await render(frames[0]),
      refreshed = last
    for (const [index, frame] of frames.entries()) {
      const now = await render(frame, true)
      framesMs.push(now - last)
      last = now
      const d = scene.diagnostics()
      triangles.push(d.triangles)
      calls.push(d.calls)
      if (index === frames.length - 1 || now - refreshed >= 500) {
        onProgress(quality, index + 1)
        refreshed = now
      }
    }
    const counters = scene.diagnostics()
    const buffers = memory.snapshot()
    const captures = []
    for (const index of indices) {
      await render(frames[index])
      const blob = await png(canvas)
      captures.push({ name: 'iron-crew-' + routeId + '-q' + quality + '-' + index + '.png', index, blob })
    }
    const gpu = timer.results()
    const { width: w, height: h, pipeline, textures } = counters
    const report = {
      quality,
      preset: presets[quality],
      adapter: device,
      width: w,
      height: h,
      pipeline,
      textures,
      shadows: canvas.dataset.shadows === 'true',
      startupMs,
      frameMs: timings(framesMs),
      gpu,
      triangles: timings(triangles),
      drawCalls: timings(calls),
      buffers,
      retries,
      captures: captures.map(({ name, index, blob }) => ({ name, index, bytes: blob.size })),
      framesMs: framesMs.map((x) => Math.round(x * 1000) / 1000),
    }
    return { report, captures }
  } finally {
    try {
      timer.close()
      scene?.dispose()
    } finally {
      memory.close()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    }
  }
}
export async function runBenchmark({
  createScene,
  host,
  signal,
  label = '',
  samples = 120,
  onProgress = () => {},
  onResult = () => {},
}) {
  const frames = route(samples)
  const report = {
    format: 1,
    game: 'Iron Crew 0.12.0',
    route: routeId,
    started: new Date().toISOString(),
    label: String(label).trim().slice(0, 64),
    viewport: [innerWidth, innerHeight],
    pixelRatio: devicePixelRatio,
    agent: navigator.userAgent,
    samples,
    methodology:
      'Intervalles entre soumissions WebGL réussies. P50, P95 et P99 au rang supérieur. Démarrage de scène jusqu’à lecture du premier pixel. GPU uniquement par EXT_disjoint_timer_query_webgl2. Mémoire estimée en octets alloués à WebGL, hors framebuffer par défaut et frais du pilote.',
    runs: [],
  }
  for (let quality = 0; quality < presets.length; quality++) {
    onProgress(quality, 0)
    const result = await runPreset({ host, createScene, signal, onProgress }, frames, quality)
    signal.throwIfAborted()
    report.runs.push(result.report)
    onResult(result)
  }
  return report
}
