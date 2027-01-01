import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

export function credits() {
  const sources = ['three', '@fontsource/barlow', '@fontsource/barlow-condensed', '@fontsource/ibm-plex-mono']
  return (
    readFileSync('docs/TEXTURES.txt', 'utf8') +
    '\n' +
    sources.map((id) => id + '\n' + readFileSync(`node_modules/${id}/LICENSE`, 'utf8')).join('\n\n')
  )
}

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/three.core.')) return 'core'
          if (id.includes('/three/')) return 'webgl'
        },
      },
    },
  },
  plugins: [
    {
      name: 'licences',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'licences.txt', source: credits() })
      },
    },
  ],
})
