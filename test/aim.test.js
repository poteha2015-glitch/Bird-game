import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flightInput, clearPath, triggerOffset } from '../public/aim.js'
import { start, step, rng, center } from '../public/world.js'

function setup() {
  const state = start(
    [0, 1, 2].map((bird) => ({ bird, place: 0 })),
    rng(42),
  )
  state.units.length = 3
  state.time = 1
  const [p, a, b] = state.units
  Object.assign(p, center)
  Object.assign(a, { x: p.x + 215, y: p.y + 66 })
  Object.assign(b, { x: p.x - 94, y: p.y })
  const view = { active: true, auto: true, ready: true, yaw: 0, pitch: -0.1, bank: 0 }
  const keys = { x: 0, y: -1, ax: 0, ay: 0, shoot: true }
  return {
    p,
    a,
    b,
    state,
    view,
    keys,
    frame: (aspect) => flightInput(view, keys, state, 0, 1 / 30, aspect),
  }
}
test('Auto fire can hit off centre without moving the camera or changing forward direction', () => {
  const { p, a, b, view, frame, keys, state } = setup()
  for (let i = 0; i < 180; i++) {
    const c = frame()
    assert.equal(view.lock, a.id)
    assert.equal(view.yaw, 0)
    assert.equal(view.pitch, -0.1)
    assert.equal(c.x, 1)
    assert.equal(c.y, 0)
    assert(c.ay > 0)
  }
  keys.y = 0
  for (let i = 0; i < 12; i++) step(state, [frame()])
  assert(a.hp < a.maxHp)
  assert.equal(b.hp, b.maxHp)
  assert.equal(p.x, center.x)
})
test('Taps survive a quick release; drag offsets the reticle only, and the next release clears it', () => {
  const { a, view, keys, frame } = setup()
  Object.assign(keys, { tap: true, autoTap: true, shoot: false })
  view.auto = false
  assert(frame().ty > 0)
  assert.equal(view.lock, a.id)
  assert.deepEqual(triggerOffset(13, 5, 45), [0, 0])
  ;[keys.ax, keys.ay] = triggerOffset(-90, 35, 45)
  const c = frame()
  assert(c.ay < 0 && c.pitch < -0.1)
  assert.equal(view.lock, null)
  assert.equal(view.yaw, 0)
  assert.equal(view.pitch, -0.1)
  Object.assign(keys, { tap: false, ax: 0, ay: 0 })
  assert.equal(frame().ay, 0)
  assert.equal(view.offsetX, 0)
})
test('Prefer the existing visible target; do not aim behind, through cover or off the phone screen', () => {
  const { p, a, b, view, frame } = setup()
  frame()
  Object.assign(b, { x: a.x, y: a.y - 10 })
  frame()
  assert.equal(view.lock, a.id)
  a.hp = 0
  frame()
  assert.equal(view.lock, b.id)
  b.y = p.y + 113
  frame(0.46)
  assert.equal(view.lock, null)
  b.y = p.y
  b.shield = 1
  frame()
  assert.equal(view.lock, null)
  assert(!clearPath(p, 200, 0, 0, [{ x: p.x + 100, y: p.y, r: 50, type: 9 }]))
})
test('Moving targets get a small lead and manual camera controls still work', () => {
  const { a, view, frame } = setup()
  const stationary = frame()
  a.vy = 100
  assert(frame().ay > stationary.ay)
  view.turn = 1
  view.look = 1
  frame()
  assert(view.yaw > 0 && view.pitch > -0.1)
})

test('One shot intercepts a moving bird across the arena', () => {
  const { p, a, state, frame, keys } = setup()
  keys.y = 0
  p.x = center.x - 250
  state.units[2].x = p.x - 100
  Object.assign(a, { x: center.x + 250, y: p.y, vy: 185 })
  const shot = frame()
  assert(shot.ay > 0)
  for (let i = 0; i < 24; i++) step(state, [i === 0 ? shot : {}, { y: 1 }])
  assert(a.hp < a.maxHp)
})
test('Auto fire ignores targets beyond the weapon range and never changes the fallback controls', () => {
  const { p, a, state, view, frame, keys } = setup()
  a.x = p.x + 1000
  assert.equal(frame().ay, 0)
  assert.equal(view.lock, null)
  view.active = false
  assert.equal(frame(), keys)
  assert.equal(state.units.length, 3)
})
