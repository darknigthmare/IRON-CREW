// Enveloppes de caisse au sol en mètres, sans canon ni antenne. Les mêmes
// marges libèrent la place des épaules pendant l'inspection à pied.
const width = 1.8,
  length = 3.5

export function onHull(s, x, z, radius = 0.35) {
  const dx = x - s.x,
    dz = z - s.z
  const sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw)
  return Math.abs(dx * cos + dz * sin) < width + radius && Math.abs(dz * cos - dx * sin) < length + radius
}

// Test des quatre axes de séparation. Ne bloquer ni le recul ni un
// dégagement latéral lorsque les caisses se frôlent sur la chaussée.
export function hullBlocked(s, x, z) {
  if (s.guide && onHull({ x, z, yaw: s.yaw }, s.guide.x, s.guide.z)) return true
  const other = s.platoon?.other
  if (!other) return false
  for (const w of Object.values(other.walkers)) {
    if (onHull({ x, z, yaw: s.yaw }, w.x, w.z)) return true
  }
  const dx = x - other.x,
    dz = z - other.z
  if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return false
  const sin = Math.abs(Math.sin(s.yaw - other.yaw)),
    cos = Math.abs(Math.cos(s.yaw - other.yaw))
  const lateral = width * (1 + cos) + length * sin
  const longitudinal = length * (1 + cos) + width * sin
  for (const yaw of [s.yaw, other.yaw]) {
    const a = Math.sin(yaw),
      b = Math.cos(yaw)
    if (Math.abs(dx * b + dz * a) >= lateral || Math.abs(dz * b - dx * a) >= longitudinal) return false
  }
  return true
}

// Projeter les quatre coins, y compris lorsque la caisse pivote sur place.
// Les positions sont échantillonnées tous les 0,1 m ou 0,04 radian. Une
// personne déjà très proche doit pouvoir s'éloigner en même temps que le char.
export function sweptPerson(s, drive, steer) {
  const other = s.platoon?.other
  if (!s.guide && !other) return
  const speed = s.speed
  const turn = (steer || s.steering) * 0.48
  const travel = speed * 0.4 + (speed * Math.abs(speed)) / 12 + drive * 1.4
  if (!turn && !travel) return
  const count = Math.ceil(Math.max(Math.abs(turn) / 0.04, Math.abs(travel) * 10))
  const people = other ? Object.values(other.walkers) : []
  if (s.guide) people.push(s.guide)
  for (const person of people) {
    const dx = person.x - s.x
    const dz = person.z - s.z
    if (Math.hypot(dx, dz) > 5 + Math.abs(travel)) continue
    const lateral = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw)
    const back = dz * Math.cos(s.yaw) - dx * Math.sin(s.yaw)
    const gap = Math.max(Math.abs(lateral) - width, Math.abs(back) - length)
    for (let i = 1; i <= count; i++) {
      const u = i / count
      const a = u * turn
      const x = lateral * Math.cos(a) + back * Math.sin(a) + travel * u * Math.sin(a / 2)
      const z = back * Math.cos(a) - lateral * Math.sin(a) + travel * u * Math.cos(a / 2)
      if (Math.max(Math.abs(x) - width, Math.abs(z) - length) >= Math.min(0.65, gap)) continue
      if (back > length) return 'rear'
      if (back < -length) return 'front'
      return lateral > 0 ? 'right' : 'left'
    }
  }
}
