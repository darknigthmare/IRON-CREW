import { dialog, safe } from './ui.js'
import { presets, routeId, runBenchmark } from './benchmark-run.js'

const format = (number) => number.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
const status = {
  software: 'Rendu logiciel · aucun GPU physique mesuré',
  unknown: 'Adaptateur non identifié',
  adapter: 'Adaptateur déclaré par le navigateur',
}
const quantiles = (ms) => [ms.p50, ms.p95, ms.p99].map(format).join(' / ') + ' ms'

function summary(r) {
  return (
    '<h3>' +
    r.preset +
    ' · ' +
    r.width +
    ' × ' +
    r.height +
    ' · ' +
    r.pipeline +
    '</h3>' +
    '<div class="row"><span>P50 / P95 / P99</span><strong>' +
    quantiles(r.frameMs) +
    '</strong></div>' +
    '<div class="row"><span>Temps GPU</span><b>' +
    (r.gpu.status === 'ok' && r.gpu.ms ? quantiles(r.gpu.ms) : 'Non mesuré') +
    '</b></div>' +
    '<div class="row"><span>Premier rendu</span><b>' +
    format(r.startupMs) +
    ' ms</b></div>' +
    '<div class="row"><span>Allocations WebGL · pic estimé</span><b>' +
    format(r.buffers.peakBytes / 1048576) +
    ' Mio</b></div>' +
    '<small>Médianes · ' +
    format(r.triangles.p50) +
    ' triangles · ' +
    format(r.drawCalls.p50) +
    ' appels de dessin. ' +
    format(r.textures) +
    ' textures en fin de parcours.</small>'
  )
}

// Les URL des fichiers restent disponibles jusqu'au prochain parcours ou à la fermeture.
export function openBenchmark() {
  dialog(
    'Val d’Orne · Bélier 04',
    'Banc graphique',
    '<p>Trois réglages sur le même trajet de 30 secondes simulées, du hangar à la route. Gardez cette fenêtre active sans la redimensionner.</p>' +
      '<label class="row">Configuration<input type="text" maxlength="64" id="bench-label" placeholder="Nom de la machine"></label>' +
      '<label class="row">Images par réglage<select id="bench-samples"><option value="120">120 · comparaison</option><option value="30">30 · essai court</option><option value="6">6 · vérification</option><option value="300">300 · série longue</option></select></label>' +
      '<small>En rendu logiciel, prévoyez plusieurs minutes. Les intervalles entre images incluent l’attente du navigateur. Les temps GPU dépendent des extensions disponibles. Les allocations WebGL donnent une estimation partielle de la mémoire vidéo.</small>' +
      '<div class="actions wrap"><button class="flat" data-act="back">Retour</button><button type="button" class="primary" id="bench-run">Lancer les trois réglages</button></div>' +
      '<p role="status" id="bench-status"></p><progress id="bench-progress" hidden style="width:100%;accent-color:var(--gold)"></progress>' +
      '<div id="bench-view" style="max-width:530px;margin:auto"></div>' +
      '<section id="bench-files"></section><div id="bench-results"></div>',
    true,
    true,
  )
  const get = (id) => document.getElementById('bench-' + id)
  const host = get('view'),
    progress = get('progress'),
    button = get('run'),
    info = get('status'),
    label = get('label'),
    size = get('samples'),
    results = get('results'),
    files = get('files')
  const urls = []
  let controller,
    closed = false
  const release = () => {
    for (const url of urls) URL.revokeObjectURL(url)
    urls.length = 0
    host.replaceChildren()
    files.replaceChildren()
    results.replaceChildren()
  }
  function download(parent, blob, name, title, image = false) {
    const link = document.createElement('a')
    link.download = name
    link.href = URL.createObjectURL(blob)
    urls.push(link.href)
    link.style.cssText = 'color:var(--gold);display:block;text-decoration:none;padding-top:12px;min-width:0'
    link.textContent = title
    link.setAttribute('aria-label', 'Télécharger ' + name)
    if (image) {
      const img = new Image()
      img.alt = ''
      img.src = link.href
      img.style.cssText = 'display:block;width:100%;margin-bottom:5px'
      link.prepend(img)
    }
    parent.append(link)
  }
  function onResult({ report, captures }) {
    if (closed) return
    const block = document.createElement('section')
    if (!results.childElementCount) {
      const info = document.createElement('p')
      info.innerHTML =
        '<b>' + status[report.adapter.kind] + '</b><br><small>' + safe(report.adapter.renderer) + '</small>'
      results.append(info)
    }
    block.innerHTML = summary(report)
    const gallery = document.createElement('div')
    gallery.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px'
    for (const [i, { name, blob }] of captures.entries())
      download(gallery, blob, name, ['Hangar', 'Cabine', 'Route'][i] + ' ↓', true)
    block.append(gallery)
    results.append(block)
  }
  async function start() {
    if (controller) {
      controller.abort()
      return
    }
    release()
    controller = new AbortController()
    const { signal } = controller
    const samples = Number(size.value)
    size.disabled = label.disabled = true
    progress.hidden = false
    progress.value = 0
    progress.max = presets.length * samples
    button.textContent = 'Interrompre'
    info.textContent = 'Chargement du moteur…'
    const interrupt = () => {
      if (document.hidden) controller?.abort()
    }
    document.addEventListener('visibilitychange', interrupt, { signal })
    try {
      const { createScene } = await import('./play.js')
      signal.throwIfAborted()
      const report = await runBenchmark({
        host,
        createScene,
        signal,
        samples,
        label: label.value,
        onResult,
        onProgress: (id, n) => {
          progress.value = id * samples + n
          info.textContent =
            presets[id] +
            ' · ' +
            (n === 0
              ? 'préparation de la scène…'
              : n === samples
                ? 'captures…'
                : n + ' / ' + samples + ' images')
        },
      })
      if (closed) return
      download(
        files,
        new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
        'iron-crew-' + routeId + '.json',
        'Télécharger le rapport JSON ↓',
      )
      info.textContent =
        'Parcours terminé · ' +
        samples +
        ' images par réglage. ' +
        (samples < 100
          ? 'Série courte, le P99 est le maximum.'
          : 'Les neuf captures sont téléchargeables ci-dessous.')
    } catch (error) {
      if (closed) return
      info.textContent = signal.aborted ? 'Parcours interrompu.' : 'Essai incomplet · ' + error.message
    } finally {
      document.removeEventListener('visibilitychange', interrupt)
      controller = null
      if (!closed) {
        button.textContent = 'Relancer les trois réglages'
        size.disabled = label.disabled = false
        progress.hidden = true
      }
    }
  }
  button.addEventListener('click', start)
  return () => {
    closed = true
    controller?.abort()
    button.removeEventListener('click', start)
    release()
  }
}
