import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { WebSocket } from 'ws'
import service from '../api/crew.js'
import { packModel } from '../scripts/vercel-build.js'
import { hasEmbeddedModels, loadModel } from '../src/model-data.js'

const source = await readFile(new URL('../public/models/renault-ft.glb', import.meta.url))
const sha = createHash('sha256').update(source).digest('hex')
const pointer = Buffer.from(
  'version https://git-lfs.github.com/spec/v1\noid sha256:' + sha + '\nsize ' + source.length + '\n',
)
const revision = 'ab'.repeat(20)

test('Vercel · modèle binaire et pointeur Git LFS produisent la même ressource sans perte', async (t) => {
  const local = await packModel('renault-ft', source)
  const remote = await packModel('renault-ft', pointer, revision, async (url) => {
    assert.equal(
      url,
      'https://media.githubusercontent.com/media/darknigthmare/IRON-CREW/' +
        revision +
        '/public/models/renault-ft.glb',
    )
    return new Response(source)
  })
  assert.match(local.name, /^renault-ft-[a-f0-9]{16}\.glb\.gz$/)
  assert.equal(local.name, remote.name)
  assert.deepEqual(gunzipSync(remote.bytes), source)
  assert.ok(local.bytes.length < source.length)
  globalThis.window = {}
  globalThis.__IRON_MODELS__ = { 'renault-ft': local.name }
  t.after(() => {
    delete globalThis.window
    delete globalThis.__IRON_MODELS__
  })
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/models/' + local.name)
    return new Response(local.bytes)
  })
  const result = await loadModel('renault-ft', '/models/', new AbortController().signal)
  assert.deepEqual(Buffer.from(result), source)
})

test('Vercel · échec de compilation sur un pointeur sans révision, un GLB invalide ou un contenu altéré', async () => {
  await assert.rejects(packModel('test', pointer, 'main'), /git lfs pull/)
  await assert.rejects(packModel('test', Buffer.from('oops')), /GLB invalide/)
  await assert.rejects(
    packModel('test', pointer, revision, async () => new Response(null, { status: 404 })),
    /HTTP 404/,
  )
  const altered = Buffer.from(source)
  altered[500] ^= 1
  await assert.rejects(
    packModel('test', pointer, revision, async () => new Response(altered)),
    /contenu Git LFS incorrect/,
  )
})

test(
  'Vercel · deux clients rejoignent le même équipage de la fonction WebSocket',
  { timeout: 8000 },
  async (t) => {
    const clients = []
    t.after(async () => {
      for (const ws of clients) ws.terminate()
      await new Promise((resolve) => service.close(resolve))
    })
    service.listen(0, '127.0.0.1')
    await once(service, 'listening')
    const host = '127.0.0.1:' + service.address().port + '/api/crew'
    assert.equal((await fetch('http://' + host)).status, 426)
    async function board(role, code) {
      const ws = new WebSocket('ws://' + host)
      clients.push(ws)
      await once(ws, 'open')
      const joined = once(ws, 'message')
      ws.send(JSON.stringify({ type: 'join', role, code, name: role }))
      const msg = JSON.parse((await joined)[0])
      assert.equal(msg.type, 'joined')
      return msg.code
    }
    const code = await board('driver')
    assert.match(code, /^[A-Z0-9]{5}$/)
    assert.equal(await board('gunner', code), code)
    const [data] = await once(clients[0], 'message')
    assert.deepEqual(JSON.parse(data).occupants, { driver: 'driver', gunner: 'gunner' })
  },
)

test('collection autonome · décompression du modèle sélectionné hors réseau', async (t) => {
  const { bytes } = await packModel('renault-ft', source)
  const data = { textContent: bytes.toString('base64') }
  globalThis.window = {}
  globalThis.document = { getElementById: (id) => (id === 'iron-model-renault-ft' ? data : null) }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'))
  assert.ok(hasEmbeddedModels())
  const signal = new AbortController().signal
  assert.deepEqual(Buffer.from(await loadModel('renault-ft', '', signal)), source)
  await assert.rejects(loadModel('renault-ft', '', AbortSignal.abort()), { name: 'AbortError' })
})
