import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { forge, group } from '../src/forge.js'
import { glove } from '../src/crew-hands.js'

const origin = new T.Vector3()
const seat = { x: 0.21, y: 1.55, z: -0.5 }
const near = (a, b) => assert.ok(a.distanceTo(b) < 1e-6, 'écart de ' + a.distanceTo(b) + ' m')

function rig(f, role, side) {
  const cabin = new T.Group()
  cabin.name = role
  const dx = role === 'driver' ? 0.385 : role === 'commander' ? 0.258 : 0.284
  const { control, grip, pose } = glove(
    f,
    cabin,
    side,
    seat.x + side * dx,
    seat.y - (role === 'commander' ? 0.238 : 0.225),
    seat.z - (role === 'commander' ? 0.271 : 0.384),
    seat,
  )
  const upper = cabin.getObjectByName('Bras')
  const lower = cabin.getObjectByName('Avant-bras')
  function check(lift = 0, target = null) {
    pose(grip, lift, target)
    const w = target?.userData.weight || 0
    const contact = grip.localToWorld(new T.Vector3(side * (0.044 + 0.015 * w), -0.026, 0.109 + 0.014 * w))
    near(upper.position, new T.Vector3(seat.x + side * 0.19, seat.y - 0.21 + lift, seat.z + 0.105))
    near(upper.localToWorld(new T.Vector3(0, 0.309, 0)), lower.getWorldPosition(new T.Vector3()))
    near(lower.localToWorld(new T.Vector3(0, 0.273, 0)), contact)
    assert.equal(upper.scale.y, 1)
    assert.equal(lower.scale.y, 1)
  }
  return { cabin, control, grip, pose, upper, lower, check }
}

test('IK des deux bras, braquage maximal et montée des deux commandes du chef', () => {
  const f = forge({ low: true })
  for (const side of [-1, 1]) {
    const pilot = rig(f, 'driver', side)
    const chief = rig(f, 'commander', side)
    const fulcrum = () => pilot.control.localToWorld(new T.Vector3(0, -0.252, 0))
    const neutral = fulcrum()
    for (let i = 0; i <= 60; i++) {
      const angle = (i / 30 - 1) * 0.438
      pilot.control.rotation.x = -angle
      pilot.check()
      near(fulcrum(), neutral)
      const lift = (0.715 * i) / 60
      chief.check(lift)
      near(chief.grip.position, origin)
      assert.ok(Math.abs(chief.control.position.y - (seat.y - 0.238 + lift * 0.72)) < 1e-10)
    }
    pilot.grip.visible = false
    pilot.pose(pilot.grip, 0)
    assert.ok(!pilot.upper.visible && !pilot.lower.visible && pilot.control.visible)
  }
})

test('la main droite suit le berceau dans une tourelle inclinée puis retrouve le levier', () => {
  const f = forge()
  const actor = rig(f, 'loader', 1)
  const pivot = new T.Group()
  pivot.position.set(1, 2, -33)
  pivot.rotation.set(0.24, 0.91, -0.17)
  pivot.add(actor.cabin)
  const transfer = group(group(pivot), seat.x + 0.185, seat.y + 0.006, seat.z - 0.386)
  transfer.rotation.x = -0.35
  const goal = group(transfer, 0, -0.059, 0)
  const hand = actor.cabin.getObjectByName('Gant droit')
  for (let i = 0; i <= 100; i++) {
    const weight = (goal.userData.weight = 1 - Math.abs(i - 50) / 50)
    actor.check(0, goal)
    for (const mesh of hand.children) {
      assert.equal(mesh.morphTargetInfluences[0], weight)
      const g = mesh.geometry
      assert.equal(g.morphAttributes.position[0].count, g.attributes.position.count)
    }
    if (weight === 1)
      near(goal.getWorldPosition(new T.Vector3()), actor.grip.getWorldPosition(new T.Vector3()))
  }
  near(actor.grip.position, origin)
  assert.ok(actor.grip.quaternion.equals(new T.Quaternion()))
})

test('géométries partagées, patrons réduits en économie et couleurs des coutures préservées', () => {
  const counts = []
  for (const low of [false, true]) {
    const f = forge({ low })
    const left = rig(f, 'driver', -1)
    const right = rig(f, 'gunner', 1)
    const hand = right.cabin.getObjectByName('Gant droit')
    const mirrored = left.cabin.getObjectByName('Gant gauche')
    assert.equal(hand.children[0].geometry, mirrored.children[0].geometry)
    let count = 0
    for (const node of [hand, right.upper, right.lower]) {
      for (const mesh of node.children) {
        const { attributes, index } = mesh.geometry
        for (const attribute of Object.values(attributes)) assert.ok(attribute.array.every(Number.isFinite))
        count += index.count / 3
      }
    }
    counts.push(count)
    assert.ok(count < 20000)
    const color = hand.children[0].geometry.attributes.color
    // Le fil clair ajouté en relief est réservé au modèle détaillé.
    assert.equal(Math.max(...color.array) > 2 * color.getX(0), !low)
    const span = new T.Box3().setFromObject(hand).getSize(new T.Vector3())
    assert.ok(span.x > 0.09 && span.x < 0.15 && span.z > 0.165 && span.z < 0.205)
  }
  assert.ok(counts[1] < counts[0] * 0.5)
})
