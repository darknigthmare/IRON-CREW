// Fondations calculées aux angles du bâtiment. Les bâtiments gardent leur
// emprise de collision même si un versant descend sous la façade arrière.
export function foundation({ x, z, w, d }, height) {
  const values = [height(x, z)]
  for (const a of [-1, 1]) for (const b of [-1, 1]) values.push(height(x + a * w * 0.5, z + b * d * 0.5))
  const y = Math.max(...values) + 0.12
  const depth = y - Math.min(...values) + 0.36
  return { y, depth }
}

// Les positions suivent l'axe praticable défini par la simulation, y compris
// dans les lacets. Le signe du pas indique le côté d'arrivée (sud ou nord).
export function azimuth({ roadX }, z) {
  return Math.atan((roadX(z + 1) - roadX(z - 1)) * 0.5)
}

// Mesure la longueur de chaussée en trois dimensions par pas d'un mètre.
// Une halte en épingle ne doit pas être annoncée à 60 m à vol d'oiseau.
function beforeStop(terrain, stop, distance, step) {
  const { roadX, height } = terrain
  let { x, z } = stop
  let y = height(x, z)
  while (distance > 0) {
    const next = roadX(z + step),
      elevation = height(next, z + step)
    const length = Math.hypot(next - x, elevation - y, 1)
    if (length >= distance) return z + (step * distance) / length
    distance -= length
    z += step
    x = next
    y = elevation
  }
  return z
}

// Le panneau occupe 4,76 m de large. Sa projection sur X dépend de la
// pente de l'axe routier, autant que son décalage sur Z dans les lacets.
export function approachNotice(terrain, stop, step) {
  const z = beforeStop(terrain, stop, 60, step)
  const yaw = azimuth(terrain, z)
  const offset = 6.7 * terrain.roadScale(z) + 2.42 / Math.cos(yaw)
  const center = terrain.roadX(z)
  const side = nearBranch(terrain, center + step * offset, z, offset + 0.4) ? -step : step
  const x = center + side * offset
  return { x, y: terrain.height(x, z), z, yaw: yaw + (step < 0 ? Math.PI : 0) }
}

export function forkNotices(terrain) {
  const { roadX, branches, height } = terrain
  return branches.flatMap((branch) => {
    const middle = (branch.start + branch.end) / 2
    const turn = Math.sign(branch.xAt(middle) - roadX(middle))
    return [1, -1].map((step) => {
      const end = step === 1 ? branch.start : branch.end
      const z = beforeStop(terrain, { x: roadX(end), z: end }, 37, step)
      const yaw = azimuth(terrain, z) + (step < 0 ? Math.PI : 0)
      const x = roadX(z) - (7.2 * terrain.roadScale(z) + 3.2 / Math.abs(Math.cos(yaw)))
      return { x, y: height(x, z), z, yaw, split: turn * step, name: branch.name }
    })
  })
}

function clearLane({ targets, trainingTargets, trainingGoal, route }, x, z) {
  function clear(target, from) {
    const t = (z - from.z) / (target.z - from.z)
    return t < 0 || t > 1 || Math.abs(from.x + t * (target.x - from.x) - x) > 4
  }
  return (
    trainingTargets.every((t) => clear(t, trainingGoal)) && targets.every((t) => clear(t, route[t.stage]))
  )
}

// Deux jalons par courbe prononcée. Une section calme sépare chaque annonce,
// et aucune flèche ne traverse un couloir de visée depuis une halte.
export function bends(terrain, forks) {
  const signs = []
  const { roadX, route, trainingGoal, blocked } = terrain
  const stops = [...route, trainingGoal]
  function mark(road, from, to, secondary) {
    for (let z = from; z > to; z -= 8) {
      const turn = azimuth(road, z + 31) - azimuth(road, z - 31)
      if (Math.abs(turn) < 0.205 || stops.some((p) => Math.abs(p.z - z) < 72)) continue
      const direction = Math.sign(turn)
      for (const zz of [z + 11, z - 8]) {
        const yaw = azimuth(road, zz)
        const offset = 7.12 * terrain.roadScale(zz, secondary) + 1.03 / Math.cos(yaw)
        const x = road.roadX(zz) - direction * offset
        if (secondary ? Math.abs(x - roadX(zz)) < 9 * terrain.roadScale(zz) : nearBranch(terrain, x, zz, 9))
          continue
        if (forks.some((fork) => Math.abs(zz - fork.z) < 18)) continue
        if (stops.some((p) => zz < p.z && zz > p.z - 165 && zz < -1000)) continue
        if (!blocked(x, zz, 1.05) && clearLane(terrain, x, zz))
          signs.push({ x, z: zz, yaw, direction, secondary })
      }
      z -= 80
    }
  }
  mark(terrain, 682, route.at(-1).z, false)
  for (const b of terrain.branches) mark({ roadX: b.xAt }, b.start + 1, b.end, true)
  return signs
}

export function nearBranch(terrain, x, z, margin = 7) {
  const branch = terrain.branchAt(z)
  return !!branch && Math.abs(x - branch.xAt(z)) < margin * terrain.roadScale(z, true)
}

// Le point kilométrique reste un repère géographique de la voie principale,
// quel que soit le trajet choisi par le pilote. Pas de borne en travers d'une
// intersection ou au milieu de l'annonce d'une halte.
export function milestones(terrain, panels) {
  const { roadX, garage, route, blocked } = terrain
  const signs = []
  let length = 0,
    km = 1
  for (let z = garage.z; z > route.at(-1).z; z--) {
    const segment = Math.hypot(1, roadX(z) - roadX(z - 1))
    length += segment
    if (length < km * 1000) continue
    const zz = z - 1 + (length - km * 1000) / segment
    const yaw = azimuth(terrain, zz)
    const offset = 7.25 * terrain.roadScale(zz) + 0.88 / Math.cos(yaw)
    if (!route.some((p) => zz < p.z + 75 && zz > p.z - 170)) {
      for (const side of [1, -1]) {
        const x = roadX(zz) + side * offset
        if (nearBranch(terrain, x, zz, 9) || blocked(x, zz, 1.16)) continue
        if (panels.some((p) => Math.hypot(p.x - x, p.z - zz) < 16)) continue
        signs.push({ x, z: zz, yaw, km })
        break
      }
    }
    km++
  }
  return signs
}
