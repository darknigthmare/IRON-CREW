import * as THREE from 'three'

// Le même maillage sert au rendu et à la mesure CPU de chaque raccord.
export function groundGrid({ roadX, alternateX, roadScale, height, waterLevel }, low) {
  const delta = waterLevel !== null
  // A single continuous, non-uniform grid: samples every 3 m in the
  // foreground, then 6/12/24/48 m out to the horizon. Refresh only on crossing
  // a 12 m boundary; overlapping samples still use the same height field.
  const cells = low ? 52 : 100
  const grid = new THREE.PlaneGeometry(1, 1, cells, cells).rotateX(-Math.PI / 2)
  const { position, normal, uv } = grid.attributes
  const offsets = [0]
  for (let i = 1; i <= cells / 2; i++) {
    const m = i / (cells / 2)
    offsets.push(
      offsets[i - 1] + (low ? 6 : 3) * (m <= 0.32 ? 1 : m <= 0.56 ? 2 : m <= 0.76 ? 4 : m <= 0.92 ? 8 : 16),
    )
  }
  const span = (i) => offsets[Math.abs(i - cells / 2)] * Math.sign(i - cells / 2)
  // Un décalage d'une cellule conserve une partie des sommets. Réutiliser
  // uniquement les points partageant exactement les mêmes coordonnées
  // métriques. Les hauteurs ne dépendent ni de la météo ni de la caméra.
  const index = new Map()
  for (let i = 0; i <= cells; i++) index.set(span(i), i)
  const columns = new Int16Array(cells + 1)
  let previous = new Float64Array(position.count),
    next = new Float64Array(position.count)
  let gx, gz
  return {
    grid,
    update(camera) {
      const cx = Math.round(camera.position.x / 12) * 12,
        cz = Math.round(camera.position.z / 12) * 12
      if (gx === cx && gz === cz) return
      const dx = cx - gx,
        dz = cz - gz
      for (let i = 0; i <= cells; i++) columns[i] = index.get(dx + span(i)) ?? -1
      gx = cx
      gz = cz
      let flooded = false
      for (let i = 0; i <= cells; i++) {
        const row = index.get(dz + span(i))
        const z = cz + span(i),
          center = roadX(z),
          alternate = alternateX(z),
          mainWidth = roadScale(z),
          otherWidth = roadScale(z, true)
        for (let j = 0; j <= cells; j++) {
          const k = i * (cells + 1) + j,
            x = cx + span(j)
          const col = columns[j]
          const y =
            row === undefined || col === -1
              ? height(x, z, center, alternate)
              : previous[row * (cells + 1) + col]
          next[k] = y
          if (delta && y < waterLevel) flooded = true
          position.setXYZ(k, x, y, z)
          uv.setXY(k, (x - center) / mainWidth, (x - alternate) / otherWidth)
        }
      }
      // Each height is evaluated once. Derive centred differences from the
      // adjacent vertices, accounting for the changing cell size at each ring.
      const stride = cells + 1
      for (let i = 0; i <= cells; i++) {
        for (let j = 0; j <= cells; j++) {
          const k = i * stride + j
          const l = j ? k - 1 : k,
            r = j < cells ? k + 1 : k
          const a = i ? k - stride : k,
            b = i < cells ? k + stride : k
          const dx = (position.getY(l) - position.getY(r)) / (position.getX(r) - position.getX(l))
          const dz = (position.getY(a) - position.getY(b)) / (position.getZ(b) - position.getZ(a))
          const m = 1 / Math.sqrt(dx * dx + dz * dz + 1)
          normal.setXYZ(k, dx * m, m, dz * m)
        }
      }
      position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true
      const swap = previous
      previous = next
      next = swap
      return flooded
    },
  }
}
