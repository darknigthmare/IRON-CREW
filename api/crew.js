import http from 'node:http'
import { attachCrew } from '../src/crew-server.js'

// A Fluid compute instance owns its rooms. A longer session or a lobby
// spanning multiple instances needs the persistent Node server.
const server = http.createServer((req, res) => {
  res.writeHead(426, { Upgrade: 'websocket', 'Cache-Control': 'no-store' }).end('WebSocket required')
})
attachCrew(server, '/api/crew')

export default server
