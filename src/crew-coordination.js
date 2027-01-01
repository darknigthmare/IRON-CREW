import { rolesFor } from './crew-roles.js'
import { terrainFor } from './terrain.js'
import { requestStop } from './free-drive.js'
import { say } from './mission-flow.js'

// Le poste conserve le carnet pendant une relève. Chaque observation garde
// néanmoins le nom de celui qui l'a faite.
export function assignKeeper(s, role, target) {
  if (role !== 'commander') return 'Le chef désigne le responsable du carnet.'
  if (!rolesFor(s.vehicle).includes(target) || s.walkers?.[target] || s.access?.crossings?.[target])
    return 'Ce poste n’est pas disponible.'
  s.keeper = target
  s.ledgerSince = s.time
}

export function relayAction(s, role, msg) {
  if (s.mode !== 'training' || s.workshop || s.silentDrill?.active) return 'Exercice indisponible.'
  if (msg.action === 'breakMic') {
    if (role !== 'commander' || !rolesFor(s.vehicle).includes(msg.target) || s.micFault)
      return 'Le chef choisit un seul micro à contrôler.'
    s.micFault = { role: msg.target, at: s.time, tested: false, signal: false }
    return
  }
  const f = s.micFault
  if (!f) return 'Aucun micro défaillant.'
  if (msg.action === 'testMic') {
    if (role !== f.role && role !== 'commander') return 'Contrôlez votre propre ligne.'
    f.tested = true
    return
  }
  if (msg.action === 'relayHand') {
    if (!f.tested) return 'Contrôlez d’abord la liaison.'
    if (role !== f.role && role !== 'commander') return 'Le chef et le poste isolé gèrent la reprise.'
    f.signal = true
    f.gestureAt = s.time
    s.lastInstruction = { time: s.time, text: 'Main levée · transmission coupée' }
    return
  }
  if (msg.action === 'fixMic') {
    if (role !== f.role && role !== 'commander') return 'Demandez une intervention au chef.'
    if (Math.abs(s.speed) > 0.1 || !f.signal) return 'Signalez la panne à la main puis immobilisez le char.'
    s.micFault = null
    say(s, f.role, 'Essai du micro. Liaison rétablie.')
  }
}

export function canTransmit(s, role) {
  return !s.silentDrill?.active && s.micFault?.role !== role
}

// Les deux cartes affichent le même scrutin. Un vote remplace le précédent
// du même poste. Le tracé retenu est copié, jamais le journal de l'autre char.
export function planRoute(match, team, role, msg) {
  if (!match.platoon || match.A.state.floodExercise || !['A', 'B'].includes(team))
    return 'Vote réservé au peloton.'
  const state = match[team].state
  if (state.walkers?.[role] || state.access?.crossings?.[role] || state.phase !== 'playing')
    return 'Revenez à bord.'
  if (msg.action === 'shower') {
    if (team !== 'A' || role !== 'commander' || state.weather === 'rain')
      return 'Le chef du premier char lance l’exercice.'
    for (const { state: s } of [match.A, match.B]) {
      s.departureWeather = s.weather
      s.skyStart = s.rainAt = s.time
      s.weather = 'rain'
      say(s, 'radio', 'Précipitations en approche. Reprenez la mesure au piquet jaune dans trente secondes.')
    }
    return
  }
  const t = terrainFor(state.mapId)
  const plan = (match.plan ??= { choices: {}, votes: {}, result: null })
  if (msg.action === 'propose') {
    const stop = t.route[msg.site]
    if (!Number.isInteger(msg.site) || !stop || typeof msg.branch !== 'boolean') return 'Halte invalide.'
    if (plan.result) {
      plan.choices = {}
      plan.result = null
    }
    const last = state.sketch?.findLast((line) => line.role === role)
    plan.choices[team] = { site: msg.site, branch: msg.branch, points: last?.points ?? [], role }
    plan.votes = {}
  } else {
    if (plan.result || !['A', 'B'].includes(msg.choice) || !plan.choices[msg.choice])
      return 'Proposition expirée.'
    if (msg.action === 'vote') plan.votes[team + role] = msg.choice
    else if (msg.action === 'decide') {
      if (role !== 'commander' || team !== 'A') return 'Le chef du premier char tranche.'
      if (!Object.keys(plan.votes).length) return 'Recueillez au moins un vote.'
      const choice = plan.choices[msg.choice]
      const stop = t.route[choice.site]
      const pair = [match.A.state, match.B.state]
      if (
        pair.some(
          (s) =>
            s.incident ||
            s.drill ||
            s.departure?.blocked ||
            Object.keys(s.walkers || {}).length ||
            Object.keys(s.access?.crossings || {}).length,
        )
      )
        return 'Terminez les interventions et remontez à bord.'
      plan.result = msg.choice
      for (const s of pair) {
        const hold = s.hold
        s.branch = choice.branch
        requestStop(s, { commander: { actions: ['visit:' + choice.site] } }, t, say)
        s.hold = hold
        if (choice.points.length) {
          s.sketch ??= []
          s.sketch.push({
            name: 'Peloton',
            role: 'commander',
            time: s.time,
            label: stop.label,
            points: choice.points,
          })
          if (s.sketch.length > 12) s.sketch.shift()
        }
      }
    } else return 'Action inconnue.'
  }
  match.A.state.plan = match.B.state.plan = plan
}
