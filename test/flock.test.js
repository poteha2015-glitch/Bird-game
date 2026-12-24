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
