import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, step, cast, center, tick, rng } from '../public/world.js'
import { modes, modeKey, controlRadius } from '../public/modes.js'
import { birds, kinds } from '../public/birds.js'
import { flightInput } from '../public/aim.js'
import { matchReward, loadProgress } from '../public/progress.js'

function teamGame(mode = 'flocks', id = 0) {
  const s = start([{ bird: id }, { bird: 1 }, { bird: 0 }, { bird: 2 }], rng(12), mode)
  s.units.length = 4
  s.time = 1
  for (const [i, p] of s.units.entries()) {
    Object.assign(p, center, { x: center.x + [0, 220, 110, -370][i] })
  }
  return s
}
const advance = (s, n, inputs = []) => {
  for (let i = 0; i < n; ++i) step(s, inputs)
}

test('Three habitats cover the roster. Team bots pair up, preserving human selections', () => {
  assert.equal(modeKey('constructor'), 'royale')
  assert.deepEqual(
    Object.keys(kinds).map((key) => birds.filter((b) => b.kind === key).length),
    [7, 8, 15],
  )
  for (const mode of ['flocks', 'control']) {
    const s = start([{ bird: 1 }, { bird: 0 }, { bird: 21, powerLevel: 6 }], rng(51), mode)
    for (const team of [0, 1]) assert.equal(s.units.filter((u) => u.team === team).length, 10)
    assert.deepEqual(
      s.units.slice(0, 4).map((u) => u.bird),
      [1, 0, 21, 21],
    )
    assert.equal(s.units[3].powerLevel, 6)
    assert.equal(s.items.length, 0)
    assert(s.units.every((u) => Math.hypot(u.x - center.x, u.y - center.y) < s.ring))
    for (let i = 2; i < 20; i += 2) assert.equal(s.units[i].bird, s.units[i + 1].bird)
  }
})
test('Team targeting ignores the nearer ally, including chain lightning and hostile fields', () => {
  const s = teamGame('flocks', 4)
  const [shooter, enemy, ally] = s.units
  const view = { active: true, auto: true, ready: true, yaw: 0, pitch: 0 }
  const cmd = flightInput(view, { shoot: true, x: 0, y: 0 }, s, 0, tick)
  assert.equal(view.lock, enemy.id)
  advance(s, 12, [cmd])
  assert(enemy.hp < enemy.maxHp)
  assert(cast(s, shooter, 0))
  s.fields.push({ ...center, r: 320, ttl: 3, kind: 29, owner: 0, pulse: 0 })
  advance(s, 2)
  assert.equal(ally.hp, ally.maxHp)
  assert.equal(ally.x, center.x + 110)
  assert.equal(ally.stun, 0)
})
test('All 30 powers and primary attacks leave a nearby teammate unharmed', () => {
  for (const { id, name } of birds) {
    const s = teamGame('flocks', id)
    const ally = s.units[2]
    advance(s, 55, [{ ax: 1, shoot: true, power: true }])
    assert.equal(ally.hp, ally.maxHp, name)
    assert.equal(ally.slow + ally.mark + ally.stun + ally.root, 0, name)
  }
})
test('Flocks score one elimination, clear debuffs on return and stop at 25', () => {
  const s = teamGame()
  const [p, t] = s.units
  t.hp = 1
  advance(s, 10, [{ tap: true, tx: 1 }])
  assert.equal(t.hp, 0)
  assert.deepEqual(s.score, [1, 0])
  assert(t.respawn > 2.7 && t.respawn <= 3)
  assert.equal(s.end, false)
  t.dot = 1
  t.slow = 1
  advance(s, 91)
  assert.equal(t.hp, t.maxHp)
  assert(t.shield > 0 && t.dot === 0 && t.slow === 0)
  step(s, [{}, { shoot: true }])
  assert.equal(t.shield, 0)
  Object.assign(t, center, { x: center.x + 225, hp: 1 })
  s.score[0] = 24
  advance(s, 13, [{ shoot: true, ax: 1 }])
  assert.equal(p.kills, 2)
  assert.equal(s.end, true)
  assert.equal(s.teamWinner, p.team)
  assert.deepEqual(s.score, [25, 0])
  assert.equal(s.units[2].rank, 1)
  assert.equal(s.units[3].rank, 2)
})
test('Control adds only seconds with a numerical advantage, even across interrupted holds', () => {
  const s = teamGame('control')
  advance(s, 30)
  assert.deepEqual(s.occupants, [2, 1])
  assert.deepEqual(s.score, [1, 0])
  s.units[2].y = center.y + controlRadius + 1
  advance(s, 45)
  assert.equal(s.control, -1)
  assert.deepEqual(s.score, [1, 0])
  s.units[2].y = center.y
  advance(s, 29 * 30)
  assert.deepEqual(s.score, [30, 0])
  assert(s.end)
  assert.equal(s.teamWinner, 0)
})
test('Time limit handles a draw or a points lead. Seeds are awarded once after the match', () => {
  for (const mode of ['flocks', 'control']) {
    const s = teamGame(mode)
    s.time = modes[mode].duration - tick
    const profile = loadProgress(null),
      settle = matchReward(profile)
    assert.equal(settle(s.units[0], null, s), 0)
    step(s, [])
    assert(s.end)
    assert.equal(s.teamWinner, -1)
    assert.equal(settle(s.units[0], null, s), 5)
    assert.equal(settle(s.units[0], null, s), 0)
  }
  const game = teamGame()
  game.time = 89.99
  game.score = [5, 4]
  step(game, [])
  assert.equal(game.teamWinner, 0)
  const profile = loadProgress(null)
  assert.equal(matchReward(profile)(game.units[2], null, game), 10)
  assert.equal(matchReward(profile)(game.units[1], null, game), 0)
  game.units[1].kills = 1
  assert.equal(matchReward(profile)(game.units[1], null, game), 2)
  assert.equal(matchReward(profile)({ rank: 5 }), 5)
  assert.equal(profile.seeds, 17)
})
test('Class passives affect walking, armour, flight, swimming and recovery', () => {
  const s = teamGame('flocks', 0)
  const [p, t] = s.units
  Object.assign(t, { bird: 9, landing: 1, x: center.x + 120 })
  p.landing = 1
  advance(s, 4, [{ walk: true, ax: 1, tap: true, tx: 1 }, { walk: true }])
  assert(Math.abs(t.maxHp - t.hp - birds[0].damage * 0.88) < 1e-6)
  step(s, [
    { walk: true, y: 1 },
    { walk: true, y: 1 },
  ])
  assert(t.vy > p.vy)
  p.landing = 0
  step(s, [{ x: 1, high: true }])
  assert(p.vx > birds[0].speed)
  const w = start([{ bird: 1 }, { bird: 7 }], rng(33))
  w.units.length = 2
  w.time = 1
  const duck = w.units[0]
  Object.assign(duck, { x: 2380, y: 1060, hp: 50, landing: 1 })
  for (let x = 2200; x < 3100 && !duck.swimming; x += 30) {
    duck.x = x
    step(w, [{ walk: true }])
  }
  assert(duck.swimming)
  const hp = duck.hp
  advance(w, 15, [{ walk: true }])
  assert(duck.hp - hp > 3.9)
})
