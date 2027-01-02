// Lieux-dits entre les haltes. Ils donnent à l'équipage des repères à nommer
// sur la route et sur la carte papier. Aucun tirage aléatoire : le serveur et
// chaque joueur calculent les mêmes emplacements.
const SPACING = 900
const SIZE = 9
const CLEAR_STOP = 150
const CLEAR_LANE = 15

const KINDS = {
  orne: ['lavoir', 'foin', 'eolienne', 'croix', 'four', 'abri'],
  cimes: ['coupe', 'abri', 'ruine', 'croix', 'foin'],
  delta: ['barque', 'eolienne', 'abri', 'ruine'],
  chaine: ['coupe', 'ruine', 'croix', 'abri', 'foin', 'four', 'lavoir'],
}
const NOUNS = {
  lavoir: ['le lavoir', 'Lavoir'],
  foin: ['la meule', 'Meule'],
  eolienne: ['l’éolienne', 'Éolienne'],
  croix: ['la croix', 'Croix'],
  four: ['le four à chaux', 'Four à chaux'],
  abri: ['l’abri', 'Abri'],
  coupe: ['la coupe', 'Coupe'],
  ruine: ['la ruine', 'Ruine'],
  barque: ['la barque', 'Barque'],
}
const QUALIFIERS = {
  orne: ['des Saules', 'du Merle', 'des Trois Ormes', 'de la Garenne', 'du Vieux Puits', 'des Aubépines'],
  cimes: ['du Chamois', 'des Mélèzes', 'de la Pierre Fendue', 'du Torrent', 'des Gentianes', 'du Lièvre'],
  delta: ['du Héron', 'des Salines', 'de la Vase', 'du Passeur', 'des Roseaux', 'de la Marée'],
}
QUALIFIERS.orne.push('du Meunier', 'de la Combe', 'des Genêts', 'du Renard')
QUALIFIERS.cimes.push('de l’Ours', 'du Berger', 'des Éboulis', 'de la Dent')
QUALIFIERS.delta.push('du Goéland', 'de l’Ancre', 'des Joncs', 'du Sel')
QUALIFIERS.chaine = [...QUALIFIERS.orne, ...QUALIFIERS.cimes, ...QUALIFIERS.delta]

export function findPlaces(
  id,
  { route, roadX, alternateX, branchAt, roadScale, height, obstacles, waterLevel },
) {
  const places = []
  const lanes = (z) => (branchAt(z) ? [roadX, alternateX] : [roadX])
  function fits(x, z) {
    if (route.some((p) => Math.abs(p.z - z) < CLEAR_STOP)) return false
    const levels = [-1, 0, 1].flatMap((a) =>
      [-1, 0, 1].map((b) => height(x + (a * SIZE) / 2, z + (b * SIZE) / 2)),
    )
    if (Math.max(...levels) - Math.min(...levels) > 1.5) return false
    if (waterLevel !== null && Math.min(...levels) < waterLevel + 0.6) return false
    for (let d = -40; d <= 40; d += 2)
      for (const lane of lanes(z + d)) if (Math.hypot(lane(z + d) - x, d) < CLEAR_LANE) return false
    return obstacles.every(
      (o) => Math.abs(o.x - x) > (o.w + SIZE) / 2 + 9 || Math.abs(o.z - z) > (o.d + SIZE) / 2 + 9,
    )
  }
  function settle(z) {
    const yaw = Math.atan((roadX(z + 1) - roadX(z - 1)) / 2)
    const first = places.length % 2 ? -1 : 1
    for (const offset of [17, 20, 24])
      for (const side of [first, -first]) {
        const x = roadX(z) + side * offset * Math.cos(yaw)
        const zz = z - side * offset * Math.sin(yaw)
        if (fits(x, zz)) return { x, z: zz, at: z, side, yaw, offset }
      }
  }
  for (let i = 3; i < route.length - 1; i++) {
    const from = route[i].z,
      to = route[i + 1].z
    // Distances le long de la chaussée, par pas de quatre mètres.
    const marks = [0]
    for (let z = from; z > to; z -= 4) marks.push(marks.at(-1) + 4 * roadScale(z))
    const count = Math.round(marks.at(-1) / SPACING)
    for (let n = 0; n < count; n++) {
      const goal = (marks.at(-1) * (n + 0.5)) / count
      const z = from - 4 * marks.findIndex((m) => m >= goal)
      for (let d = 0; d <= 200; d += 10) {
        const spot = settle(z - d) ?? settle(z + d)
        if (!spot) continue
        const kind = KINDS[id][places.length % KINDS[id].length]
        const qualifier = QUALIFIERS[id][places.length % QUALIFIERS[id].length]
        const [spoken, title] = NOUNS[kind]
        places.push({
          ...spot,
          id: places.length,
          kind,
          w: SIZE,
          d: SIZE,
          label: title + ' ' + qualifier,
          spoken: spoken + ' ' + qualifier,
        })
        break
      }
    }
  }
  return places
}

// Prochain lieu-dit sur la route suivie, à portée de voix.
export function placeAhead(s, places, range = 90) {
  const north = s.goal.z < s.z ? 1 : -1
  return places.find((p) => {
    const ahead = (s.z - p.at) * north
    return ahead > 0 && ahead < range && Math.hypot(s.x - p.x, s.z - p.z) < range * 1.4
  })
}
