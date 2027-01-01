import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createSim, step } from '../src/sim.js'
import { say } from '../src/mission-flow.js'
import { crewReport, currentLine, handoff, markerText, readiness, seesMarker } from '../src/crew-briefing.js'
import { contactDisplay, reviewReport, reviewStart } from '../src/incident-review.js'
import { Recorder } from '../src/recorder.js'

const tick = (s, ...actions) => step(s, { commander: { actions } }, 1 / 60)

test('La halte coupe la routine même si une seconde annonce arrive dans la même trame', () => {
  const s = createSim()
  tick(s, 'order')
  say(s, 'commander', 'Prochaine étape dans un kilomètre.')
  tick(s, 'order')
  assert.equal(s.hold, true)
  assert.match(currentLine(s).text, /Halte reçue/)
  say(s, 'loader', 'Paré.')
  assert.equal(currentLine(s).role, 'driver')
  s.time += 3
  assert.equal(currentLine(s), undefined)
  say(s, 'commander', 'Contrôle terminé.')
  assert.equal(currentLine(s).role, 'commander')
})

test('Un chargement et une trappe ouverte bloquent le départ jusqu’à confirmation explicite', () => {
  const s = createSim()
  Object.assign(s, { loading: 0.1, carried: 'AP', round: '', hatch: 1, hatchOpen: true })
  tick(s, 'order')
  assert.equal(s.hold, true)
  assert.equal(s.departure.blocked, true)
  assert.match(s.departure.reasons, /trappe ouverte/)
  assert.match(s.departure.reasons, /chargement/)
  tick(s, 'hatch')
  for (let i = 0; i < 150; i++) tick(s)
  assert.equal(s.departure.blocked, false)
  assert.equal(s.hold, true)
  assert.equal(s.speed, 0)
  assert.match(currentLine(s).text, /Confirmez/)
  tick(s, 'order')
  assert.equal(s.hold, false)
  assert.equal(s.round, 'AP')
  assert.equal(s.lastInstruction.text, 'Ordre de départ')
})

test('Appel du Bélier A • trois réponses, sans inventer de chargeur ni ignorer les équipiers à pied', () => {
  const s = createSim('mission', 'clear', { vehicle: 'belierA' })
  tick(s, 'rollCall')
  for (let i = 0; i < 390; i++) tick(s)
  assert.equal(s.departure.reply, 3)
  assert.deepEqual(
    s.radio.filter((m) => m.text.endsWith('prêt.')).map((m) => m.role),
    ['driver', 'gunner', 'commander'],
  )
  s.walkers = { gunner: { x: s.x + 5, z: s.z } }
  assert.equal(readiness(s).find((r) => r.role === 'gunner').ready, false)
})
test('Relève de Jules pendant le cycle • pas de nouvelle consommation, même munition en chambre', () => {
  const s = createSim()
  Object.assign(s, { carried: 'AP', loading: 0.48, round: '' })
  const before = s.ammo
  handoff(s, 'loader', say)
  assert.match(currentLine(s).text, /AP.*48 %/)
  assert.equal(s.loading, 0.48)
  for (let i = 0; i < 90; i++) step(s, { loader: { actions: [] } }, 1 / 60)
  assert.equal(s.ammo, before)
  assert.equal(s.carried, '')
  assert.equal(s.round, 'AP')
})
test('Fanion • dernière vue datée, masque de terrain, orientation et météo, changement de halte', () => {
  const s = createSim()
  Object.assign(s, { x: 0, z: 0, y: 0, yaw: 0, turret: 0, goal: { label: 'Porte', x: 0, z: -400 }, time: 11 })
  const terrain = { height: () => 0, blocked: () => false }
  const look = () => crewReport(s, { commander: { actions: ['observeMarker'] } }, say, terrain)
  look()
  assert.equal(s.marker.visible, true)
  assert.equal(seesMarker(s, terrain, Math.PI), false)
  assert.equal(seesMarker({ ...s, weather: 'rain' }, terrain), false)
  terrain.height = (_, z) => (z < -100 && z > -200 ? 4 : 0)
  s.time += 5
  look()
  assert.equal(s.marker.visible, false)
  assert.equal(s.marker.seen, 11)
  assert.match(markerText(s), /5 s/)
  terrain.height = () => 0
  terrain.blocked = (_, z) => z < -100
  assert.equal(seesMarker(s, terrain), false)
  terrain.blocked = () => false
  look()
  assert.equal(s.marker.seen, 16)
  s.goal.label = 'Relais'
  assert.match(markerText(s), /non repéré/)
})
test('Replay • fenêtre de 15 s, ordre daté, arrêt expliqué, interpolation sans mutation des contacts', () => {
  const s = createSim()
  const tape = new Recorder()
  const w = { stride: 0, x: 0, z: 0, steps: 0, yaw: 3.1 }
  Object.assign(s, {
    interventions: true,
    seating: 0,
    towYaw: 0,
    lastInstruction: { text: 'Ordre de halte', time: 0 },
    hold: true,
  })
  tape.add(s, 'driver', w)
  assert.equal(reviewStart(tape), 0)
  Object.assign(w, { x: 1, stride: 1, steps: 2, yaw: -3.1 })
  Object.assign(s, { time: 20, seating: 3 })
  tape.add(s, 'driver', w)
  assert.equal(reviewStart(tape), 5)
  const pose = tape.pose(10)
  assert.equal(pose.walkers.driver.x, 0.5)
  assert.equal(tape.at(0).walkers.driver.x, 0)
  assert.ok(Math.abs(pose.walkers.driver.yaw - Math.PI) < 1e-6)
  assert.equal(pose.seating, 1.5)
  assert.match(reviewReport(pose), /Équipier à pied.*Ordre de halte/)
  assert.match(reviewReport({ ...pose, walkers: {} }), /Halte commandée.*Ordre de halte/)
  assert.match(reviewReport({ ...pose, guide: { reconfirm: true } }), /Guide perdu/)
  const scene = new T.Scene(),
    sole = new T.Group(),
    hidden = new T.Group()
  sole.userData = { sole: true, support: true }
  hidden.visible = false
  hidden.add(sole.clone())
  scene.add(sole, hidden)
  const draw = contactDisplay(T, scene)
  draw(true)
  const dots = scene.children.find((o) => o.isInstancedMesh)
  assert.equal(dots.count, 1)
  const tint = new T.Color()
  dots.getColorAt(0, tint)
  assert.equal(tint.getHex(), 0x55ffd3)
  sole.userData.support = false
  draw(true)
  dots.getColorAt(0, tint)
  assert.equal(tint.getHex(), 0xffae38)
  draw(false)
  assert.equal(dots.visible, false)
})
