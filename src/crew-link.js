import { Interphone } from './voice.js'
import { RESERVATION_MS } from './net.js'

// La reconnexion ne renvoie ni commandes ni données de simulation. Le serveur
// conserve l'identité du siège. Le jeton reste en mémoire dans cet onglet.
export class CrewLink {
  constructor(url, events) {
    this.url = url
    this.events = events
    if (events.signal) this.voice = new Interphone(this, events)
    this.online = false
    this.attempt = 0
    this.sequence = 0
  }

  get label() {
    if (this.closed) return 'Liaison interrompue'
    if (this.attempt) return 'Reconnexion · essai ' + this.attempt
    return this.rtt == null ? 'Partie en cours' : 'Aller-retour · ' + this.rtt + ' ms'
  }

  connect(join) {
    return new Promise((resolve, reject) => {
      this.accept = resolve
      this.reject = reject
      this.open({ ...join, type: 'join', delta: true, reconnect: true })
    })
  }

  open(request) {
    if (this.closed) return
    let socket
    try {
      socket = this.socket = new WebSocket(this.url)
    } catch {
      return this.interrupt()
    }
    socket.binaryType = 'arraybuffer'
    socket.onopen = () => socket.send(JSON.stringify(request))
    socket.onmessage = ({ data }) => {
      if (data instanceof ArrayBuffer) return this.voice?.receive(data)
      let packet
      try {
        packet = JSON.parse(data)
      } catch {
        return this.fail('Réponse réseau invalide.')
      }
      if (!packet || typeof packet.type !== 'string') return this.fail('Réponse réseau invalide.')
      this.receive(packet)
    }
    socket.onclose = () => this.interrupt()
    this.handshake = setTimeout(() => this.interrupt(), this.attempt ? 4000 : 10000)
  }

  receive(msg) {
    this.lastReceived = performance.now()
    if (msg.type === 'screenCue' && this.online) return this.events.screenCue?.(msg)
    if (msg.type === 'platoonFilm' && this.online) return this.events.film?.(msg)
    if (msg.type === 'error') {
      if (this.online) return this.events.notify(msg.message)
      if (this.attempt && msg.retry) return this.interrupt()
      return this.fail(msg.message)
    }
    if (msg.type === 'pong' && msg.id === this.sequence) {
      this.rtt = Math.round(this.lastReceived - this.pingAt)
      this.events.status(this.label)
      return
    }
    if (msg.type === 'joined') {
      this.seat = msg
      return
    }
    // Une reprise et un changement de siège commencent toujours par une
    // image complète. Un différentiel de la connexion précédente est caduc.
    if (this.seat && msg.type === 'state') {
      const { role, code, ticket } = this.seat
      this.seat = null
      this.resume = ticket ? { type: 'resume', code, ticket } : null
      this.events.joined(role, code)
      this.events.frame(msg)
      if (this.online) return
      clearTimeout(this.handshake)
      clearTimeout(this.expiry)
      this.online = true
      if (this.attempt) this.events.notify('Liaison rétablie. Poste repris dans le groupe ' + code + '.')
      this.attempt = 0
      this.events.status(this.label)
      if (this.resume) {
        this.ping()
        this.monitor = setInterval(() => this.ping(), 3000)
      }
      this.accept?.()
      this.accept = this.reject = null
    } else if (this.online && !this.seat && (msg.type === 'state' || msg.type === 'patch')) {
      this.events.frame(msg)
    }
  }

  ping() {
    this.pingAt = performance.now()
    if (this.pingAt - this.lastReceived >= 9000) return this.interrupt()
    this.send({ type: 'ping', id: ++this.sequence })
  }

  send(data) {
    if (!this.online || this.seat || this.socket.readyState !== WebSocket.OPEN) return false
    this.socket.send(JSON.stringify(data))
    return true
  }

  transmit(data) {
    if (
      !this.online ||
      this.seat ||
      this.socket.readyState !== WebSocket.OPEN ||
      this.socket.bufferedAmount > 8192
    )
      return
    this.socket.send(data)
  }

  detach(code) {
    clearInterval(this.monitor)
    clearTimeout(this.handshake)
    this.online = false
    this.voice?.disable()
    this.seat = null
    this.rtt = null
    if (!this.socket) return
    this.socket.onopen = this.socket.onmessage = this.socket.onclose = null
    this.socket.close(code)
    this.socket = null
  }

  interrupt() {
    if (this.closed) return
    if (this.reject) return this.fail('Connexion impossible. Vérifiez le serveur de jeu.')
    if (!this.resume) return this.fail('Rejoignez à nouveau le groupe.')
    this.detach(4000)
    if (!this.attempt) {
      this.events.interrupted()
      this.expiry = setTimeout(
        () => this.fail('Liaison perdue. Rejoignez à nouveau le groupe.'),
        RESERVATION_MS,
      )
    }
    const delay = Math.min(250 * 2 ** this.attempt, 2000)
    this.attempt++
    this.events.status(this.label)
    this.retry = setTimeout(() => this.open(this.resume), delay)
  }

  fail(message) {
    if (this.closed) return
    const initial = this.reject
    this.close(message)
    if (!initial) this.events.disconnected(message)
  }

  close(message = 'Embarquement annulé.') {
    this.closed = true
    this.reject?.(Error(message))
    this.accept = this.reject = null
    clearTimeout(this.retry)
    clearTimeout(this.expiry)
    this.detach(1000)
    this.resume = null
  }
}
