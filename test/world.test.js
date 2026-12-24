import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { birds, limit } from '../public/birds.js'
import { altitude, height, plaza, landmarks } from '../public/island.js'
import { start, step, basic, cast, distance, center, arena, rocks, biome, rng } from '../public/world.js'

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
  assert.ok(b.hp < birds[1].hp - birds[0].damage && b.dot > 0)
  fire[1].power = true
  step(w, fire)
  assert.ok(b.shield > 0)
  const hp = b.hp
  for (let i = 0; i < 59; i++) step(w, fire)
  assert.equal(b.hp, hp)
})

test('The 30 species have distinct names and distinct basic shots', () => {
  const signatures = new Set()
  assert.equal(new Set(birds.map((b) => b.name)).size, 30)
  assert.equal(new Set(birds.map((b) => b.attack)).size, 30)
  for (const bird of birds) {
    const game = start(
      [
        { bird: bird.id, place: 0 },
        { bird: 1, place: 0 },
      ],
      rng(12),
    )
    game.units.length = 2
    game.items = []
    const [p, t] = game.units
    Object.assign(p, center)
    Object.assign(t, { ...center, x: center.x + 117 })
    game.time = 1
    basic(game, p, 0)
    assert(game.shots.length > 0)
    signatures.add(
      JSON.stringify(
        game.shots.map((q) => [q.x, q.y, q.a, q.speed, q.ttl, q.damage, q.width, q.spin, q.delay, q.wave]),
      ),
    )
    for (let i = 0; i < 34; i++) step(game, [])
    assert(t.hp < birds[1].hp, bird.name)
  }
  assert.equal(signatures.size, 30)
})
test('Lift dodges horizontal fire and an upward shot hits the flying target', () => {
  const game = start(
    [
      { bird: 0, place: 0 },
      { bird: 1, place: 0 },
    ],
    rng(14),
  )
  game.units.length = 2
  const [p, t] = game.units
  Object.assign(p, center)
  Object.assign(t, { ...center, x: center.x + 235 })
  game.time = 1
  const fly = [{ pitch: 0 }, { high: true }]
  for (let i = 0; i < 30; i++) step(game, fly)
  assert.equal(altitude(t) - altitude(p), 125)
  basic(game, p, 0)
  for (let i = 0; i < 30; i++) step(game, fly)
  assert.equal(t.hp, birds[1].hp)
  step(game, [{ tap: true, tx: 1, ty: 0, pitch: Math.atan2(125, 235) }, { high: true }])
  for (let i = 0; i < 12; i++) step(game, fly)
  assert(t.hp < birds[1].hp)
})
test('Flat plaza, mountains, sea and four landmarks share the same height field', () => {
  for (let a = 0; a < 6.28; a += 0.1)
    assert(Math.abs(height(center.x + Math.cos(a) * arena, center.y + Math.sin(a) * arena) - plaza) < 0.01)
  assert(height(820, 2650) > 240)
  assert(height(0, 0) < 0)
  assert.equal(landmarks.length, 4)
  assert(landmarks.every((r) => rocks.includes(r)))
})
