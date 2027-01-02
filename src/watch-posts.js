// Veille du tireur entre les haltes. Un fanion planté à l'écart de la route
// résume ce qui attend l'équipage. Il faut garder l'optique dessus en roulant.
import { laneX, nextHazard, roadside, roadSites } from './road-events.js'

const SPACING = 1400
const RANGE = 130
const HOLD = 1.2
const TOLERANCE = 0.03
const MAST = 4.6
const NAMES = {
  rut: 'Ornières',
  cache: 'Réserve',
  tree: 'Arbre couché',
  herd: 'Troupeau',
}

const cache = new WeakMap()
export function watchPosts(terrain) {
  if (!cache.has(terrain)) cache.set(terrain, plan(terrain))
  return cache.get(terrain)
}

function plan(terrain) {
  const { route, roadScale } = terrain
  const posts = []
  for (let i = 3; i < route.length - 1; i++) {
    const from = route[i].z,
      to = route[i + 1].z
    const metres = (from - to) * roadScale((from + to) / 2)
    const count = Math.round(metres / SPACING)
    for (let n = 0; n < count; n++) {
      const middle = from + ((to - from) * (n + 0.5)) / count
      for (let d = 0; d < 320; d += 10) {
        const post = settle(terrain, middle - d, posts.length) ?? settle(terrain, middle + d, posts.length)
        if (!post || post.at > from || post.at < to) continue
        if (posts.some((p) => Math.abs(p.at - post.at) < 450)) continue
        posts.push(post)
        break
      }
    }
  }
  return posts
}

function settle(terrain, z, id) {
  const { route, height, blocked, waterLevel } = terrain
  if (route.some((p) => Math.abs(p.z - z) < 220)) return
  if (roadSites(terrain).some((p) => Math.abs(p.z - z) < 190)) return
  if (terrain.branches.some((b) => Math.min(Math.abs(b.start - z), Math.abs(b.end - z)) < 90)) return
  for (const offset of [30, 36, 26])
    for (const side of id % 2 ? [-1, 1] : [1, -1]) {
      const p = roadside(terrain, { z }, false, 0, side * offset)
      if (blocked(p.x, p.z, 2) || (waterLevel !== null && p.y < waterLevel + 0.5)) continue
      const post = { id, at: z, side, offset, yaw: p.yaw, x: p.x, y: p.y, z: p.z }
      // À distance des deux voies, et visible depuis chacune dans les deux sens.
      const clear = [false, true].every(
        (bis) =>
          Math.abs(laneX(terrain, p.z, bis) - p.x) > 18 &&
          [-90, -60, -35, 35, 60, 90].every((along) =>
            visible(terrain, roadside(terrain, { z }, bis, along), post),
          ),
      )
      if (clear) return post
    }

  function visible(ground, eye, post) {
    const from = eye.y + 2.23,
      to = post.y + MAST
    const metres = Math.hypot(post.x - eye.x, post.z - eye.z)
    for (let d = 6; d < metres - 1; d += 2) {
      const u = d / metres
      const x = eye.x + (post.x - eye.x) * u,
        zz = eye.z + (post.z - eye.z) * u
      if (from + (to - from) * u < height(x, zz) + 0.3 || blocked(x, zz, 0)) return false
    }
    return true
  }
}

const northward = (s) => s.goal.z < s.z
const along = (s, terrain, post) =>
  (s.z - post.at) * terrain.roadScale(post.at, !!s.branchActive) * (northward(s) ? 1 : -1)

// Orange si un imprévu attend avant la prochaine halte, vert sinon.
export const signals = (s, terrain) => !!nextHazard(s, terrain)

export function watchSide(s) {
  const w = s.road.watch
  return Math.sin(Math.atan2(w.x - s.x, s.z - w.z) - s.yaw) > 0 ? 'à droite' : 'à gauche'
}

export function updateWatch(s, inputs, terrain, aimAt, dt, say) {
  if (!s.road || s.phase !== 'playing') return
  const w = s.road.watch
  const settle = (outcome) => {
    s.road.spotted = { ...s.road.spotted, [w.key]: outcome }
    s.road.watch = null
  }
  if (!w) {
    if (s.arrived || s.incident || s.road.active?.kind === 'tree') return
    for (const post of watchPosts(terrain)) {
      const key = post.id + (northward(s) ? 'n' : 's')
      const distance = along(s, terrain, post)
      if (s.road.spotted?.[key] || distance > RANGE || distance < 25) continue
      // Une halte placée avant le fanion se traite d'abord.
      if ((s.goal.z - post.at) * (northward(s) ? 1 : -1) > 0) continue
      // Les lignes de mire du jeu ajoutent deux mètres à la cible.
      s.road.watch = { key, time: 0, x: post.x, y: post.y + MAST - 2, z: post.z }
      if (inputs.gunner && !inputs.commander)
        say(s, 'commander', 'Tireur, fanion de veille ' + watchSide(s) + '. Donnez-moi sa couleur.')
      return
    }
    return
  }
  const distance = along(s, terrain, watchPosts(terrain)[parseInt(w.key, 10)])
  if (distance < -15 || distance > RANGE + 60) return settle('missed')
  const { turn, lift } = aimAt(s, w)
  w.time = Math.hypot(turn, lift) < TOLERANCE ? w.time + dt : Math.max(0, w.time - dt)
  if (w.time < HOLD) return
  const hazard = nextHazard(s, terrain)
  settle('seen')
  if (!hazard) return say(s, 'gunner', 'Fanion vert. Rien à signaler avant ' + s.goal.label + '.')
  s.road.notice = hazard.site.id
  const metres = Math.max(50, Math.round(hazard.distance / 50) * 50)
  say(s, 'gunner', 'Fanion orange. ' + NAMES[hazard.site.kind] + ' à ' + metres + ' m environ.')
}

export function watchTally(s) {
  const results = Object.values(s.road?.spotted ?? {})
  return { total: results.length, seen: results.filter((r) => r === 'seen').length }
}

export function validWatch(road, terrain) {
  const posts = watchPosts(terrain)
  const known = (key) => typeof key === 'string' && /^\d+[ns]$/.test(key) && !!posts[parseInt(key, 10)]
  const { watch, spotted = {}, notice } = road
  if (!spotted || typeof spotted !== 'object') return false
  if (!Object.entries(spotted).every(([key, r]) => known(key) && ['seen', 'missed'].includes(r))) return false
  if (notice !== undefined && !roadSites(terrain)[notice]) return false
  if (watch === undefined || watch === null) return true
  return (
    known(watch.key) && ['time', 'x', 'y', 'z'].every((k) => Number.isFinite(watch[k])) && watch.time >= 0
  )
}
