import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { makeBird } from '../src/bird'
import { birds } from '../src/game'
import { createMatch } from '../src/sim'

// Sample actual visible geometry. Hidden spread wings and far LOD meshes
// otherwise affect the bounds of a perched bird.
function bounds(root: T.Group) {
  const point = new T.Vector3(),
    left = new T.Vector3(),
    right = new T.Vector3()
  let floor = Infinity
  root.updateMatrixWorld(true)
  root.traverseVisible((part) => {
    if (!(part instanceof T.Mesh)) return
    const pos = part.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(part.matrixWorld)
      if (point.x < left.x) left.copy(point)
      if (point.x > right.x) right.copy(point)
      floor = Math.min(floor, point.y)
    }
  })
  return { left, right, floor }
}

test('Perched birds keep a foot on the platform during breathing and shuffling', () => {
  for (const [k, bird] of birds.entries()) {
    const model = makeBird(k)
    for (const t of [0, 0.5, 1.52, 1.74, 2.1, 3.8, 4.38]) {
      model.animate(t, 1 / 60)
      const { floor } = bounds(model.root)
      assert(Math.abs(floor + 0.713) < 0.014, bird.name + ' at ' + t + 's, floor ' + floor)
    }
  }
})

test('Both wingtips rise, sweep and fold together at all flight detail levels', () => {
  for (const [k, bird] of birds.entries()) {
    const p = createMatch('eggs', 0, [{ id: 'p', team: 0, bird: k, name: 'p' }]).players[0]
    for (const level of [0, 1, 2]) {
      const model = makeBird(k, [], false, true, level !== 0)
      function frame(t: number) {
        model.animate(t, 1 / 30, p, 0, false, level === 2)
        const { left, right } = bounds(model.root)
        const pose = bird.name + ' LOD ' + level + ' at ' + t
        assert(right.x > 0.63, pose)
        left.x *= -1
        assert(left.distanceTo(right) < 0.001, pose + ' ' + left.toArray() + ' vs ' + right.toArray())
        return right
      }
      p.flapping = p.diving = p.braking = false
      const glide = frame(0)
      p.flapping = true
      const heights = Array.from({ length: 12 }, (_, i) => frame((i + 1) / 30).y)
      assert(Math.max(...heights) - Math.min(...heights) > 0.6)
      p.flapping = false
      p.diving = true
      let tip = glide
      for (let i = 13; i <= 24; i++) tip = frame(i / 30)
      assert(tip.x < glide.x * 0.8 && tip.z > glide.z)
      p.diving = false
      p.braking = true
      for (let i = 25; i <= 36; i++) frame(i / 30)
    }
  }
})
