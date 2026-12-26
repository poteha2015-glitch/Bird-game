import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heightControl, flightLevel, contact } from '../public/altitude.js'
import { altitude, ground } from '../public/island.js'
import { flightInput } from '../public/aim.js'
import { start, step, rng, tick, center } from '../public/world.js'

function match(bird = 0) {
  const s = start(
    [
      { bird, place: 0 },
      { bird: 2, place: 1 },
    ],
    rng(24),
  )
  s.units.length = 2
  const p = s.units[0]
  Object.assign(p, center)
  const input = { x: 0, y: 0 }
  const keys = heightControl(input)
  const view = { active: true, ready: true, yaw: 0.65, pitch: -0.2 }
  const run = (frames, canLand = true) => {
    for (let i = 0; i < frames; i++) {
      keys.update(tick, canLand)
      step(s, [flightInput(view, input, s, 0, tick)])
    }
  }
  return { s, p, input, keys, run, view }
}
test('A tap between frames climbs exactly one level even during countdown, then hovers during movement and fire', () => {
  const { s, p, input, keys, run, view } = match()
  keys.press(7, 1)
  keys.release(7)
  run(10)
  assert(s.time < 0)
  assert.equal(flightLevel(p), 5)
  const h = altitude(p) - ground(p.x, p.y)
  assert(h > 94)
  s.time = 1
  Object.assign(input, { y: -1, shoot: true })
  run(35)
  assert(p.x > center.x && p.y > center.y)
  assert.equal(flightLevel(p), 5)
  assert(Math.abs(altitude(p) - ground(p.x, p.y) - h) < 1e-8)
  assert.equal(view.pitch, -0.2)
  assert.equal(view.yaw, 0.65)
  assert(s.shots.some((q) => q.owner === 0))
  keys.press('KeyG', -1)
  keys.release('KeyG')
  run(10)
  assert.equal(flightLevel(p), 4)
})
test('Holding, reversing, releasing an unrelated pointer, pause and respawn leave no stuck input', () => {
  const { keys, p, run } = match()
  keys.press(1, 1)
  run(55)
  assert.equal(flightLevel(p), 10)
  keys.press(2, -1)
  keys.release(1)
  run(21)
  keys.release(2)
  run(10)
  const held = flightLevel(p)
  assert(held < 9 && held > 4)
  run(60)
  assert.equal(flightLevel(p), held)
  keys.press(3, -1)
  keys.stop()
  run(35)
  assert.equal(flightLevel(p), held - 1)
  keys.press(4, -1)
  keys.respawn()
  run(25)
  assert.equal(flightLevel(p), 4)
})
test('A tap at the end of a delayed frame still counts as a single step', () => {
  const input = {}
  const keys = heightControl(input)
  keys.press(5, 1, 980)
  keys.update(0.32, true, 1000)
  keys.release(5)
  keys.update(0.32, true, 1320)
  assert.equal(input.flightLevel, 5)
})
test('Low flight is separate from walking, swimming and ground contact for all 30 birds', () => {
  for (let id = 0; id < 30; id++) {
    const { p, input, run, s } = match(id)
    s.time = 1
    input.x = 1
    input.flightLevel = 1
    run(20)
    assert.equal(flightLevel(p), 1)
    assert.equal(contact(p), 0)
    assert.equal(p.motion, 0)
    const low = altitude(p)
    input.flightLevel = 0
    run(10)
    assert.equal(p.landing, 1)
    assert(p.motion > 0)
    assert(low > altitude(p))
    input.flightLevel = 1
    run(10)
    assert.equal(p.motion, 0)
    assert.equal(flightLevel(p), 1)
  }
})
test('Only water birds can descend to the surface, and one tap takes off again', () => {
  for (const bird of [0, 1]) {
    const { s, p, keys, run } = match(bird)
    Object.assign(p, { x: 40, y: 40 })
    keys.press(1, -1)
    run(35, bird === 1)
    keys.release(1)
    assert.equal(flightLevel(p), bird === 1 ? 0 : 1)
    assert.equal(p.swimming, bird === 1)
    if (bird === 1) assert.equal(altitude(p), 8)
    keys.press(1, 1)
    keys.release(1)
    run(10, bird === 1)
    assert.equal(flightLevel(p), bird === 1 ? 1 : 2)
    assert.equal(p.swimming, false)
    assert(s.time < 0)
  }
})
test('Simulation caps the climb rate, floor and ceiling independently of the client', () => {
  const { p, input, run } = match()
  input.flightLevel = 10000
  run(1)
  assert(flightLevel(p) > 4 && flightLevel(p) < 5)
  run(40)
  assert.equal(flightLevel(p), 10)
  input.flightLevel = -5
  run(55)
  assert.equal(flightLevel(p), 0)
})
