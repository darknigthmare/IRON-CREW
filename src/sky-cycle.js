// Courbe liée au temps simulé pour que le ciel soit identique après reprise,
// en réseau et lors d'un saut avant/arrière dans le film de bord.
export function skyBlend(s, condition = s.weather) {
  const change = s.departureWeather && Number.isFinite(s.skyStart)
  const u = change ? Math.max(0, Math.min(1, (s.time - s.skyStart) / 90)) : 1
  const to = u * u * (3 - 2 * u)
  const level = (name) => (s.departureWeather === name ? 1 - to : 0) + (condition === name ? to : 0)
  return { rain: level('rain'), dusk: level('dusk') }
}

// Eau retenue par le sol, de 0 à 1. Une mission sous la pluie commence sur un
// sol déjà humide. Il se détrempe en vingt minutes puis sèche après l'averse.
// Fonction du seul temps simulé, donc identique en réseau et en replay.
const SOAK = 480,
  DRY = 660
export function groundWater(s, condition = s.weather) {
  const soaked = (t) => 1 - 0.3 * Math.exp(-Math.max(0, t || 0) / SOAK)
  const raining = condition === 'rain'
  if (!s.departureWeather || !Number.isFinite(s.skyStart)) return raining ? soaked(s.time) : 0
  const since = Math.max(0, s.time - s.skyStart)
  const before = s.departureWeather === 'rain' ? soaked(s.skyStart) : 0
  return raining ? 1 - (1 - before) * Math.exp(-since / SOAK) : before * Math.exp(-since / DRY)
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

// Orage lointain, calculé sur l'horloge de la partie. Un seul éclair par
// fenêtre, à onde unique et sans scintillement : sept secondes au moins
// séparent deux lueurs. Le tonnerre suit à la vitesse du son.
const WINDOW = 17,
  SOUND = 340
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}
export function bolt(n) {
  if (n < 0 || hash(n) > 0.45) return null
  const at = n * WINDOW + 3.5 + 10 * hash(n + 0.31)
  const metres = 900 + 5200 * hash(n + 0.57)
  return { at, metres, azimuth: 2 * Math.PI * hash(n + 0.83), heard: at + metres / SOUND }
}
const stormy = (s) => s.mapId !== 'cimes' && skyBlend(s).rain > 0.6

export function lightning(s) {
  const b = stormy(s) ? bolt(Math.floor(s.time / WINDOW)) : null
  const t = b ? s.time - b.at : -1
  if (t < 0 || t > 1.4) return null
  const near = 1 - 0.55 * ((b.metres - 900) / 5200)
  return { level: near * (t < 0.07 ? t / 0.07 : Math.exp(-(t - 0.07) / 0.24)), azimuth: b.azimuth }
}

// Coups de tonnerre arrivés depuis la dernière image sonore.
export function thunder(s, since) {
  if (!stormy(s) || !(s.time > since) || s.time - since > 1) return []
  const n = Math.floor(s.time / WINDOW)
  return [n - 1, n].map(bolt).filter((b) => b && b.heard > since && b.heard <= s.time)
}
