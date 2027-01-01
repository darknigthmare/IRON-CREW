// Le flux WebSocket est ordonné. Une image complète établit la référence
// initiale ou permet de reprendre après une saturation du tampon d’envoi.
export const FULL_INTERVAL = 40

function equal(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => equal(a[k], b[k]))
}

function changes(previous, state, except) {
  const diff = {}
  for (const key of Object.keys(state)) {
    if (key === except || equal(previous[key], state[key])) continue
    diff[key] = state[key]
  }
  return diff
}

export function encodeSnapshot(previous, state, occupants) {
  if (!previous || previous.targets.length !== state.targets.length)
    return { type: 'state', state, occupants }
  const packet = {
    type: 'patch',
    base: previous.time,
    occupants,
    state: changes(previous, state, 'targets'),
  }
  // Les indices correspondent au plan de tir de la mission. Même si un
  // disque se déplace, les propriétés fixes ne sont pas retransmises.
  for (let i = 0; i < state.targets.length; i++) {
    const diff = changes(previous.targets[i], state.targets[i])
    if (Object.keys(diff).length) (packet.targets ??= []).push([i, diff])
  }
  return packet
}

export function decodeSnapshot(previous, packet) {
  if (packet.type === 'state') return packet.state
  if (packet.type !== 'patch' || !previous || previous.time !== packet.base) return previous
  const next = { ...previous, ...packet.state }
  if (packet.targets) {
    next.targets = previous.targets.slice()
    for (const [i, diff] of packet.targets) next.targets[i] = { ...next.targets[i], ...diff }
  }
  return next
}
