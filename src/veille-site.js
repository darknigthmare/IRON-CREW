// Les positions servent à la fois au rendu, au contact à pied et aux
// jumelles. Le poste du Col Blanc est posé sur le bas-côté du fanion.
export function veilleBeacon(terrain) {
  const branch = terrain.branches[0]
  const z = branch.start - 42
  const x = branch.xAt(z) - 6.4
  return { x, z, y: terrain.height(x, z) + 3.28, kind: 'beacon', label: 'Double feu vert' }
}

export function shelterPoint(terrain) {
  const { x, z } = terrain.route[0]
  return { x: x + 8.53, z: z + 4.8 }
}

export function veillePost(terrain) {
  const { x, z } = shelterPoint(terrain)
  return [
    { x: x - 0.93, z: z + 1.5, role: 'gunner' },
    { x: x - 0.93, z: z - 1.5, role: 'driver' },
  ]
}

export function cornichePoint(terrain) {
  const branch = terrain.branches[0]
  const z = branch.start - 112
  return { x: branch.xAt(z), z, label: branch.name, task: 'corniche', count: 0 }
}

export function porticoPoint(terrain) {
  const { x, z } = cornichePoint(terrain)
  const yaw = Math.atan2(terrain.alternateX(z + 1) - terrain.alternateX(z - 1), 2)
  return { x, z, yaw, halfWidth: 6.21 }
}
