import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  loadProgress,
  claim,
  upgrade,
  matchReward,
  owned,
  cost,
  rewardAt,
  previewReward,
  odds,
  winSeeds,
} from '../public/progress.js'
import { start, step, center, rng } from '../public/world.js'
import { birds } from '../public/birds.js'

test('Three starters, one award per win and no reward while spectating', () => {
  const p = loadProgress(null)
  assert.deepEqual(p.unlocked, [0, 1, 2])
  assert.equal(claim(p, 0), null)
  assert(!owned(p, 3))
  const settle = matchReward(p)
  assert.equal(settle({ id: 3, rank: 7 }, { id: 4 }), 0)
  assert.equal(settle({ id: 3, rank: 1 }, { id: 3 }), winSeeds)
  assert.equal(settle({ id: 3, rank: 1 }, { id: 3 }), 0)
  const r = claim(p, 0, () => 0)
  assert.equal(r.bird, 3)
  assert(owned(p, 3))
  assert.equal(claim(p, 0), null)
  assert.equal(claim(p, 2), null)
  assert.equal(p.seeds, winSeeds)
  assert.deepEqual(loadProgress(JSON.stringify(p)), p)
})
test('First and gold boxes guarantee a new species. Misses grant an extra upgrade and protect the next box', () => {
  const p = loadProgress('{"seeds":60}')
  assert.equal(odds(p, rewardAt(0)), 1)
  assert.equal(claim(p, 0, () => 0.999).bird, 29)
  assert.equal(p.coins, 90)
  assert.equal(p.points, 20)
  assert.equal(claim(p, 1).coins, 140)
  assert.equal(odds(p, rewardAt(2)), 0.5)
  const miss = claim(p, 2, () => 0.5)
  assert.equal(miss.bird, undefined)
  assert.equal(miss.coins, 120)
  assert.equal(miss.points, 30)
  assert.equal(claim(p, 3).points, 60)
  assert.equal(odds(p, rewardAt(4)), 1)
  assert.equal(claim(p, 4, () => 0.99).bird, 28)
  assert.equal(p.misses, 0)
  assert.equal(odds(p, rewardAt(5)), 0.5)
  assert.equal(claim(p, 5, () => 0.49999).bird, 15)
  assert.equal(odds(p, rewardAt(9)), 1)
})
test('Earned boxes stay fair across saves and show the actual chance on the path', () => {
  const p = loadProgress('{"seeds":100,"claimed":5}')
  assert.equal(previewReward(p, 5).chance, '50%')
  claim(p, 5, () => 0.99)
  const reload = loadProgress(JSON.stringify(p))
  assert.equal(previewReward(reload, 7).chance, '100%')
  claim(reload, 6)
  assert.equal(odds(reload, rewardAt(7)), 1)
  assert.equal(claim(reload, 7, () => 0.99).bird, 29)
})
test('Fifteen victories always provide both resources for one fully upgraded bird', () => {
  const p = loadProgress('{"seeds":150}')
  for (let i = 0; i < 15; i++) claim(p, i, () => 0.1)
  assert.equal(p.coins, 1320)
  assert.equal(p.points, 405)
  for (let i = 1; i < 11; i++) assert(upgrade(p, 0))
})
test('Every species is attainable, no duplicates, rewards continue after completion', () => {
  const p = loadProgress('{"seeds":1600}')
  let drops = 0
  for (let i = 0; i < 150; i++) {
    const r = claim(p, i, () => 0.999)
    if (r.bird !== undefined) drops++
  }
  assert.equal(drops, 27)
  assert(birds.every((b) => owned(p, b.id)))
  assert.equal(odds(p, rewardAt(150)), 0)
  assert.equal(previewReward(p, 150).coins, 120)
  assert.equal(claim(p, 150).coins, 120)
})
test('Permanent upgrades cost both resources and change combat, capped at level 11', () => {
  const p = loadProgress('{"coins":10000}')
  assert(!upgrade(p, 0))
  p.points = 10000
  assert(!upgrade(p, 3))
  for (let i = 1; i < 11; i++) {
    const { coins, points } = p
    assert(upgrade(p, 0))
    assert.equal(coins - p.coins, cost(i).coins)
    assert.equal(points - p.points, cost(i).points)
  }
  assert(!upgrade(p, 0))
  const w = start(
    [
      { bird: 0, powerLevel: p.levels[0], place: 0 },
      { bird: 1, place: 1, powerLevel: 500 },
    ],
    rng(12),
  )
  w.time = 1
  w.units.length = 2
  const [a, b] = w.units
  assert.equal(a.hp, Math.round(birds[0].hp * 1.4))
  assert.equal(b.maxHp, birds[1].hp)
  Object.assign(a, center)
  Object.assign(b, center, { x: center.x + 120 })
  for (let i = 0; i < 4; i++) step(w, [{ shoot: true }])
  assert(Math.abs(b.hp - (b.maxHp - 1.4 * birds[0].damage)) < 0.001)
})
