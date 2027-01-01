// Courbe liée au temps simulé pour que le ciel soit identique après reprise,
// en réseau et lors d'un saut avant/arrière dans le film de bord.
export function skyBlend(s, condition = s.weather) {
  const change = s.departureWeather && Number.isFinite(s.skyStart)
  const u = change ? Math.max(0, Math.min(1, (s.time - s.skyStart) / 90)) : 1
  const to = u * u * (3 - 2 * u)
  const level = (name) => (s.departureWeather === name ? 1 - to : 0) + (condition === name ? to : 0)
  return { rain: level('rain'), dusk: level('dusk') }
}
