// Le salon accepte uniquement des indices de haltes connues. L’état partagé
// transporte la destination choisie et la position effective du véhicule.
export const isVisit = (key) => typeof key === 'string' && /^visit:(range|[0-7])$/.test(key)
export function requestStop(s, inputs, terrain, say) {
  const sources = inputs.commander ? [inputs.commander] : Object.values(inputs)
  for (const source of sources) {
    const order = source?.actions?.find(isVisit)
    if (!order) continue
    const index = order.slice(6)
    const stop = index === 'range' ? terrain.trainingGoal : terrain.route[index]
    if (!stop) continue
    if (s.incident || s.drill) {
      say(s, 'driver', 'Terminez la réparation avant de changer de destination.')
      return
    }
    s.goal = { ...stop }
    s.route = [s.goal]
    s.visit = index
    s.marked = -1
    s.hold = s.arrived = s.obstructed = s.warned = false
    s.atStop = s.checkRoad = 0
    s.navStage = -1
    s.navFork = ''
    s.detour = null
    say(s, 'commander', 'Itinéraire libre • direction « ' + stop.label + ' ».')
    return
  }
}
