import http from 'node:http'
import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { createSim, step, ROLES, intercom } from './src/sim.js'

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

const send = (ws, payload) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload))
}
const axis = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(-1, n)) : 0)
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
const dt = 1 / 60
const actions = {
  driver: ['engine', 'brake'],
  gunner: ['fire'],
  loader: ['ap', 'he', 'load'],
  commander: ['hatch', 'mark'],
}
const shared = ['order', 'repair', 'reset']

// The simulation only sees occupied seats. A dropped connection hands its
// controls back to the AI at the next tick, without resetting vehicle state.
export async function createServer({ dev = false } = {}) {
  const rooms = new Map()
  const server = http.createServer()
  const vite =
    dev &&
    (await (
      await import('vite')
    ).createServer({
      server: { middlewareMode: true, hmr: false },
    }))
  server.on('request', dev ? vite.middlewares : serve)
  const sockets = new WebSocketServer({ server, path: '/crew', maxPayload: 2048 })
  sockets.on('connection', (ws) => {
    let room
    const client = { ws, role: null, input: { actions: [] } }
    const error = (message) => send(ws, { type: 'error', message })
    const join = (msg) => {
      if (!ROLES.includes(msg.role)) return error('Poste invalide.')
      if (!room) {
        if (typeof (msg.name ?? '') !== 'string') return error('Indicatif invalide.')
        if (typeof (msg.code ?? '') !== 'string') return error('Code invalide.')
        let code = (msg.code ?? '').trim().toUpperCase()
        if (code) {
          if (!/^[A-Z0-9]{5}$/.test(code)) return error('Code invalide.')
          room = rooms.get(code)
          if (!room) return error('Équipage introuvable. Vérifiez le code.')
        } else {
          if (!['mission', 'training'].includes(msg.mode ?? 'mission')) return error('Mode invalide.')
          if (rooms.size >= 128) return error('Serveur complet.')
          do {
            code = makeCode()
          } while (rooms.has(code))
          const mode = msg.mode === 'training' ? 'training' : 'mission'
          room = { code, state: createSim(mode, msg.weather), crew: new Map() }
          rooms.set(code, room)
        }
        client.name =
          (msg.name ?? '')
            .replace(/[^\p{L}\p{N} _.-]/gu, '')
            .trim()
            .slice(0, 20) || 'Pilote'
      }
      const occupied = room.crew.get(msg.role)
      if (occupied && occupied !== client) return error('Ce poste est déjà occupé.')
      room.crew.delete(client.role)
      client.role = msg.role
      client.input = { actions: [] }
      room.crew.set(client.role, client)
      send(ws, { type: 'joined', role: client.role, code: room.code, mode: room.state.mode })
      broadcast(room)
    }
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('message', (data) => {
      let msg
      try {
        msg = JSON.parse(data)
      } catch {
        return
      }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return
      if (msg.type === 'join' && !client.role) {
        room = undefined
        return join(msg)
      }
      if (!client.role) return
      if (msg.type === 'role') return join(msg)
      if (msg.type === 'radio' && performance.now() >= (client.cooldown ?? 0)) {
        intercom(room.state, client.role, msg.text)
        client.cooldown = performance.now() + 1200
        return
      }
      if (msg.type !== 'input') return
      client.last = performance.now()
      const input = client.input
      if (client.role === 'driver') {
        input.drive = axis(msg.drive)
        input.steer = axis(msg.steer)
      } else if (client.role === 'gunner') {
        input.turn = axis(msg.turn)
        input.lift = axis(msg.lift)
      }
      // Accumulate taps between physics ticks. Never trust a client-supplied
      // role, vehicle pose, inventory count, time step or score.
      if (Array.isArray(msg.actions)) {
        for (const act of msg.actions) {
          if (!shared.includes(act) && !actions[client.role].includes(act)) continue
          if (!input.actions.includes(act)) input.actions.push(act)
        }
      }
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (!client.role) return
      room.crew.delete(client.role)
      room.idleSince = performance.now()
      broadcast(room)
    })
  })

  function broadcast(room) {
    if (!room.crew.size) return
    const occupants = {}
    for (const [role, player] of room.crew) occupants[role] = player.name
    const packet = JSON.stringify({ type: 'state', state: room.state, occupants })
    for (const { ws } of room.crew.values()) {
      if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 64 * 1024) ws.send(packet)
    }
  }

  // Empty rooms are paused for fifteen minutes, including the last player's
  // reconnect window. Bound catch-up work after stalls; snapshots run at 20 Hz.
  let previous = performance.now()
  let budget = 0,
    tick = 0
  const loop = setInterval(() => {
    const now = performance.now()
    budget += Math.min(0.25, (now - previous) / 1000)
    previous = now
    while (budget >= dt) {
      budget -= dt
      tick++
      for (const [code, room] of rooms) {
        if (!room.crew.size) {
          if (now - room.idleSince > 900_000) rooms.delete(code)
          continue
        }
        const inputs = {}
        for (const [role, player] of room.crew) {
          if (now - player.last > 600) player.input = { actions: [] }
          inputs[role] = player.input
        }
        step(room.state, inputs, dt)
        for (const input of Object.values(inputs)) input.actions.length = 0
        if (tick % 3 === 0) broadcast(room)
      }
    }
  }, 1000 / 60)
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 5000)

  async function close() {
    clearInterval(loop)
    clearInterval(heartbeat)
    for (const ws of sockets.clients) ws.terminate()
    sockets.close()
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
