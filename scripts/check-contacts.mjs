import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { PerspectiveCamera, Scene } from 'three'
import { readReference, markerDelta } from '../src/boarding-reference.js'
import { boardingDuration } from '../src/boarding.js'
import { rolesFor } from '../src/crew-roles.js'
import { createSim } from '../src/sim.js'
import { createTank } from '../src/tank.js'

const { values: opts } = parseArgs({
  options: {
    role: { type: 'string' },
    frame: { type: 'string' },
    vehicle: { type: 'string', default: 'belier' },
    fps: { type: 'string', default: '30' },
    json: { type: 'boolean' },
    cover: { type: 'boolean' },
    compare: { type: 'string' },
  },
})
const fps = Number(opts.fps)
const last = Math.floor(boardingDuration * fps)
const frame = opts.frame == null ? null : Number(opts.frame)
const roles = rolesFor(opts.vehicle)
if (
  !roles.length ||
  (opts.role && !roles.includes(opts.role)) ||
  !(Number.isInteger(fps) && fps > 0 && fps <= 240) ||
  (frame != null && (!Number.isInteger(frame) || frame < 0 || frame > last))
)
  throw new Error('Choisir un véhicule et un poste disponibles, 1 à 240 images/s et une image de la montée.')
const reference = opts.compare ? readReference(readFileSync(opts.compare, 'utf8'), opts.vehicle, fps) : null

const brushes = new Proxy({}, { get: () => () => brushes })
globalThis.document = { createElement: () => ({ getContext: () => brushes }) }
const tank = createTank(new Scene(), { low: true })
const s = createSim('mission', 'clear', { vehicle: opts.vehicle })
const camera = new PerspectiveCamera(65, 16 / 9, 0.022, 2400)
for (const role of opts.role ? [opts.role] : roles) {
  let touched = 0,
    maxDepth = 0,
    worst = null,
    intentional = 0,
    firstDifference = null
  for (let i = frame ?? 0; i <= (frame ?? last); i++) {
    const t = i / fps
    tank.update(s, 'outside', { boarding: t, diagnose: role, fitCover: opts.cover }, 1 / fps, camera)
    const { contacts, landmarks } = tank.root.userData
    const deltaMM = reference ? markerDelta(reference, role, i, landmarks) : undefined
    if (reference && !deltaMM) throw new Error('Choisir les mêmes postes et images que la référence.')
    if (deltaMM && Object.keys(deltaMM).length && !firstDifference)
      firstDifference = { frame: i, seconds: t, deltaMM }
    if (contacts.some((hit) => !hit.intent)) touched++
    for (const hit of contacts) {
      if (hit.intent) {
        intentional++
        continue
      }
      if (hit.depth <= maxDepth) continue
      maxDepth = hit.depth
      worst = { frame: i, ...hit }
    }
    if (opts.json)
      console.log(
        JSON.stringify({ vehicle: opts.vehicle, role, frame: i, seconds: t, landmarks, contacts, deltaMM }),
      )
    else if (frame != null)
      console.table(contacts.map(({ limb, part, depth, intent }) => ({ limb, part, mm: depth, intent })))
  }
  if (!opts.json)
    console.log(role, {
      touched,
      intentional,
      firstDifference,
      frames: frame != null ? 1 : last + 1,
      maxDepthMM: maxDepth,
      worst,
    })
}
