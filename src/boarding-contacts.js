import * as T from 'three'

// Diagnostic hors boucle normale. Les tiges sont échantillonnées entre
// les centres articulaires d'IK. La profondeur mesure la partie du rayon
// de l'enveloppe qui dépasse la face la plus proche. Les faces sont celles
// des pièces Three.js du véhicule, dans le repère mobile de chaque pièce.
const cache = new WeakMap()
const cell = 0.19
const key = (x, y, z) => (x + 128) * 65536 + (y + 128) * 256 + z + 128
const tri = new T.Triangle()
const closest = new T.Vector3(),
  local = new T.Vector3()
const inverse = new T.Matrix4()

function triangle(geo, i) {
  const pos = geo.attributes.position
  const indices = geo.index?.array
  tri.a.fromBufferAttribute(pos, indices ? indices[i] : i)
  tri.b.fromBufferAttribute(pos, indices ? indices[i + 1] : i + 1)
  tri.c.fromBufferAttribute(pos, indices ? indices[i + 2] : i + 2)
  return tri
}
function cells(geo) {
  const current = cache.get(geo)
  if (current?.version === geo.attributes.position.version) return current.grid
  const grid = new Map()
  const box = new T.Box3()
  for (let i = 0; i < (geo.index?.count ?? geo.attributes.position.count); i += 3) {
    triangle(geo, i)
    box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
    const lo = box.min.divideScalar(cell).floor()
    const hi = box.max.divideScalar(cell).floor()
    for (let x = lo.x; x <= hi.x; x++)
      for (let y = lo.y; y <= hi.y; y++)
        for (let z = lo.z; z <= hi.z; z++) {
          const k = key(x, y, z)
          let bucket = grid.get(k)
          if (!bucket) grid.set(k, (bucket = []))
          bucket.push(i)
        }
  }
  cache.set(geo, { version: geo.attributes.position.version, grid })
  return grid
}

function description(group, p) {
  if (group === 'Caisse') {
    if (Math.abs(p.x) > 1.38) return 'Jupe et garde-boue'
    if (p.z < -1.87 && p.y > 1.7) return 'Toit conducteur'
    if (p.z < -1.87) return 'Glacis'
  }
  if (group === 'Tourelle') {
    if (p.y > 2.42 && p.z > -1.42) return 'Toit de tourelle'
    if (Math.abs(p.x) > 1.1) return 'Joue de tourelle'
    if (p.z < -1.42) return 'Masque avant'
  }
  return group
}

function measure(mesh, name, points, result) {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  const geom = mesh.geometry
  const bounds = geom.boundingBox
  inverse.copy(mesh.matrixWorld).invert()
  let grid
  for (const { point, r, limb } of points) {
    local.copy(point).applyMatrix4(inverse)
    if (bounds.distanceToPoint(local) >= r) continue
    grid ??= cells(geom)
    const minX = Math.floor((local.x - r) / cell),
      maxX = Math.floor((local.x + r) / cell)
    const minY = Math.floor((local.y - r) / cell),
      maxY = Math.floor((local.y + r) / cell)
    const minZ = Math.floor((local.z - r) / cell),
      maxZ = Math.floor((local.z + r) / cell)
    for (let x = minX; x <= maxX; x++)
      for (let y = minY; y <= maxY; y++)
        for (let z = minZ; z <= maxZ; z++) {
          const bucket = grid.get(key(x, y, z))
          if (!bucket) continue
          for (const i of bucket) {
            triangle(geom, i).closestPointToPoint(local, closest)
            const d = closest.distanceToSquared(local)
            if (!(d < r * r)) continue
            const part = description(name, closest)
            const id = limb + '|' + part
            const depth = Math.round(10000 * (r - Math.sqrt(d))) / 10
            if (depth <= 0 || (result.get(id)?.depth ?? 0) >= depth) continue
            const pos = closest.clone().applyMatrix4(mesh.matrixWorld)
            result.set(id, { limb, part, depth, point: pos.toArray() })
          }
        }
  }
}

// Seule une prise effectivement verrouillée sur le côté correspondant
// ou un contact de siège à faible compression compte comme appui voulu.
// Les relevés bruts (y compris les appuis) restent disponibles au contrôle.
function contactIntent(hit, actor) {
  const { limb, part, depth } = hit
  if (limb.startsWith('Gant ')) {
    const right = limb === 'Gant droit'
    const hand = actor.arms?.[Number(right)].hand
    if (
      hand?.userData.holding &&
      (part.startsWith('Verrou ') || part === (right ? 'Levier droit' : 'Levier gauche'))
    )
      return 'Prise'
  }
  if (depth <= 6 && (limb === 'Bassin' || limb === 'Torse') && part.startsWith('Siège ')) return 'Appui'
  if (
    depth <= 4 &&
    limb.startsWith('Botte ') &&
    actor.shoes?.[Number(limb === 'Botte droite')].userData.support
  )
    return 'Appui'
  return null
}

export function boardingContacts(root, actor) {
  root.updateWorldMatrix(true, true)
  const points = actor.samples()
  const hits = new Map()
  function visit(o, material) {
    if (!o.visible || o.userData.skipContact) return
    const name = o.userData.contactPart ?? material
    if (o.isMesh && name && !o.isInstancedMesh && !o.material.map?.isCanvasTexture)
      measure(o, name, points, hits)
    if (o !== root && (o.name.startsWith('À pied') || o.name.startsWith('crew-'))) return
    for (const child of o.children) visit(child, o === root && child.isMesh ? 'Caisse' : name)
  }
  visit(root, null)
  for (const hit of hits.values()) hit.intent = contactIntent(hit, actor)
  return [...hits.values()].sort((a, b) => Number(!!a.intent) - Number(!!b.intent) || b.depth - a.depth)
}

export function markerDisplay(root) {
  let marks
  return (list) => {
    if (!list?.length) {
      if (marks) marks.visible = false
      return
    }
    if (!marks) {
      const shape = new T.SphereGeometry(1, 10, 8)
      const material = new T.MeshBasicMaterial({
        depthTest: false,
        transparent: true,
        opacity: 0.91,
        toneMapped: false,
      })
      marks = new T.InstancedMesh(shape, material, 256)
      marks.renderOrder = 5000
      marks.userData.skipContact = true
      marks.frustumCulled = false
      marks.name = 'Mesures de contact'
      root.add(marks)
    }
    marks.visible = true
    const point = new T.Vector3(),
      matrix = new T.Matrix4(),
      color = new T.Color()
    marks.count = Math.min(list.length, 256)
    for (let i = 0; i < marks.count; i++) {
      const hit = list[i]
      const r = 0.022 + Math.min(0.03, hit.depth / 2000)
      root.worldToLocal(point.fromArray(hit.point))
      marks.setMatrixAt(i, matrix.makeScale(r, r, r).setPosition(point))
      marks.setColorAt(i, color.setHex(hit.intent ? 0x51d5a5 : hit.depth > 12 ? 0xff5334 : 0xffba39))
    }
    marks.instanceMatrix.needsUpdate = true
    marks.instanceColor.needsUpdate = true
  }
}
