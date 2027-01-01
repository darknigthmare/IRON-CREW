// Deux équipages, même parcours, mêmes règles et même horloge serveur.
// Les coéquipiers voient uniquement un bilan de l'autre char, jamais sa
// position, ses ordres ou ses échanges radio.
import { step } from './sim.js'

const TEAMS = ['A', 'B']
const COUNTDOWN = 5
const GRACE = 30

export function createDuel(initial) {
  const match = {
    states: { A: initial, B: structuredClone(initial) },
    status: 'waiting',
    countdown: COUNTDOWN,
    winner: null,
    absent: { A: 0, B: 0 },
  }
  for (const team of TEAMS) {
    match.states[team].duel = {
      team,
      status: 'waiting',
      remaining: 0,
      winner: null,
      eliminated: false,
      rival: { players: 0, stage: 0, hits: 0, distance: 0, eliminated: false },
    }
  }
  return match
}

function verdict(match) {
  const { A, B } = match.states
  if (A.phase === 'won' && B.phase === 'won') return 'draw'
  if (A.phase === 'won') return 'A'
  if (B.phase === 'won') return 'B'
  if (A.duel.eliminated && B.duel.eliminated) return 'draw'
  if (match.absent.A >= GRACE) return B.duel.eliminated ? 'draw' : 'B'
  if (match.absent.B >= GRACE) return A.duel.eliminated ? 'draw' : 'A'
  return null
}

function settle(match) {
  match.winner = verdict(match)
  if (!match.winner) return
  match.status = 'finished'
  const forfeit = TEAMS.some((team) => match.absent[team] >= GRACE)
  for (const team of TEAMS) {
    const s = match.states[team]
    const won = team === match.winner
    s.phase = won ? 'won' : 'lost'
    s.speed = 0
    s.engine = false
    s.outcome =
      match.winner === 'draw'
        ? 'Égalité. Aucun équipage ne prend l’avantage.'
        : 'Victoire de l’équipe ' + match.winner + (forfeit ? ' par forfait.' : ' au chronomètre.')
    s.objective = s.outcome
  }
}

export function tickDuel(match, inputsA, inputsB, dt) {
  const commands = { A: inputsA, B: inputsB }
  const players = { A: Object.keys(inputsA).length, B: Object.keys(inputsB).length }
  if (match.status === 'waiting' || match.status === 'countdown') {
    if (!players.A || !players.B) {
      match.status = 'waiting'
      match.countdown = COUNTDOWN
    } else {
      match.countdown -= dt
      match.status = match.countdown <= 1e-8 ? 'racing' : 'countdown'
    }
  } else if (match.status === 'racing' && dt > 0 && (players.A || players.B)) {
    // Les deux états avancent avant l’arbitrage. Le premier équipage
    // de la boucle n’a aucun avantage en cas d’arrivée simultanée.
    for (const team of TEAMS) {
      const s = match.states[team]
      match.absent[team] = players[team] ? 0 : match.absent[team] + dt
      if (s.duel.eliminated) continue
      step(s, commands[team], dt)
      if (s.phase === 'lost') {
        // L'équipage éliminé peut encore suivre le résultat du duel.
        s.duel.eliminated = true
        s.phase = 'playing'
      }
    }
    settle(match)
  }

  for (const team of TEAMS) {
    const other = team === 'A' ? 'B' : 'A'
    const state = match.states[team]
    const rival = match.states[other]
    const info = state.duel
    info.status = match.status
    info.remaining = match.status === 'countdown' ? Math.ceil(match.countdown - 1e-8) : 0
    info.winner = match.winner
    info.rival = {
      players: players[other],
      stage: rival.stage,
      hits: rival.hits,
      distance: Math.round(rival.distance),
      eliminated: rival.duel.eliminated,
    }
  }
}
