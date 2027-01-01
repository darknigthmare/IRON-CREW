import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachCrew } from './src/crew-server.js'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.opus': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
}

async function serve(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost')
    const name = decodeURIComponent(url.pathname)
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name))
    if (!file.startsWith(root) || !['HEAD', 'GET'].includes(req.method)) {
      return res.writeHead(403).end()
    }
    const body = await readFile(file)
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Content-Length': body.length,
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    res.writeHead(404).end('Fichier introuvable')
  }
}

export async function createServer({ dev = false } = {}) {
  const server = http.createServer()
  const vite =
    dev &&
    (await (
      await import('vite')
    ).createServer({
      server: { middlewareMode: true, hmr: { server, path: '/__vite' }, watch: null },
    }))
  server.on('request', dev ? vite.middlewares : serve)
  const sockets = attachCrew(server)
  async function close() {
    for (const ws of sockets.clients) ws.terminate()
    if (vite) await vite.close()
    await new Promise((resolve) => server.close(resolve))
  }
  return { server, close }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server } = await createServer({ dev: process.argv.includes('--dev') })
  const portArg = process.argv.indexOf('--port')
  const port = Number(process.env.PORT ?? (portArg > 0 ? process.argv[portArg + 1] : 3000))
  server.listen(port, '0.0.0.0', () => console.log('IRON CREW — port ' + server.address().port))
}
