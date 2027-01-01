import { rolesFor } from './sim.js'

export function crewUrl() {
  const url = new URL(import.meta.env?.MODE === 'vercel' ? '/api/crew' : '/crew', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return url
}

// A snapshot helps the player pick a seat. The server still checks the
// vacancy when the player boards, even if the group has changed since.
export function lookupSeats(code, receive) {
  const socket = new WebSocket(crewUrl())
  const finish = (result) => {
    clearTimeout(timer)
    socket.onclose = socket.onmessage = socket.onopen = null
    socket.close()
    receive(result)
  }
  const unavailable = () =>
    finish({ type: 'error', message: 'Impossible de consulter les postes. Vérifiez la connexion.' })
  const timer = setTimeout(unavailable, 5000)
  socket.onclose = unavailable
  socket.onopen = () => socket.send(JSON.stringify({ type: 'seats', code }))
  socket.onmessage = ({ data }) => finish(JSON.parse(data))
}

export function boarding(setup) {
  const lobby = setup.join ? setup.lobby : null
  const vehicle = setup.join ? lobby?.vehicle || 'belier' : setup.vehicle
  const mapId = (setup.join ? lobby?.mapId : setup.mapId) ?? 'orne'
  const branch = (setup.join ? lobby?.branch : setup.branch) === true
  const occupied = lobby?.occupied[setup.team] || []
  const free = rolesFor(vehicle).filter((r) => !occupied.includes(r))
  return { vehicle, occupied, free, mapId, branch }
}
