const inlineModel = (id) => globalThis.document?.getElementById('iron-model-' + id)
export const hasEmbeddedModels = () => !!(window.ironCrewModels || inlineModel('renault-ft'))

function inflate(stream, signal) {
  const bytes = stream.pipeThrough(new DecompressionStream('gzip'), { signal })
  return new Response(bytes).arrayBuffer()
}

// The static build packs each GLB separately. Keep plain files for local
// inspection, Blender exports and the optional offline data URL override.
export async function loadModel(id, directory, signal) {
  const local = window.ironCrewModels?.[id]
  const inline = !local && inlineModel(id)
  if (inline) {
    signal?.throwIfAborted()
    const base64 = inline.textContent
    const compressed = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(base64)
      : Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    return inflate(new Blob([compressed]).stream(), signal)
  }
  const compressed = !local && typeof __IRON_MODELS__ !== 'undefined' && __IRON_MODELS__[id]
  const url = local || directory + (compressed || encodeURIComponent(id) + '.glb')
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return compressed ? inflate(response.body, signal) : response.arrayBuffer()
}
