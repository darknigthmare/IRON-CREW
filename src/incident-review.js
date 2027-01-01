import { currentLine } from './crew-briefing.js'

export const reviewStart = (tape) => Math.max(tape.start, tape.end - 15)

function reasonFor(s) {
  const person = s.walkers?.[s.recordedRole] ?? Object.values(s.walkers ?? {})[0]
  if (s.clearance) return 'Manœuvre interrompue • personne à proximité'
  if (s.guide?.reconfirm)
    return s.guide.released ? 'Guide retrouvé • confirmation attendue' : 'Guide perdu • freinage de sécurité'
  if (person?.motion === 'repair') return 'Contrôle à pied'
  if (person) return person.motion === 'walk' ? 'Déplacement à pied' : 'Équipier à pied'
  if (s.guide) return 'Guidage au sol'
  if (s.bridgeWait) return 'Attente au pont'
  if (s.yielding) return 'Passage occupé'
  if (s.departure?.blocked) return s.departure.reasons
  if (s.incident) return 'Intervention mécanique'
  if (s.inspectorBlocked === 'wait') return 'Inspection suspendue • chemin encombré'
  if (s.truckFault) return 'Dépannage d’Aurore'
  if (s.obstructed) return 'Vue masquée'
  if (s.arrived) return 'Arrêt au fanion'
  if (Math.abs(s.speed) >= 0.05) return 'En route'
  return s.hold ? 'Halte commandée' : 'À l’arrêt'
}

export function reviewReport(s) {
  const reason = reasonFor(s)
  const order = s.lastInstruction
  const line = currentLine(s)
  const msg = line && s.time - line.time < 5.5 ? line : null
  return [reason, order?.text, msg?.text !== order?.text && msg?.text].filter(Boolean).join('   /   ')
}

// Repères de contrôle réservés à la relecture. Les matrices sont lues après
// animation. Une seule passe instanciée suffit pour toutes les semelles.
export function contactDisplay(T, scene) {
  let marks
  const mat = new T.Matrix4(),
    point = new T.Vector3(),
    color = new T.Color()
  return (enabled) => {
    if (!enabled) {
      if (marks) marks.visible = false
      return
    }
    if (!marks) {
      const shape = new T.SphereGeometry(0.048, 10, 8)
      marks = new T.InstancedMesh(
        shape,
        new T.MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false }),
        48,
      )
      marks.renderOrder = 999
      marks.frustumCulled = false
      scene.add(marks)
    }
    marks.visible = true
    let i = 0
    scene.traverseVisible((obj) => {
      if (!obj.userData.sole || i >= 48) return
      obj.localToWorld(point.set(0, -0.0635, -0.052))
      marks.setMatrixAt(i, mat.makeTranslation(point.x, point.y, point.z))
      marks.setColorAt(i++, color.setHex(obj.userData.support ? 0x55ffd3 : 0xffae38))
    })
    marks.count = i
    marks.instanceMatrix.needsUpdate = true
    if (marks.instanceColor) marks.instanceColor.needsUpdate = true
  }
}
