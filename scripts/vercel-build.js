import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { build } from 'vite'

const compress = promisify(gzip)
const digest = (data) => createHash('sha256').update(data).digest('hex')

// Git providers can hand the builder a 132-byte LFS pointer. Resolve only
// the project's public file at this exact revision, and verify its LFS OID.
export async function packModel(id, file, revision, request = fetch) {
  if (!/^[a-z0-9-]+$/.test(id)) throw Error('Identifiant de blindé invalide')
  const pointer =
    file.length < 512 &&
    /^version https:\/\/git-lfs\.github\.com\/spec\/v1\noid sha256:([a-f0-9]{64})\nsize (\d+)\n?$/.exec(
      file.toString(),
    )
  if (pointer) {
    if (!/^[a-f0-9]{40}$/.test(revision)) throw Error(id + ' · git lfs pull requis')
    const url =
      'https://media.githubusercontent.com/media/darknigthmare/IRON-CREW/' +
      revision +
      '/public/models/' +
      id +
      '.glb'
    const response = await request(url, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw Error(id + ' · Git LFS HTTP ' + response.status)
    file = Buffer.from(await response.arrayBuffer())
    if (file.length !== Number(pointer[2]) || digest(file) !== pointer[1])
      throw Error(id + ' · contenu Git LFS incorrect')
  }
  if (
    file.length < 20 ||
    file.toString('ascii', 0, 4) !== 'glTF' ||
    file.readUInt32LE(4) !== 2 ||
    file.readUInt32LE(8) !== file.length
  )
    throw Error(id + ' · GLB invalide')
  const bytes = await compress(file, { level: 7 })
  return { name: id + '-' + digest(bytes).slice(0, 16) + '.glb.gz', bytes, original: file.length }
}

async function release() {
  const catalog = JSON.parse(await readFile('assets/vehicles/catalog.json'))
  const models = []
  for (let i = 0; i < catalog.length; i += 4) {
    const batch = await Promise.all(
      catalog.slice(i, i + 4).map(async ({ id }) => {
        const file = await readFile('public/models/' + id + '.glb')
        return { id, ...(await packModel(id, file, process.env.VERCEL_GIT_COMMIT_SHA)) }
      }),
    )
    models.push(...batch)
  }
  const names = Object.fromEntries(models.map(({ id, name }) => [id, name]))
  await build({
    mode: 'vercel',
    define: { __IRON_MODELS__: JSON.stringify(names) },
    build: { copyPublicDir: false },
  })
  await cp('public', 'dist', { recursive: true, filter: (path) => basename(path) !== 'models' })
  await mkdir('dist/models', { recursive: true })
  for (const { name, bytes } of models) await writeFile('dist/models/' + name, bytes)
  console.log(
    models.length,
    'GLB ·',
    models.reduce((sum, m) => sum + m.original, 0),
    '→',
    models.reduce((sum, m) => sum + m.bytes.length, 0),
    'octets gzip',
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await release()
