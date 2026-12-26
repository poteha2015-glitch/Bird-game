import { test } from 'node:test'
import assert from 'node:assert/strict'
import { birds } from '../public/birds.js'
import { flyingBird, eyes } from '../public/flock.js'

test('All birds have usable 3D meshes, animated wings and complete first-person feather coordinates', () => {
  for (const { id, name } of birds) {
    const model = flyingBird(id),
      player = eyes(id)
    const p = { id, angle: 0, pitch: 0.2 }
    model.update(p, 0)
    const start = model.root.children[1].rotation.z
    model.update(p, 0.14)
    assert.notEqual(start, model.root.children[1].rotation.z, name)
    player.update(0.47, 0.1, 1)
    for (const wing of player.root.children) {
      const attrs = wing.geometry.attributes
      assert.equal(attrs.uv.count, attrs.position.count, name)
    }
    for (const group of [model.root, player.root]) {
      group.updateMatrixWorld()
      group.traverse((mesh) => {
        assert(mesh.matrixWorld.elements.every(Number.isFinite), name)
        if (!mesh.geometry) return
        mesh.geometry.computeBoundingSphere()
        assert(mesh.geometry.boundingSphere.radius > 0, name)
      })
    }
  }
})

import { gaits } from '../public/gait.js'
import { start, center, step, rng } from '../public/world.js'
import { altitude, ground } from '../public/island.js'

test('All 30 walk cycles alternate planted feet and fold the wings', () => {
  for (const { id, name } of birds) {
    const model = flyingBird(id),
      g = gaits[id],
      p = { id, bird: id, angle: 0, landing: 1, motion: 1 }
    const at = (cycle) => {
      model.update({ ...p, travel: cycle * g.stride }, 0.12)
      return model.legs.map((l) => l.foot.position.y + g.height)
    }
    const a = at(0.25),
      b = at(0.75)
    assert(a[0] === 0 && a[1] > 0 && b[0] > 0 && b[1] === 0, name)
    const folded = model.wings[0].scale.x
    model.update({ ...p, motion: 0 }, 0.8)
    assert(
      model.legs.every((l) => l.foot.position.y === -g.height),
      name,
    )
    model.update({ ...p, landing: 0, motion: 0 }, 0.8)
    assert(Math.abs(model.wings[0].scale.x) > Math.abs(folded), name)
  }
})
test('Landing, stopping, walking and takeoff obey terrain and actual movement', () => {
  const s = start(
    [
      { bird: 1, place: 0 },
      { bird: 4, place: 1 },
    ],
    rng(2),
  )
  s.units.length = 2
  s.time = 1
  const p = s.units[0]
  Object.assign(p, center)
  const run = (input) => {
    for (let i = 0; i < 25; i++) step(s, [input])
  }
  run({ walk: true, x: 1 })
  assert.equal(p.landing, 1)
  assert.equal(altitude(p) - ground(p.x, p.y), gaits[1].height)
  const traveled = p.travel
  assert(traveled > 0)
  run({ walk: true })
  assert.equal(p.motion, 0)
  assert.equal(p.travel, traveled)
  run({})
  assert.equal(p.landing, 0)
  run({ walk: true })
  p.x = p.y = 40
  run({ walk: true })
  assert.equal(p.swimming, true)
  assert.equal(p.landing, 1)
  assert.equal(altitude(p), 8)
  p.bird = 0
  run({ walk: true })
  assert.equal(p.swimming, false)
  assert.equal(p.landing, 0)
})

test('Perched birds display layered coverts, penguin flippers and the peacock train', () => {
  for (const { id, name } of birds) {
    const model = flyingBird(id)
    model.update({ id, angle: 0, landing: 1 }, 0)
    assert.equal(model.folded.length, id === 1 ? 0 : 2, name)
    assert(
      model.folded.every((w) => w.visible),
      name,
    )
    assert(
      model.wings.every((w) => w.visible === (id === 1)),
      name,
    )
    if (id === 19) assert(model.fan.visible && !model.tail.visible)
    model.update({ id, angle: 0, landing: 0 }, 1)
    assert(
      model.folded.every((w) => !w.visible),
      name,
    )
    assert(
      model.wings.every((w) => w.visible),
      name,
    )
    assert(!model.fan?.visible && model.tail.visible, name)
  }
})
