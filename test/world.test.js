import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { birds, limit } from '../public/birds.js'
import { start, step, cast, distance, center, arena, rocks, biome, rng } from '../public/world.js'

test('Four starting regions share a completely open central arena', () => {
  assert(rocks.length > 100)
  assert(rocks.every((r) => distance(r, center) > arena + r.r))
  for (let place = 0; place < 4; place++) {
    const s = start([{ bird: 1, place }], rng(12))
    assert.equal(s.units.length, 20)
    assert.equal(s.units.filter((u) => u.bot).length, 19)
    assert.equal(new Set(s.units.map((p) => p.bird)).size, 20)
    const p = s.units[0]
    assert.equal(biome(p.x, p.y), place)
    assert(s.units.every((u) => rocks.every((r) => distance(u, r) >= r.r + 23.999)))
  }
  assert.throws(() => start(Array(21).fill({ place: 0, bird: 0 })))
})
test('30 different abilities each produce a distinct effect with a cooldown', () => {
  assert.equal(birds.length, 30)
  assert.equal(new Set(birds.map((b) => b.power)).size, 30)
  const effects = new Set()
  for (const b of birds) {
    assert(existsSync('public/art/b' + b.id + '.webp'))
    const s = start([{ bird: b.id, place: 0 }], rng(822))
    const [p, t, u] = s.units
    Object.assign(p, { ...center, hp: 70 })
    Object.assign(t, { ...center, x: center.x + 140 })
    Object.assign(u, { ...center, x: center.x + 205 })
    assert.equal(cast(s, p, 0), true, b.name)
    assert.equal(p.cd, b.cd)
    assert.equal(cast(s, p, 0), false)
    const changed = [p, t, u].map(
      ({ hp, x, y, root, shield, life, stun, slow, tiny, mark, haste, rapid }) => [
        hp,
        x,
        y,
        root,
        shield,
        life,
        stun,
        slow,
        tiny,
        mark,
        haste,
        rapid,
      ],
    )
    effects.add(JSON.stringify([changed, s.shots, s.fields.map((f) => [f.x, f.r, f.ttl])]))
    s.time = 1
    for (let i = 0; i < 60; i++) step(s, [{}])
    assert(s.units.every((u) => Number.isFinite(u.hp + u.x + u.y)))
  }
  assert.equal(effects.size, 30)
})
test('A complete round produces exactly one winner and 20 ranks', () => {
  const game = start(
    Array.from({ length: limit }, (_, id) => ({ bird: id, place: id % 4 })),
    rng(20),
  )
  const inputs = game.units.map(() => ({ shoot: true }))
  step(game, inputs)
  assert.equal(game.shots.length, 0)
  for (let i = 0; i < 3600 && !game.end; i++) step(game, inputs)
  assert(game.end)
  assert.equal(game.units[game.winner].rank, 1)
  assert.deepEqual(
    game.units.map((u) => u.rank).sort((a, b) => a - b),
    Array.from({ length: 20 }, (_, i) => i + 1),
  )
})
test('Basic attacks and armor change health, without friendly self-damage', () => {
  const w = start([
    { bird: 0, place: 0 },
    { bird: 1, place: 1 },
  ])
  w.units.length = 2
  const [a, b] = w.units
  Object.assign(a, center)
  Object.assign(b, { ...center, x: center.x + 110 })
  w.time = 1
  const fire = [{ shoot: true }, {}]
  for (let i = 0; i < 8; i++) step(w, fire)
  assert.equal(a.hp, birds[0].hp)
  assert.equal(b.hp, birds[1].hp - birds[0].damage)
  const hp = b.hp
  fire[1].power = true
  for (let i = 0; i < 60; i++) step(w, fire)
  assert.equal(b.hp, hp)
})
