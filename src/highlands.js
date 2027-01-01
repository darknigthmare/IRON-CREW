// Le repère du garage reste inchangé pour les sauvegardes de l’académie.
// Le nord du théâtre s'étend sur six kilomètres au-delà de l'ancien secteur.
export const bounds = Object.freeze({ minX: -4000, maxX: 4000, minZ: -7000, maxZ: 1000 })
export const side = bounds.maxX - bounds.minX
export const areaKm2 = (side * (bounds.maxZ - bounds.minZ)) / 1e6

// X, Z et nom de la halte, nom de la voie bis, déport maximal, inflexion.
// Chaque segment a des tangentes nord–sud à ses deux extrémités. Les voies
// partagent un plateau de part et d'autre des haltes et des champs de tir.
const districts = {
  chaine: [
    [-2000, -3930, 'Col des Pins', 'Balcon des pins', 1060, 195],
    [-3900, -7260, 'Atelier des gorges', 'Lacets des gorges', -1290, -165],
    [720, -10800, 'Grand cirque', 'Route des cèdres', 1490, 198],
    [4470, -14520, 'Refuge boréal', 'Passe du nord', -1320, -190],
  ],
  orne: [
    [-740, -2290, 'Château d’eau', 'Route des haies', 560, 145],
    [-1810, -3670, 'Scierie', 'Bois du Cerf', -635, -86],
    [-180, -5230, 'Séchoir', 'Grande prairie', 650, 140],
    [1460, -6670, 'Abbaye', 'Val des cloches', -710, -103],
  ],
  cimes: [
    [1030, -2350, 'Réservoir', 'Route des lacs', -670, 102],
    [1950, -3760, 'Dépôt des bois', 'Lacets du loup', 705, -193],
    [410, -5280, 'Relais météo', 'Col des Arolles', -720, -90],
    [-1280, -6630, 'Observatoire', 'Pas des glaciers', 610, 120],
  ],
  delta: [
    [-1280, -2380, 'Pompage', 'Ancien chenal', 690, -114],
    [-240, -3710, 'Cale sèche', 'Banc de sable', -675, 105],
    [1460, -5250, 'Raffinerie', 'Jetée du large', -685, 92],
    [2230, -6680, 'Sémaphore', 'Cordons salés', 790, -182],
  ],
}

export function extendedRoad(id, route, academyX, branch) {
  const segments = districts[id].map(([x, z, label, name, offset, bend]) => {
    const from = route.at(-1)
    route.push({ x, z, label })
    const start = from.z - 190,
      end = z + 112
    const centre = (at, alternate) => {
      if (at >= start) return from.x
      if (at <= end) return x
      const u = (start - at) / (start - end)
      const curve = Math.sin(Math.PI * u) ** 2
      return (
        from.x +
        (x - from.x) * u * u * (3 - 2 * u) +
        curve * (bend * Math.sin(2 * Math.PI * u) + (alternate ? offset : 0))
      )
    }
    return { start, end, name, centre, offset, xAt: (at) => centre(at, true) }
  })
  // Les vallées des Marches font jusqu’à six kilomètres de piste chacune.
  // Une jonction commune permet de revoir son choix entre deux cols.
  const spurs = [
    ['Trouée des sapins'],
    ['Balmes'],
    ['La combe', 'Sentier du lac'],
    ['Versant rouge', 'Corniche du nord'],
  ]
  const variants =
    id !== 'chaine'
      ? segments
      : segments.flatMap((leg, i) => {
          const names = [leg.name, ...spurs[i]]
          const length = (leg.start - leg.end) / names.length
          return names.map((name, j) => {
            const start = leg.start - length * j,
              end = start - length + 115
            const xAt = (z) =>
              roadX(z) +
              (z >= start || z <= end
                ? 0
                : ((leg.offset * (j % 2 ? -1 : 1)) / names.length) *
                  Math.sin((Math.PI * (start - z)) / (start - end)) ** 2)
            return { start, end, name, xAt }
          })
        })
  const branches = [branch, ...variants]
  function branchAt(z) {
    for (const b of branches) if (z <= b.start && z >= b.end) return b
  }
  function roadX(z) {
    if (z >= segments[0].start) return academyX(z)
    for (const segment of segments) if (z >= segment.end) return segment.centre(z, false)
    return route.at(-1).x
  }
  function alternateX(z) {
    const fork = branchAt(z)
    return fork ? fork.xAt(z) : roadX(z)
  }
  // Largeur mesurée perpendiculairement à l'axe, même en forte diagonale.
  function roadScale(z, secondary = false) {
    if (z >= -1000) return 1
    const xAt = secondary ? alternateX : roadX
    return Math.hypot(1, (xAt(z + 1) - xAt(z - 1)) / 2)
  }
  return { roadX, alternateX, branchAt, branches, roadScale }
}

// Hameaux dispersés et ateliers en bord de piste. Refuser les parcelles
// noyées ou pentues et garder les deux accès et les champs d'exercice libres.
export function expandSettlements(id, buildings, { branches, roadX, alternateX, roadScale }, height) {
  const coast = id === 'delta'
  function place(x, z, i) {
    const w = 10 + 2 * (i % 5),
      d = 9 + (i % 4),
      h = 4.1 + (i % 3) * 1.6
    const y = height(x, z)
    if ((coast && y < -0.5) || Math.abs(x) > (id === 'chaine' ? 7890 : 3900)) return
    if (Math.abs(x - roadX(z)) < 27 * roadScale(z) || Math.abs(x - alternateX(z)) < 27 * roadScale(z, true))
      return
    for (const a of [-0.5, 0.5])
      for (const b of [-0.5, 0.5]) {
        const corner = height(x + w * a, z + d * b)
        if ((coast && corner < -0.9) || Math.abs(y - corner) > 2.4) return
      }
    if (
      !buildings.some((b) => Math.abs(x - b.x) < (w + b.w) / 2 + 5 && Math.abs(z - b.z) < (d + b.d) / 2 + 5)
    )
      buildings.push({ x, z, w, d, h })
  }
  for (const b of branches.slice(1)) {
    const count = id === 'chaine' ? Math.round((b.start - b.end) / 170) : 7
    for (let i = 1; i < count; i++) {
      const z = b.start + ((b.end - b.start) * i) / count
      const bis = i % 2 === 0
      const lane = bis ? b.xAt : roadX
      const dir = (bis ? 1 : -1) * Math.sign(b.xAt(z) - roadX(z))
      for (let j = 0; j < (coast ? 4 : 7); j++) {
        const at = z - 36 + (j % 4) * 24
        const dx = (coast ? 29 : 38 + 28 * Math.floor(j / 4)) * roadScale(at, bis)
        place(lane(at) + dir * dx, at, i + j)
      }
    }
  }
  if (id === 'orne') {
    for (let z = -6540; z < 660; z += 735)
      for (let x = -3380; x < 3850; x += 886) {
        if (z > -1050 && Math.abs(x) < 1200) continue
        if (Math.min(Math.abs(roadX(z) - x), Math.abs(alternateX(z) - x)) < 390) continue
        const cx = x + 120 * Math.sin(z / 62)
        for (let j = 0; j < 5; j++) place(cx + (j % 3) * 32, z + Math.floor(j / 3) * 39, j)
      }
  }
}

// Bruit de valeur continu dans le référentiel du jeu. Rotation des couches
// pour éviter que les crêtes et les chenaux suivent les axes de la grille.
function vertex(i, j) {
  let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return (n ^ (n >>> 16)) / 0x80000000
}
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = x - i,
    v = z - j
  const a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  const nw = vertex(i, j),
    sw = vertex(i, j + 1)
  const top = nw + (vertex(i + 1, j) - nw) * a
  const bottom = sw + (vertex(i + 1, j + 1) - sw) * a
  return top + (bottom - top) * b
}
export function relief(x, z) {
  const a = noise(x / 595, z / 595)
  const b = noise((x * 0.8 + z * 0.6) / 242, (z * 0.8 - x * 0.6) / 242 + a * 0.59)
  const c = noise((x * 0.28 - z * 0.96) / 108 + b * 0.38, (x * 0.96 + z * 0.28) / 108)
  return a * 0.63 + b * 0.38 + c * 0.18
}
