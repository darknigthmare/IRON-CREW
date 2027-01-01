// Courbe liée au temps simulé pour que le ciel soit identique après reprise,
// en réseau et lors d'un saut avant/arrière dans le film de bord.
export function skyBlend(s, condition = s.weather) {
  const change = s.departureWeather && Number.isFinite(s.skyStart)
  const u = change ? Math.max(0, Math.min(1, (s.time - s.skyStart) / 90)) : 1
  const to = u * u * (3 - 2 * u)
  const level = (name) => (s.departureWeather === name ? 1 - to : 0) + (condition === name ? to : 0)
  return { rain: level('rain'), dusk: level('dusk') }
}

// Les précipitations et la nuit peuvent coexister. La nuit supplante la
// lumière solaire mais pas les averses ni les transitions vers la neige.
export function lightCycle(s, condition = s.weather) {
  const { rain, dusk: twilight } = skyBlend(s, condition)
  const night = Number(s.night === true || s.trial?.weather === 'night')
  const dusk = twilight * (1 - night)
  const overcast = rain * (1 - night)
  const day = Math.max(0, 1 - overcast - dusk - night)
  return { day, overcast, dusk, night, rain }
}

// Le même vecteur sert au ciel, aux reflets et aux ombres. Angle plus
// rasant dans l’estuaire, lune de nuit, sans prétention astronomique.
export function lightDirection(out, mapId, { dusk, night }) {
  const height = mapId === 'cimes' ? 0.74 : mapId === 'delta' ? 0.46 : 0.59
  const lift = height + (0.117 - height) * dusk + (0.53 - height) * night
  return out.set(-0.72, lift, -0.76).normalize()
}

export function shedCover(x, z) {
  const clamp = (v) => Math.max(0, Math.min(1, v))
  return clamp((z - 803) / 7) * clamp((836 - z) / 2) * clamp((11 - Math.abs(x)) / 1.6)
}
