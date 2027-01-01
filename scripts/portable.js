// Une seule page autonome, sans dépendance réseau, pour les postes sans Node.
import { build } from 'vite'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { credits } from '../vite.config.js'

const { output } = await build({
  configFile: false,
  build: {
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: 4 * 1024 * 1024,
    rollupOptions: { input: 'src/main.js', output: { inlineDynamicImports: true, format: 'iife' } },
  },
})
const image = async (name, mime) =>
  'data:image/' + mime + ';base64,' + (await readFile('public/' + name, 'base64'))
const css = output
  .find((f) => f.fileName.endsWith('.css'))
  .source.replaceAll('/belier.webp', await image('belier.webp', 'webp'))
const js = output.find((f) => f.type === 'chunk').code.replace(/<\/script/gi, '<\\/script')
const html = (await readFile('index.html', 'utf8'))
  .replace('/insigne.svg', await image('insigne.svg', 'svg+xml'))
  .replace(/<link rel="preload"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(/<script [^>]+><\/script>/, () => '<script>' + js + '</script>')
  .replace('</body>', () => '<script type="text/plain" id="licences">' + credits() + '</script></body>')
if (css.includes('/assets/') || output.some((f) => f.type === 'asset' && !f.fileName.endsWith('.css')))
  throw Error('Ressource externe inattendue')
await mkdir('build', { recursive: true })
await writeFile('build/IRON-CREW.html', html)
console.log('build/IRON-CREW.html')
