import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMatch, leave, step, target, visible } from '../src/sim'
import { neutral, rules, flight, type Input, type Match, type Mode } from '../src/game'
import { worlds, type V } from '../src/world'

const dt = 1 / 60
const roster = (n = 4) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'Bird ' + i, bird: 0, team: i % 2 }))
const start = (mode: Mode = 'eggs', n = 4, map = 0) => createMatch(mode, map, roster(n))
function fly(m: Match, input: Partial<Input> = {}, time = dt) {
  step(m, { '0': { ...neutral(), ...input } }, time)
}
function near(actual: number, expected: number, precision = 1e-5) {
  assert.ok(Math.abs(actual - expected) < precision, `${actual} ≠ ${expected}`)
}
function teleport(m: Match, id: number, pos: V) {
  m.players[id].pos = { ...pos }
  m.players[id].vel = { x: 0, y: 0, z: 0 }
  m.players[id].yaw = m.players[id].team === 0 ? 0 : Math.PI
}
function moveEgg(m: Match, id: number, state: 'air' | 'ground', pos: V) {
  const egg = m.eggs[id]
  egg.state = state
  egg.pos = { ...pos }
  egg.rest = state === 'ground' ? rules.ground : 0
  return egg
}
function carried(m: Match, id: number, player: number) {
  const e = m.eggs[id],
    p = m.players[player]
  e.state = 'carried'
  e.carrier = p.id
  p.egg = id
  e.pos = { ...p.pos }
}
function invariant(m: Match) {
  assert.equal(m.eggs.length, 12)
  assert.equal(new Set(m.eggs.map((e) => e.id)).size, 12)
  for (const e of m.eggs) {
    const holders = m.players.filter((p) => p.egg === e.id)
    if (e.state === 'carried') {
      assert.equal(holders.length, 1)
      assert.equal(holders[0].id, e.carrier)
      assert.notEqual(holders[0].team, Math.floor(e.home / 2))
    } else {
      assert.equal(e.carrier, null)
      assert.equal(holders.length, 0)
    }
  }
  for (const p of m.players) if (p.egg !== null) assert.equal(m.eggs[p.egg].carrier, p.id)
  for (const side of [0, 1]) {
    const scored = m.eggs.filter((e) => e.state === 'scored' && Math.floor(e.home / 2) !== side)
    assert.equal(scored.length, m.score[side])
  }
}

test('A boost covers exactly six metres, then cools down. The open arch admits a bird, the pier stops it.', () => {
  const m = start()
  const p = m.players[0]
  p.yaw = 0
  fly(m, { dash: true }, rules.dashTime)
  near(p.pos.z, 26)
  near(p.dashCD, rules.dashCD - rules.dashTime + dt)
  fly(m, { dash: true })
  assert.equal(p.dashing, 0)
  for (const x of [0, 9]) {
    const a = start()
    teleport(a, 0, { x, y: 4, z: 5 })
    fly(a, { dash: true }, rules.dashTime)
    near(a.players[0].pos.z, x === 0 ? -1 : 2.8 + flight.radius, 0.001)
    assert.equal(visible(0, { x, y: 4, z: 5 }, { x, y: 4, z: -5 }), x === 0)
  }
  for (const i of [{ up: true }, { side: 1 }]) {
    const b = start()
    b.players[0].yaw = 0
    fly(b, { ...i, dash: true }, rules.dashTime)
    near(i.up ? b.players[0].pos.y : b.players[0].pos.x, i.up ? 12 : -10)
  }
})

test('Dive reaches cruising attack threshold. Pulling up gains height. Braking on a surface lands.', () => {
  const m = start()
  teleport(m, 0, { x: 0, y: 26, z: 28 })
  fly(m, { dive: true }, 0.8)
  const p = m.players[0]
  assert.ok(Math.hypot(p.vel.y, p.vel.z) >= rules.diveSpeed)
  fly(m, { attack: true, forward: 1 })
  assert.equal(p.strike, rules.diveDamage)
  fly(m, { up: true, forward: 1 }, 0.9)
  assert.ok(p.vel.y > 0)
  teleport(m, 0, { x: -15, y: 2.5, z: 30 })
  fly(m, { forward: -1, pitch: -0.5 }, 0.6)
  assert.ok(p.sitting)
  fly(m, { up: true }, 0.3)
  assert.ok(!p.sitting)
})

test('A single strike hits one enemy, spares teammates and does not dislodge cargo on a non-lethal hit', () => {
  const m = start()
  const [a, b, c, d] = m.players
  for (const [id, z] of [15, 10, 12, 10].entries()) teleport(m, id, { x: 0, y: 12, z })
  carried(m, 0, 1)
  assert.equal(target(m, a), b)
  fly(m, { attack: true }, 0.4)
  assert.equal(a.stats.hits, 1)
  assert.equal(c.hp, rules.hp)
  assert.equal(b.hp + d.hp, 2 * rules.hp - rules.damage)
  assert.equal(b.egg, 0)
  invariant(m)
  assert.ok(a.attackCD > 0)
})

test('No target through a pier, no automatic damage out of physical reach', () => {
  const m = start('eggs', 2)
  teleport(m, 0, { x: 10, y: 4, z: 3.7 })
  teleport(m, 1, { x: 10, y: 4, z: -3.7 })
  assert.equal(target(m, m.players[0]), undefined)
  fly(m, { attack: true }, 0.5)
  assert.equal(m.players[1].hp, rules.hp)
  assert.ok(m.events.some((e) => e.type === 'miss'))
})

test('Respawn chooses the safer home, restoring health and granting protection until attacking', () => {
  const m = start('eggs', 2)
  const [, b] = m.players
  teleport(m, 0, { x: 16, y: 6, z: -24 })
  teleport(m, 1, { x: 16, y: 6, z: -29 })
  b.hp = rules.damage
  fly(m, { attack: true }, 0.45)
  assert.ok(b.respawn > 0)
  assert.equal(m.players[0].stats.kills, 1)
  fly(m, {}, b.respawn)
  assert.equal(b.hp, rules.hp)
  assert.equal(b.shield, rules.shield)
  assert.equal(b.pos.x, -16)
  step(m, { '1': { ...neutral(), attack: true } }, dt)
  assert.equal(b.shield, 0)
})

test('Steal once, return to either nest, no second delivery or re-steal of a scored egg', () => {
  const m = start()
  teleport(m, 0, worlds[0].nests[2])
  fly(m, {}, 0.3)
  const p = m.players[0]
  assert.equal(p.egg, 6)
  assert.equal(p.stats.steals, 1)
  teleport(m, 0, worlds[0].nests[1])
  fly(m, {}, 0.5)
  assert.equal(m.score[0], 1)
  assert.equal(p.stats.deliveries, 1)
  assert.equal(m.eggs[6].state, 'scored')
  assert.equal(p.egg, null)
  invariant(m)
})

test('Defender wins exact ties. A slightly earlier attacker intercepts the airborne egg even if listed last.', () => {
  for (const tie of [true, false]) {
    const m = start()
    const pos = { x: 0, y: 5, z: 10 }
    const e = moveEgg(m, 0, 'air', pos)
    for (const id of [0, 3]) {
      teleport(m, id, { ...pos, z: pos.z + flight.catchRadius + (!tie && id === 3 ? 0.04 : 0.12) })
      m.players[id].vel.z = -12
    }
    fly(m)
    if (tie) {
      assert.equal(e.state, 'home')
      assert.equal(m.players[0].stats.returns, 1)
    } else {
      assert.equal(e.carrier, '3')
      assert.equal(m.players[3].stats.saves, 1)
      assert.ok(m.events.some((e) => e.type === 'catch'))
    }
    assert.deepEqual(m.score, [0, 0])
    invariant(m)
  }
})

test('Disconnect releases a moving egg. A teammate can save it above the river, and an empty team aborts.', () => {
  const m = start()
  teleport(m, 0, { x: 0, y: 4, z: 11 })
  m.players[0].vel.z = -10
  carried(m, 6, 0)
  leave(m, '0')
  const e = m.eggs[6]
  assert.equal(e.state, 'air')
  assert.ok(e.vel.z < 0)
  step(m, {}, 0.3)
  teleport(m, 1, e.pos)
  step(m, {}, dt)
  assert.equal(e.carrier, '2')
  assert.equal(m.players[1].stats.saves, 1)
  invariant(m)
  leave(m, '2')
  assert.ok(m.done && m.aborted)
})

test('Water and out-of-bounds return immediately. Solid surfaces keep an egg for eight seconds.', () => {
  const m = start()
  const water = moveEgg(m, 6, 'air', { x: 0, y: 0.25, z: 11 })
  const outside = moveEgg(m, 7, 'air', { x: 45.99, y: 13, z: 5 })
  outside.vel.x = 10
  const land = moveEgg(m, 8, 'air', { x: 16, y: 2.25, z: 27 })
  step(m, {}, 0.1)
  assert.equal(water.state, 'home')
  assert.equal(outside.state, 'home')
  assert.equal(land.state, 'ground')
  step(m, {}, 7.8)
  assert.equal(land.state, 'ground')
  step(m, {}, 0.3)
  assert.equal(land.state, 'home')
  invariant(m)
})

test('Simultaneous sixth deliveries on final tick enter sudden death, tied touches bounce and do not duplicate', () => {
  const m = start('eggs', 2)
  m.left = dt
  m.score = [5, 5]
  for (const e of m.eggs) e.state = 'scored'
  carried(m, 6, 0)
  carried(m, 0, 1)
  step(m, {}, dt)
  assert.deepEqual(m.score, [6, 6])
  assert.equal(m.left, rules.golden)
  assert.equal(m.eggs.length, 1)
  assert.ok(m.gold && !m.done)
  for (const i of [0, 1]) teleport(m, i, worlds[0].gold)
  fly(m)
  const e = m.eggs[0]
  assert.equal(e.state, 'air')
  assert.ok(e.vel.y > 0)
  assert.equal(e.delay, flight.bounceDelay)
  step(m, {}, 0.48)
  assert.equal(e.carrier, null)
  teleport(m, 1, { x: 4, y: 3, z: -7 })
  teleport(m, 0, e.pos)
  step(m, {}, 0.05)
  assert.equal(e.carrier, '0')
  teleport(m, 0, worlds[0].nests[1])
  fly(m)
  assert.deepEqual(m.winners, ['0'])
  assert.deepEqual(m.score, [7, 6])
})
test('Unscored cargo does not win at time limit, golden egg timeout is a draw', () => {
  const m = start('eggs', 2)
  carried(m, 6, 1)
  teleport(m, 1, { x: 5, y: 5, z: -8 })
  m.left = 0.01
  fly(m)
  assert.equal(m.players[1].egg, null)
  m.left = 0.01
  fly(m)
  assert.ok(m.done && !m.aborted)
  assert.deepEqual(m.winners, [])
})

test('Tag timer stays conserved on passes, immunity expires, repeat starter changes and leaving replaces the chaser', () => {
  const m = start('tag')
  const original = m.it
  const p = m.players.find((q) => q.id === original)!
  const other = m.players.find((q) => q.id !== original)!
  teleport(m, Number(other.id), p.pos)
  step(m, {}, dt)
  assert.equal(m.it, other.id)
  assert.equal(p.shield, rules.tagShield)
  step(m, {}, 0.5)
  assert.equal(m.it, other.id)
  near(
    m.players.reduce((sum, q) => sum + q.stats.itTime, 0),
    m.time,
  )
  const next = createMatch('tag', 0, roster(), original)
  assert.notEqual(next.it, original)
  leave(m, other.id)
  assert.ok(m.players.some((q) => q.id === m.it))
  assert.ok(!m.done)
  m.left = dt
  step(m, {}, dt)
  assert.ok(m.done)
  assert.equal(m.winners.length, 2)
})

test('Hide has a blind period, limited sight, perching, single marking, spectators, and no lock-on or damage', () => {
  const m = start('hide', 2)
  m.it = '0'
  const [seeker, hider] = m.players
  const point = worlds[0].perches[0]
  teleport(m, 1, point)
  const before = { ...seeker.pos }
  step(m, { '0': { ...neutral(), dash: true }, '1': { ...neutral(), attack: true } }, 0.5)
  assert.deepEqual(seeker.pos, before)
  assert.equal(hider.sitting, true)
  const tree = worlds[0].trees[0]
  teleport(m, 0, { x: tree.x - 1, y: 5, z: tree.z })
  teleport(m, 1, { x: tree.x + 1, y: 5, z: tree.z })
  m.time = rules.hideTime
  fly(m, { attack: true })
  assert.equal(hider.found, false)
  teleport(m, 0, { x: tree.x + 1, y: 5, z: tree.z + 2 })
  assert.equal(target(m, seeker), undefined)
  fly(m, { attack: true })
  assert.equal(hider.found, true)
  assert.equal(hider.hp, rules.hp)
  assert.equal(seeker.stats.found, 1)
  assert.deepEqual(m.winners, ['0'])
  const n = start('hide')
  leave(n, n.it)
  assert.ok(n.done && n.aborted)
})

test('Every map and mode accepts 3v3 bots through a complete round. Egg ownership stays exclusive at every tick.', () => {
  for (const mode of ['eggs', 'tag', 'hide'] as const)
    for (let map = 0; map < 3; map++) {
      const m = createMatch(
        mode,
        map,
        roster(6).map((p, i) => ({ ...p, bird: i % 5, bot: true })),
      )
      assert.equal(m.eggs.length, mode === 'eggs' ? 12 : 0)
      while (!m.done && m.time < 301) {
        step(m, {}, dt)
        if (mode === 'eggs' && !m.gold) invariant(m)
        for (const p of m.players) {
          assert.ok(Number.isFinite(p.pos.x + p.pos.y + p.pos.z))
          if (mode !== 'eggs') assert.equal(p.hp, rules.hp)
        }
      }
      assert.ok(m.done && !m.aborted)
      if (mode === 'eggs') assert.ok(m.score[0] + m.score[1] > 0)
      if (mode === 'tag')
        near(
          m.players.reduce((sum, q) => sum + q.stats.itTime, 0),
          rules.tagTime,
        )
    }
})

test('Equivalent routes on opposite teams take the same number of ticks on both flanks', () => {
  // Best one-waypoint trajectories found by a 20×12 grid search using
  // ordinary forward thrust, no dives, attacks, or dash.
  const routes = [
    [
      [-18, 9],
      [18, 9],
    ],
    [
      [-16, 16],
      [22, 20],
    ],
    [
      [-16, 17],
      [16, 17],
    ],
  ]
  function ticks(map: number, home: number, x: number, y: number) {
    const m = createMatch('eggs', map, [{ id: 'p', bird: 0, name: 'P', team: home < 2 ? 0 : 1 }])
    const w = worlds[map],
      p = m.players[0]
    const start = w.nests[home],
      end = w.nests[3 - home]
    p.pos = { ...start }
    const mid = { x, y, z: 0 }
    for (let i = 0; i < 420; i++) {
      const to = p.pos.z * start.z > 2 ? mid : end
      const dx = to.x - p.pos.x,
        dz = to.z - p.pos.z,
        dy = to.y - p.pos.y
      const input = {
        ...neutral(),
        yaw: Math.atan2(dx, -dz),
        pitch: Math.atan2(dy, Math.hypot(dx, dz)),
        forward: 1,
      }
      step(m, { p: input }, dt)
      if (p.egg !== null) return i + 1
    }
    assert.fail('Nest out of reach')
  }
  routes.forEach((lanes, map) =>
    lanes.forEach(([x, y], lane) => {
      const a = ticks(map, lane, x, y)
      assert.equal(a, ticks(map, lane + 2, -x, y))
    }),
  )
})
test('At most one delivery per bird per tick, including two overlapping loose eggs at a nest', () => {
  const m = start()
  moveEgg(m, 6, 'air', m.players[0].pos)
  moveEgg(m, 7, 'air', m.players[0].pos)
  fly(m)
  assert.deepEqual(m.score, [1, 0])
  invariant(m)
})

test('Default launch from each mill nest clears the arch even without steering', () => {
  const m = start()
  step(m, {}, 6)
  for (const p of m.players) assert.ok(p.team === 0 ? p.pos.z < -3 : p.pos.z > 3)
})
