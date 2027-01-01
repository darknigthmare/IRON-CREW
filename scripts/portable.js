// Une seule page autonome, sans dépendance réseau, pour les postes sans Node.
import { build } from 'vite'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { packModel } from './vercel-build.js'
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
const small = 'build/IRON-CREW.html'
await writeFile(small, html)
console.log(small)

// Store compressed, inert data blocks. Only the selected exhibit is decoded.
// The plain solo version stays small for users without the collection.
if (process.argv.includes('--museum')) {
  const catalog = JSON.parse(await readFile('assets/vehicles/catalog.json'))
  const blocks = []
  for (const { id } of catalog) {
    const file = await readFile('public/models/' + id + '.glb')
    const { bytes } = await packModel(id, file)
    blocks.push(
      '<script type="application/octet-stream" id="iron-model-' +
        id +
        '">' +
        bytes.toString('base64') +
        '</script>',
    )
  }
  const path = 'build/IRON-CREW-MUSEE.html'
  await writeFile(
    path,
    html.replace('<script>', () => blocks.join('\n') + '<script>'),
  )
  console.log(path, blocks.length, 'blindés intégrés')
}
