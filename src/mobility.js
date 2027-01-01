// Les deux Bélier sont des véhicules d'école fictifs. km/h sur sol plat,
// tonnes en ordre de marche, kW à l'arbre. Le musée possède ses propres sources.
export const schoolVehicles = {
  belier: { road: 61.2, reverse: 21.6, rough: 36, tonnes: 48, kw: 880, gears: 6 },
  belierA: { road: 68, reverse: 25, rough: 40, tonnes: 45.5, kw: 950, gears: 7 },
}
export const chassisOf = (s) => schoolVehicles[s.vehicle] ?? schoolVehicles.belier
export const roadLimit = (s) => chassisOf(s).road / 3.6

export function powertrain(s) {
  const ch = chassisOf(s)
  const speed = Math.abs(s.speed) * 3.6
  const reverse = s.speed < -0.08
  if (!s.engine) return { gear: 'N', rpm: 0 }
  if (speed < 0.3) return { gear: 'N', rpm: 800 }
  const fraction = Math.min(1, speed / (reverse ? ch.reverse : ch.road))
  const gears = reverse ? 2 : ch.gears
  const gear = Math.max(1, Math.ceil(Math.sqrt(fraction) * gears))
  const rpm = 800 + 1700 * fraction * (gears / gear) ** 2
  return { gear: (reverse ? 'R' : '') + gear, rpm: Math.round(rpm) }
}

export function motiveEffort(s, road, grip) {
  const { kw, tonnes } = chassisOf(s)
  // Limite d'adhérence à basse vitesse, puis de puissance aux chenilles.
  const atTracks = (kw * 0.81) / (tonnes * Math.max(Math.abs(s.speed), 1))
  return Math.min((road ? 3.9 : 2.6) * grip, atTracks)
}
