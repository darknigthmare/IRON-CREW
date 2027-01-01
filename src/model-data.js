// The static build packs each GLB separately. Keep plain files for local
// inspection, Blender exports and the optional offline data URL override.
export async function loadModel(id, directory, signal) {
  const local = window.ironCrewModels?.[id]
  const compressed = !local && typeof __IRON_MODELS__ !== 'undefined' && __IRON_MODELS__[id]
  const url = local || directory + (compressed || encodeURIComponent(id) + '.glb')
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error('HTTP ' + response.status)
  if (compressed) {
    const bytes = response.body.pipeThrough(new DecompressionStream('gzip'), { signal })
    return new Response(bytes).arrayBuffer()
  }
  return response.arrayBuffer()
}
