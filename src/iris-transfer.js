// Géométrie du point de prise en charge et horloge communes au rendu,
// au serveur et au jeu solo. Les deux personnes n'ont pas la même distance.
export function irisWalk(s, route, i) {
  const leaving = s.goal.task === 'evac'
  const site = route[leaving ? 3 : 2]
  const x = site.x + (leaving ? -12.5 : i ? 7.22 : -7.3)
  const z = site.z + (leaving ? 1 + 1.6 * i : i ? 11.2 : 3.85)
  const distance = Math.hypot(x - s.x, z - s.z)
  const angle = Math.atan2(x - s.x, z - s.z)
  // Intersection du rayon avec la caisse, marge des épaules comprise.
  const side = Math.abs(Math.sin(angle + s.yaw)),
    rear = Math.abs(Math.cos(angle + s.yaw))
  const end = Math.min(distance, 2.2 / side, 3.96 / rear)
  const metres = distance - end
  const start = 0.36 * i
  const seconds = metres ? Math.max(0.52, metres / 2.8 + 0.14) : 0
  return {
    angle,
    distance,
    end,
    metres,
    arrival: start + seconds,
    progress: seconds ? Math.min(1, Math.max(0, (s.atStop - start) / seconds)) : 1,
  }
}

export function irisTransfer(s, route) {
  const a = irisWalk(s, route, 0),
    b = irisWalk(s, route, 1)
  const remaining = Math.max(0, Math.max(a.arrival, b.arrival) - s.atStop)
  return { remaining, count: Number(a.progress === 1) + Number(b.progress === 1) }
}
