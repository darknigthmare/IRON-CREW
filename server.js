import http from 'node:http'
import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { createSim, step, ROLES, rolesFor, intercom } from './src/sim.js'
import { validateCustom, OPERATIONS, LIVERIES } from './src/missions.js'
import { encodeSnapshot, FULL_INTERVAL } from './src/net.js'
import { createDuel, tickDuel } from './src/duel.js'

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
const automaticGunner = ['fire', 'ap', 'he']
const shared = ['order', 'repair', 'reset']

// The simulation only sees occupied seats. A dropped connection hands its
// controls back to the AI at the next tick, without resetting vehicle state.
export async function createServer({ dev = false } = {}) {
  const matches = new Map()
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
    let match, room
    const client = { ws, role: null, input: { actions: [] } }
    const error = (message) => send(ws, { type: 'error', message })
    const join = (msg) => {
      if (!ROLES.includes(msg.role)) return error('Poste invalide.')
      if (!room) {
        if (typeof (msg.name ?? '') !== 'string') return error('Indicatif invalide.')
        if (typeof (msg.code ?? '') !== 'string') return error('Code invalide.')
        let code = (msg.code ?? '').trim().toUpperCase()
        const visiting = !!code
        if (visiting) {
          if (!/^[A-Z0-9]{5}$/.test(code)) return error('Code invalide.')
          match = matches.get(code)
          if (!match) return error('Équipage introuvable. Vérifiez le code.')
        } else {
          if (!['mission', 'training'].includes(msg.mode ?? 'mission')) return error('Mode invalide.')
          if (msg.duel !== undefined && typeof msg.duel !== 'boolean') return error('Duel invalide.')
          if (msg.duel && msg.mode === 'training') return error('Choisissez une mission pour le duel.')
          if (matches.size >= 128) return error('Serveur complet.')
          do {
            code = makeCode()
          } while (matches.has(code))
          const mode = msg.mode === 'training' ? 'training' : 'mission'
          const operation = msg.operation ?? 'iris'
          const livery = msg.livery ?? 'olive'
          const custom = operation === 'custom' ? validateCustom(msg.custom) : null
          if (!OPERATIONS.some((item) => item.id === operation) && !custom) return error('Mission invalide.')
          if (!LIVERIES.includes(livery)) return error('Livrée invalide.')
          const vehicle = msg.vehicle === undefined ? 'belier' : msg.vehicle
          if (!rolesFor(vehicle).length) return error('Véhicule invalide.')
          if (!rolesFor(vehicle).includes(msg.role))
            return error('Ce véhicule ne possède pas de poste de chargeur.')
          const state = createSim(mode, msg.weather, { operation, livery, custom, vehicle })
          const duel = msg.duel ? createDuel(state) : null
          match = { code, duel, A: { state, crew: new Map() } }
          if (duel) match.B = { state: duel.states.B, crew: new Map() }
          matches.set(code, match)
        }
        // Un créateur appartient à A. Seul un nouvel arrivant sur code
        // peut choisir son camp. Cette liaison est immuable sur la socket.
        const side = match.duel && visiting ? (msg.team ?? 'A') : 'A'
        if (side !== 'A' && side !== 'B') return error('Équipe invalide.')
        room = match[side]
        client.delta = msg.delta === true
        client.name =
          (msg.name ?? '')
            .replace(/[^\p{L}\p{N} _.-]/gu, '')
            .trim()
            .slice(0, 20) || 'Pilote'
      }
      const team = room.state.duel?.team ?? null
      if (client.role && team && msg.team != null && msg.team !== team)
        return error('Changement d’équipe interdit pendant un duel.')
      if (!rolesFor(room.state.vehicle).includes(msg.role))
        return error('Ce véhicule ne possède pas de poste de chargeur.')
      const occupied = room.crew.get(msg.role)
      if (occupied && occupied !== client) return error('Ce poste est déjà occupé.')
      room.crew.delete(client.role)
      client.role = msg.role
      client.input = { actions: [] }
      room.crew.set(client.role, client)
      const { mode, weather, operation, livery, custom, vehicle } = room.state
      send(ws, {
        type: 'joined',
        role: client.role,
        code: match.code,
        mode,
        weather,
        operation,
        vehicle,
        livery,
        custom,
        team,
        duel: !!team,
      })
      refresh(match)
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
      if (msg.type === 'seats' && !client.role) {
        const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : ''
        const lobby = matches.get(code)
        if (!lobby) return error('Équipage introuvable. Vérifiez le code.')
        // A lookup neither claims a seat nor restarts a suspended room.
        // Only disclose the exercise and the list of occupied roles.
        const { vehicle, operation, mode, custom } = lobby.A.state
        const occupied = { A: [...lobby.A.crew.keys()] }
        if (lobby.B) occupied.B = [...lobby.B.crew.keys()]
        return send(ws, { type: 'seats', vehicle, operation, mode, custom, occupied })
      }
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
      const duel = room.state.duel
      if (duel && (duel.status !== 'racing' || duel.eliminated)) return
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
        const allowed =
          client.role === 'gunner' && room.state.vehicle === 'belierA'
            ? automaticGunner
            : actions[client.role]
        for (const act of msg.actions) {
          if (!shared.includes(act) && !allowed.includes(act)) continue
          if (!input.actions.includes(act)) input.actions.push(act)
        }
      }
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (!client.role) return
      room.crew.delete(client.role)
      match.idleSince = performance.now()
      refresh(match)
    })
  })

  function refresh(match) {
    if (match.duel) {
      tickDuel(match.duel, readInputs(match.A), readInputs(match.B), 0)
      broadcast(match.B, true)
    }
    broadcast(match.A, true)
  }

  function readInputs(room, now = performance.now()) {
    const inputs = {}
    for (const [role, player] of room.crew) {
      if (now - player.last > 600) player.input = { actions: [] }
      inputs[role] = player.input
    }
    return inputs
  }

  function broadcast(room, force = false) {
    if (!room.crew.size) {
      room.reference = null
      return
    }
    const occupants = {}
    let delta = false
    for (const [role, player] of room.crew) {
      occupants[role] = player.name
      if (player.delta) delta = true
    }
    const full = JSON.stringify({ type: 'state', state: room.state, occupants })
    let patch = null
    if (delta) {
      // One immutable reference per room. Do not retain the mutable simulation
      // itself, which updates the same systems and targets every frame.
      const current = JSON.parse(full).state
      if (room.reference && !force && room.frames < FULL_INTERVAL - 1) {
        patch = JSON.stringify(encodeSnapshot(room.reference, current, occupants))
        room.frames++
      } else room.frames = 0
      room.reference = current
    } else room.reference = null
    for (const player of room.crew.values()) {
      const { ws } = player
      if (ws.readyState !== WebSocket.OPEN) continue
      if (ws.bufferedAmount >= 64 * 1024) {
        player.resync = true
        continue
      }
      ws.send(player.delta && !player.resync && patch ? patch : full)
      player.resync = false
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
      for (const [code, match] of matches) {
        if (!match.A.crew.size && !match.B?.crew.size) {
          if (now - match.idleSince > 900_000) matches.delete(code)
          continue
        }
        const a = readInputs(match.A, now)
        if (match.duel) {
          const b = readInputs(match.B, now)
          tickDuel(match.duel, a, b, dt)
          for (const input of Object.values(b)) input.actions.length = 0
          if (tick % 3 === 0) broadcast(match.B)
        } else step(match.A.state, a, dt)
        for (const input of Object.values(a)) input.actions.length = 0
        if (tick % 3 === 0) broadcast(match.A)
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
