import { beginRelief } from './delta-platoon.js'
import { planRoute, canTransmit } from './crew-coordination.js'
import { PlatoonLog, screenCue } from './watch-log.js'
import { cabinAction } from './cabin.js'
import { randomInt, randomUUID } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import { createSim, step, ROLES, rolesFor, intercom } from './sim.js'
import { validateCustom, OPERATIONS, LIVERIES } from './missions.js'
import { encodeSnapshot, FULL_INTERVAL, RESERVATION_MS } from './net.js'
import { createDuel, tickDuel } from './duel.js'
import { handoff } from './crew-briefing.js'
import { say } from './mission-flow.js'
import { syncCrew } from './crew-ai.js'
import { isVisit } from './free-drive.js'
import {
  startPlatoon,
  tickPlatoon,
  transfer,
  retreat,
  footInput,
  moveWalkers,
  finishWork,
} from './crew-world.js'
import { relayVoice } from './voice-relay.js'
import { isMapId } from './terrain.js'

const send = (ws, payload) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload))
}
const axis = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(-1, n)) : 0)
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
const dt = 1 / 60
const createRoom = (state) => ({
  state: Object.assign(state, { walkers: {} }),
  crew: new Map(),
  held: new Map(),
})

// Réserver un siège empêche un autre joueur de l'occuper pendant la reprise.
// L'IA utilise les places libres, y compris les places réservées. Les clients
// antérieurs à la 0.8 continuent de libérer leur place à chaque déconnexion.
export function reservations(room, now = performance.now()) {
  for (const [role, hold] of room.held)
    if (now >= hold.until) {
      room.held.delete(role)
      if (room.state?.walkers) delete room.state.walkers[role]
      if (room.state?.access?.crossings) delete room.state.access.crossings[role]
    }
  return room.held
}
const unavailable = (room) => [...room.crew.keys(), ...reservations(room).keys()]

const actions = {
  driver: ['engine', 'brake', 'askScout'],
  gunner: ['fire'],
  loader: ['ap', 'he', 'load'],
  commander: ['recordSight', 'hatch', 'mark', 'slow', 'resume', 'holdFire', 'freeFire'],
}
const automaticGunner = ['fire', 'ap', 'he']
const shared = [
  'foldStep',
  'strap',
  'rollCall',
  'observeMarker',
  'waitPassage',
  'seekPassage',
  'order',
  'branch',
  'repair',
  'reset',
]

// The simulation only sees occupied seats. A dropped connection hands its
// controls back to the AI at the next tick, without resetting vehicle state.
export function attachCrew(server, path = '/crew') {
  const matches = new Map()
  const sockets = new WebSocketServer({ noServer: true, path, maxPayload: 2048 })
  // En développement Vite partage le même port que l’interphone du jeu.
  const upgrade = (request, socket, head) => {
    if (!sockets.shouldHandle(request)) {
      if (server.listenerCount('upgrade') === 1) socket.destroy()
      return
    }
    sockets.handleUpgrade(request, socket, head, (ws) => sockets.emit('connection', ws, request))
  }
  server.on('upgrade', upgrade)
  sockets.on('connection', (ws) => {
    let match, room
    const client = { ws, role: null, input: { actions: [] } }
    const error = (message) => send(ws, { type: 'error', message })
    const resume = ({ code, ticket }) => {
      match = matches.get(code)
      if (!match || typeof ticket !== 'string' || !ticket)
        return error('Reprise indisponible. Vérifiez le groupe.')
      // Le jeton ne donne accès qu’au siège, au nom et au camp conservés.
      // L’ancienne connexion peut être encore en cours de fermeture.
      for (const side of match.B ? [match.A, match.B] : [match.A]) {
        for (const peer of side.crew.values()) {
          if (peer.ticket === ticket)
            return send(ws, { type: 'error', retry: true, message: 'Fermeture de la liaison précédente.' })
        }
        for (const [role, hold] of reservations(side)) {
          if (hold.ticket !== ticket) continue
          room = side
          room.held.delete(role)
          client.name = hold.name
          client.cooldown = hold.cooldown
          client.delta = hold.delta
          client.ticket = ticket
          return join({ role })
        }
      }
      error('Réservation expirée. Sélectionnez une place libre.')
    }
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
          if (msg.platoon !== undefined && typeof msg.platoon !== 'boolean') return error('Peloton invalide.')
          if (msg.platoon && (msg.duel || msg.mode !== 'training'))
            return error('Le peloton se joue sur le terrain d’essai.')
          if (matches.size >= 128) return error('Serveur complet.')
          do {
            code = makeCode()
          } while (matches.has(code))
          const mode = msg.mode === 'training' ? 'training' : 'mission'
          const { mapId = 'orne', branch = false } = msg
          if (!isMapId(mapId)) return error('Carte invalide.')
          if (typeof branch !== 'boolean') return error('Itinéraire invalide.')
          const operation = msg.operation ?? 'iris'
          const livery = msg.livery ?? 'olive'
          const custom = operation === 'custom' ? validateCustom(msg.custom, mapId) : null
          if (!OPERATIONS.some((item) => item.id === operation) && !custom) return error('Mission invalide.')
          if (!LIVERIES.includes(livery)) return error('Livrée invalide.')
          const vehicle = msg.vehicle === undefined ? 'belier' : msg.vehicle
          if (!rolesFor(vehicle).length) return error('Véhicule invalide.')
          if (!rolesFor(vehicle).includes(msg.role))
            return error('Ce véhicule ne possède pas de poste de chargeur.')
          if (msg.floodExercise && (msg.floodExercise !== true || !msg.platoon || mapId !== 'delta'))
            return error('La relève exige un peloton du Delta.')
          const state = createSim(mode, msg.weather, { operation, livery, custom, vehicle, mapId, branch })
          const duel = msg.duel ? createDuel(state) : null
          match = { code, duel, initialBranch: branch, A: createRoom(state) }
          if (duel) match.B = createRoom(duel.states.B)
          if (msg.platoon) {
            match.platoon = true
            match.log = new PlatoonLog()
            match.B = createRoom(structuredClone(state))
            startPlatoon(match)
            if (msg.floodExercise) beginRelief(match)
          }
          matches.set(code, match)
        }
        // Un créateur appartient à A. Seul un nouvel arrivant sur code
        // peut choisir son camp. Cette liaison est immuable sur la socket.
        const side = match.B && visiting ? (msg.team ?? 'A') : 'A'
        if (side !== 'A' && side !== 'B') return error('Équipe invalide.')
        room = match[side]
        client.delta = msg.delta === true
        client.ticket = msg.reconnect === true ? randomUUID() : undefined
        client.name =
          (msg.name ?? '')
            .replace(/[^\p{L}\p{N} _.-]/gu, '')
            .trim()
            .slice(0, 20) || 'Pilote'
      }
      const team = room.state.duel?.team ?? room.state.platoon?.team ?? null
      if (client.role && (room.state.walkers[client.role] || room.state.access?.crossings?.[client.role]))
        return error('Remontez à bord pour changer de poste.')
      if (client.role && team && msg.team != null && msg.team !== team)
        return error('Changement d’équipe interdit pendant la partie.')
      if (!rolesFor(room.state.vehicle).includes(msg.role))
        return error('Ce véhicule ne possède pas de poste de chargeur.')
      const occupied = room.crew.get(msg.role)
      if (occupied && occupied !== client) return error('Ce poste est déjà occupé.')
      if (reservations(room).has(msg.role)) return error('Poste réservé pour une reconnexion.')
      if (room.state.time > 1 && room.state.crewAI?.[msg.role] && !room.state.walkers[msg.role])
        handoff(room.state, msg.role, say)
      room.crew.delete(client.role)
      client.role = msg.role
      client.input = { actions: [] }
      room.crew.set(client.role, client)
      const { mode, weather, operation, livery, custom, vehicle, mapId, branch } = room.state
      send(ws, {
        type: 'joined',
        ticket: client.ticket,
        role: client.role,
        code: match.code,
        mode,
        mapId,
        branch,
        weather: room.state.night ? 'night' : weather,
        operation,
        vehicle,
        livery,
        custom,
        team,
        duel: !!match.duel,
        ...(match.platoon && { platoon: true }),
      })
      refresh(match)
    }
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('message', (data, binary) => {
      if (binary) {
        if (client.role) relayVoice(match, room, client, data)
        return
      }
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
        const { vehicle, operation, mode, custom, mapId } = lobby.A.state
        const occupied = { A: unavailable(lobby.A) }
        if (lobby.B) occupied.B = unavailable(lobby.B)
        // En duel, montrer le parcours initial commun sans révéler les ordres
        // de l'équipe adverse. L'absence de carte conserve le format historique.
        const branch = lobby.duel ? lobby.initialBranch : lobby.A.state.branch
        const map = { ...(mapId !== 'orne' && { mapId }), ...(branch && { branch }) }
        return send(ws, {
          type: 'seats',
          vehicle,
          operation,
          mode,
          custom,
          occupied,
          ...map,
          ...(lobby.platoon && { platoon: true }),
          ...(lobby.A.state.floodExercise && { floodExercise: true }),
        })
      }
      if (msg.type === 'resume' && !client.role) return resume(msg)
      if (msg.type === 'join' && !client.role) {
        room = undefined
        return join(msg)
      }
      if (!client.role) return
      if (msg.type === 'screenCue') {
        const cue = screenCue(match, room, client.role, msg, performance.now())
        if (!cue) return
        for (const half of [match.A, match.B])
          for (const peer of half.crew.values()) {
            if (peer !== client && peer.ws.readyState === WebSocket.OPEN && peer.ws.bufferedAmount < 16384)
              send(peer.ws, cue)
          }
        return
      }
      if (msg.type === 'shareFilm') {
        if (!match.platoon) return error('Le partage est réservé au peloton.')
        const packet = match.log.share()
        if (!packet) return error('Attendez dix secondes entre deux extraits.')
        match.screen = { from: match.log.A.start, end: match.log.A.end, next: 0 }
        const film = JSON.stringify(packet)
        for (const half of [match.A, match.B]) {
          for (const peer of half.crew.values()) {
            if (peer.ws.readyState === WebSocket.OPEN && peer.ws.bufferedAmount < 64 * 1024)
              peer.ws.send(film)
          }
        }
        return
      }
      if (msg.type === 'routePlan') {
        if (performance.now() < (client.planAt ?? 0)) return
        client.planAt = performance.now() + 120
        const denied = planRoute(match, room === match.A ? 'A' : 'B', client.role, msg)
        if (denied) return error(denied)
        refresh(match)
        return
      }
      if (msg.type === 'cabin') {
        if (performance.now() < (client.cabinAt ?? 0)) return
        client.cabinAt = performance.now() + 55
        if (room.state.access?.crossings?.[client.role]) return
        const names = Object.fromEntries([...room.crew].map(([r, p]) => [r, p.name]))
        const denied = cabinAction(room.state, client.role, msg, names)
        if (denied) return error(denied)
        refresh(match)
        return
      }
      if (msg.type === 'voice') {
        client.voice = msg.enabled === true
        return
      }
      if (msg.type === 'exit' || msg.type === 'enter' || msg.type === 'retreat') {
        if (performance.now() < (client.transferAt ?? 0)) return
        const result =
          msg.type === 'retreat'
            ? retreat(room.state, client.role)
            : transfer(room.state, client.role, msg.type === 'exit', msg.animated === true)
        if (typeof result === 'string') return error(result)
        client.transferAt = performance.now() + 180
        client.input = { actions: [] }
        refresh(match)
        return
      }
      if (msg.type === 'role') return join(msg)
      if (msg.type === 'ping' && Number.isSafeInteger(msg.id)) return send(ws, { type: 'pong', id: msg.id })
      if (msg.type === 'radio' && performance.now() >= (client.cooldown ?? 0)) {
        if (!canTransmit(room.state, client.role)) return error('Interphone coupé. Utilisez les signaux.')
        if (match.platoon && typeof msg.text === 'string' && msg.text.trim()) {
          const label = '[' + room.state.platoon.team + '] ' + msg.text
          for (const channel of [match.A, match.B])
            if (!channel.state.silentDrill?.active) intercom(channel.state, client.role, label)
        } else intercom(room.state, client.role, msg.text)
        client.cooldown = performance.now() + 1200
        return
      }
      if (msg.type !== 'input' || room.state.access?.crossings?.[client.role]) return
      const duel = room.state.duel
      if (duel && (duel.status !== 'racing' || duel.eliminated)) return
      client.last = performance.now()
      if (room.state.walkers[client.role]) return footInput(client, msg)
      const input = client.input
      if (client.role === 'commander') {
        input.look = Number.isFinite(msg.look) ? Math.PI * axis(msg.look / Math.PI) : 0
        const glass = msg.binoculars
        input.binoculars =
          Number.isFinite(glass?.pitch) && Math.abs(glass.pitch) <= 1.31 && Number.isFinite(msg.look)
            ? { yaw: input.look, pitch: glass.pitch, zoom: glass.zoom === 7 ? 7 : 4 }
            : null
      }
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
        client.strapUntil = 0
        const allowed =
          client.role === 'gunner' && room.state.vehicle === 'belierA'
            ? automaticGunner
            : actions[client.role]
        for (const act of msg.actions) {
          if (
            !shared.includes(act) &&
            !allowed.includes(act) &&
            !(room.state.mode === 'training' && isVisit(act))
          )
            continue
          if (act === 'strap') client.strapUntil = client.last + 65
          if (!input.actions.includes(act)) input.actions.push(act)
        }
      }
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', (code) => {
      if (!client.role) return
      room.crew.delete(client.role)
      match.idleSince = performance.now()
      if (client.ticket && code !== 1000) {
        const { name, ticket, delta, cooldown } = client
        room.held.set(client.role, { name, ticket, delta, cooldown, until: match.idleSince + RESERVATION_MS })
      } else {
        delete room.state.walkers[client.role]
        if (room.state.access?.crossings) delete room.state.access.crossings[client.role]
      }
      refresh(match)
    })
  })

  function refresh(match) {
    const a = readInputs(match.A)
    syncCrew(match.A.state, a)
    if (match.B) {
      const b = readInputs(match.B)
      syncCrew(match.B.state, b)
      if (match.platoon) tickPlatoon(match, a, b, 0)
      else tickDuel(match.duel, a, b, 0)
      broadcast(match.B, true)
    }
    broadcast(match.A, true)
  }

  function readInputs(room, now = performance.now(), advance = false) {
    reservations(room, now)
    const inputs = {}
    for (const [role, player] of room.crew) {
      if (now - player.last > 600) player.input = { actions: [] }
      player.input.observer = player.name
      // Un geste continu est relâché après la dernière trame acquittée.
      if (player.strapUntil > now && !player.input.actions.includes('strap'))
        player.input.actions.push('strap')
      inputs[role] = player.input
    }
    for (const [role, w] of Object.entries(room.state.walkers)) {
      w.talking = room.crew.get(role)?.talkUntil > now
    }
    moveWalkers(room.state, inputs, advance ? dt : 0)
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
    let patch = null,
      unchanged = false
    if (delta) {
      // One immutable reference per room. Do not retain the mutable simulation
      // itself, which updates the same systems and targets every frame.
      const current = JSON.parse(full).state
      if (room.reference && !force && room.frames < FULL_INTERVAL - 1) {
        // En attente d'un adversaire, l'horloge du char est figée. Garder les
        // mises à jour radio et du décompte, sans envoyer de paquets vides.
        const diff = encodeSnapshot(room.reference, current, occupants)
        unchanged = !diff.targets && !Object.keys(diff.state).length
        if (!unchanged) patch = JSON.stringify(diff)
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
      if (unchanged && player.delta && !player.resync) continue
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
        const a = readInputs(match.A, now, true)
        if (match.B) {
          const b = readInputs(match.B, now, true)
          if (match.platoon) tickPlatoon(match, a, b, dt)
          else tickDuel(match.duel, a, b, dt)
          for (const input of Object.values(b)) input.actions.length = 0
          finishWork(match.B.state)
        } else step(match.A.state, a, dt)
        for (const input of Object.values(a)) input.actions.length = 0
        finishWork(match.A.state)
        if (match.log && tick % 6 === 0) match.log.record(match)
        if (tick % 3 === 0) {
          if (match.B) broadcast(match.B)
          broadcast(match.A)
        }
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

  loop.unref()
  heartbeat.unref()
  server.once('close', () => {
    server.off('upgrade', upgrade)
    clearInterval(loop)
    clearInterval(heartbeat)
    for (const ws of sockets.clients) ws.terminate()
    sockets.close()
  })
  return sockets
}
