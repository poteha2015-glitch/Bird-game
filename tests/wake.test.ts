import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeBird } from '../src/bird'
import { birds } from '../src/game'
import { createMatch } from '../src/sim'
import { wake } from '../src/wake'

function setup(bird: number) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, 2, 6)
  const model = makeBird(bird, [], false, true, false)
  model.root.scale.setScalar(0.56)
  const update = wake(scene, model.root)
  const trail = scene.children[0] as T.Mesh
  const p = createMatch('eggs', 0, [{ id: 'p', team: 0, bird, name: 'p' }]).players[0]
  p.vel.z = -12
  p.flapping = true
  function frame(t: number, count = 0) {
    model.root.position.z = -12 * t
    model.animate(t, 1 / 30, p)
    update(camera, p, t, count)
  }
  return { trail, frame, p }
}

test('Both air ribbons follow moving primaries for every bird without changing player state', () => {
  for (let k = 0; k < birds.length; k++) {
    const { trail, frame, p } = setup(k)
    const snapshot = structuredClone(p)
    const pos = trail.geometry.attributes.position
    const heights: number[] = []
    for (let i = 0; i < 15; i++) {
      frame(i / 30)
      if (!i) continue
      assert.equal(trail.visible, true)
      const right = pos.count / 2
      assert(pos.getX(0) < 0 && pos.getX(right) > 0)
      heights.push(pos.getY(0))
      assert(pos.array.every(Number.isFinite))
    }
    assert(Math.max(...heights) - Math.min(...heights) > 0.3)
    assert.deepEqual(p, snapshot)
  }
})

test('Wake clears on countdown, landing, respawn, long pauses and teleport', () => {
  const { trail, frame, p } = setup(0)
  frame(0, 1)
  assert(!trail.visible)
  frame(0.03)
  frame(0.06)
  assert(trail.visible)
  p.sitting = true
  frame(0.09)
  assert(!trail.visible)
  p.sitting = false
  p.respawn = 2
  frame(0.12)
  assert(!trail.visible)
  p.respawn = 0
  frame(2.12)
  assert(!trail.visible)
  frame(2.15)
  assert(trail.visible)
  frame(4)
  assert(!trail.visible)
  frame(4.03)
  const pos = trail.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) assert(pos.getZ(i) < -46)
})
