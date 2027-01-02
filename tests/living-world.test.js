import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim, step } from '../src/sim.js'
import { terrainFor } from '../src/terrain.js'
import { bolt, groundWater, lightning, thunder } from '../src/sky-cycle.js'
import { hollowMist } from '../src/ground-mist.js'

const maps = ['orne', 'cimes', 'delta', 'chaine']

test('Lieux-dits · uniques, au sec, à plat, hors chaussée et dans les collisions', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    assert.ok(t.places.length >= 8, id)
    assert.equal(new Set(t.places.map((p) => p.label)).size, t.places.length, id)
    for (const p of t.places) {
      const name = id + ' ' + p.label
      assert.ok(t.blocked(p.x, p.z, 0), name)
      assert.ok(!t.onRoad(p.x - (p.side * p.w) / 2, p.z), name)
      assert.ok(
        t.route.every((stop) => Math.abs(stop.z - p.z) > 120),
        name,
      )
      if (t.waterLevel !== null) assert.ok(t.height(p.x, p.z) > t.waterLevel, name)
      for (let d = -20; d <= 20; d += 2) assert.ok(!t.blocked(t.roadX(p.at + d), p.at + d, 2.5), name)
    }
  }
})

test('Lieux-dits · l’équipage en nomme au moins quatre sur La Traversée', () => {
  const s = createSim('mission', 'clear', { operation: 'traversee' })
  const names = terrainFor('orne').places.map((p) => p.spoken.toLowerCase())
  const heard = new Set()
  while (s.phase === 'playing') {
    step(s, { commander: undefined }, 1 / 20)
    const text = s.radio.at(-1)?.text.toLowerCase() ?? ''
    for (const name of names) if (text.startsWith(name)) heard.add(name)
  }
  assert.ok(heard.size >= 4, [...heard].join(', '))
})

test('Sol · la pluie le détrempe, il sèche après l’averse, sans saut à la transition', () => {
  const wet = (time, more) => groundWater({ weather: 'rain', time, ...more })
  assert.ok(wet(0) > 0.6 && wet(600) > wet(0) + 0.1 && wet(4000) > 0.99)
  assert.equal(groundWater({ weather: 'clear', time: 900 }), 0)
  const after = (time) => groundWater({ weather: 'dusk', departureWeather: 'rain', skyStart: 1000, time })
  assert.ok(Math.abs(after(1000) - wet(1000)) < 1e-9)
  assert.ok(after(1600) < after(1000) && after(6000) < 0.01)
  const grip = (time) => {
    const s = createSim('mission', 'rain', { operation: 'endurance' })
    Object.assign(s, { time, engine: true, speed: 12, brake: true })
    step(s, { driver: { actions: ['brake'] } }, 0.1)
    return 12 - s.speed
  }
  assert.ok(grip(2400) < grip(10), 'le freinage s’allonge sur sol détrempé')
})

test('Orage · une onde par lueur, sept secondes d’écart, tonnerre à la vitesse du son', () => {
  const bolts = Array.from({ length: 400 }, (_, n) => bolt(n)).filter(Boolean)
  assert.ok(bolts.length > 100)
  for (let i = 1; i < bolts.length; i++) assert.ok(bolts[i].at - bolts[i - 1].at > 6.9)
  const [first] = bolts
  const s = (time, weather = 'rain', mapId = 'orne') => ({ time, weather, mapId })
  assert.ok(lightning(s(first.at + 0.07)).level > 0.4)
  let turns = 0,
    last = 0,
    rising = true
  for (let t = 0; t < 1.4; t += 0.01) {
    const level = lightning(s(first.at + t))?.level ?? 0
    if (rising !== level >= last) turns++
    rising = level >= last
    last = level
  }
  assert.equal(turns, 1)
  assert.equal(lightning(s(first.at + 0.07, 'clear')), null)
  assert.equal(lightning(s(first.at + 0.07, 'rain', 'cimes')), null)
  assert.ok(Math.abs((first.heard - first.at) * 340 - first.metres) < 1e-6)
  assert.equal(thunder(s(first.heard + 0.01), first.heard - 0.01).length, 1)
  assert.equal(thunder(s(first.heard + 0.05), first.heard + 0.01).length, 0)
})

test('Brume · dans les creux au crépuscule, jamais devant une halte ni par temps clair', () => {
  for (const id of maps) {
    const t = terrainFor(id)
    const at = (z, weather) => hollowMist({ mapId: id, z, x: t.roadX(z), time: 60, weather }, t)
    let peak = 0
    for (let z = 300; z > t.route.at(-1).z; z -= 50) {
      peak = Math.max(peak, at(z, 'dusk').density)
      assert.equal(at(z, 'clear').density, 0)
    }
    assert.ok(peak > 0.005, id + ' ' + peak)
    for (const stop of t.route) assert.equal(at(stop.z, 'dusk').density, 0, id + ' ' + stop.label)
  }
})
