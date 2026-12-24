import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { io, type Socket } from 'socket.io-client'
import { matchmaking, neutral, progression, rules } from '../src/game'
import {
  member,
  newProfile,
  type Online,
  type Profile,
  type Queue,
  type Result,
  type State,
  type Vote,
} from '../src/net'
import { createMatch } from '../src/sim'
import { Matchmaker } from '../server/matchmaker'
import { Profiles } from '../server/profiles'
import { createArena } from '../server/arena'

test('one vote per player, departing votes removed and next odd player promoted', () => {
  const q = new Matchmaker()
  for (const id of ['a', 'b', 'c', 'd', 'e']) q.join(id, 'eggs', 0)
  assert.equal(q.view('e', 0)?.count, 5)
  const t = matchmaking.gather
  q.advance(t)
  assert.deepEqual(q.view('e', t), { mode: 'eggs', count: 1, seconds: null })
  q.vote('a', 1)
  q.vote('a', 2)
  q.vote('b', 2)
  q.vote('c', 1)
  q.vote('d', 2)
  q.vote('d', 999)
  assert.deepEqual((q.view('a', t) as Vote).votes, [0, 1, 3])
  q.leave('b', t + 1)
  assert.deepEqual((q.view('e', t + 1) as Vote).votes, [0, 1, 2])
  assert.deepEqual(q.advance(t + matchmaking.vote), [
    { mode: 'eggs', map: 2, ids: ['a', 'c', 'd', 'e'] },
  ])
  assert.equal(q.has('a'), false)
})

test('full line votes immediately; unequal teams return to search without a substitute', () => {
  const q = new Matchmaker()
  for (let i = 0; i < 8; i++) q.join(String(i), 'eggs', 0)
  assert.ok('votes' in q.view('0', 0)!)
  q.leave('4', 1)
  assert.deepEqual(q.view('0', 1), { mode: 'eggs', count: 7, seconds: 10 })
  q.join('new', 'eggs', 2)
  const [start] = q.advance(2 + matchmaking.vote)
  assert.deepEqual(start.ids, ['0', '1', '2', '3', '5', '6', '7', 'new'])
  assert.ok([0, 1, 2].includes(start.map))
})

test('SQLite receipts survive restart, cap XP, do not duplicate gifts or points', (t) => {
  const dir = mkdtempSync('.test-birds-')
  const file = join(dir, 'test.sqlite')
  let db = new Profiles(file, () => 0.9)
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true })
  })
  const m = createMatch('eggs', 0, [member(newProfile('first')), member(newProfile('second'), 1)])
  m.players[0].stats.deliveries = 6
  m.winners = ['first']
  assert.equal(db.settle('A', m).size, 0)
  m.done = true
  m.aborted = true
  assert.equal(db.settle('A', m).size, 0)
  m.aborted = false
  const receipt = db.settle('A', m)
  assert.equal(db.get('first').xp[0], 40)
  assert.equal(db.get('second').rank, 0)
  assert.equal(db.get('second').xp[0], 25)
  assert.equal(db.change('first', { bird: 1 }), undefined)
  assert.equal(db.change('first', { name: '<b>test</b>' }), undefined)
  assert.equal(db.change('first', { claim: 30, bird: 2 }), undefined)
  assert.equal(db.change('first', { perk: 'lift', slot: 0 }), undefined)
  assert.equal(db.change('first', { buy: 5 }), undefined)
  db.close()
  db = new Profiles(file, () => 0)
  assert.deepEqual(db.settle('A', m), receipt)
  const p = db.get('first')
  assert.deepEqual(
    [p.games, p.rank, p.fame, p.gifts.length, p.coins],
    [1, 20, 15, 1, progression.giftCoins],
  )
  assert.deepEqual(p.items, [0])
  db.settle('B', m)
  assert.ok(db.change('first', { claim: 30, bird: 2 }))
  assert.equal(db.change('first', { claim: 30, bird: 3 }), undefined)
  for (const id of ['C', 'D', 'E']) db.settle(id, m)
  assert.deepEqual(db.get('first').gifts, [
    { game: 1, coins: 40 },
    { game: 4, bird: 1 },
  ])
  assert.ok(db.change('first', { perk: 'brake', slot: 0 }))
  assert.equal(db.change('first', { perk: 'lift', slot: 1 }), undefined)
  assert.equal(member(db.get('first')).brake, progression.perkBonus)
  assert.ok(db.change('first', { bird: 2 }))
  assert.ok(db.change('first', { equip: 0 }))
  db.close()
  db = new Profiles(file)
  assert.deepEqual(db.get('first').birds, [0, 2, 1])
  assert.equal(db.get('first').bird, 2)
  assert.deepEqual(db.get('first').equipped, [0])
  assert.equal(db.get('first').perks[0][0], 'brake')
})

function event<T>(socket: Socket, name: string, accept: (payload: T) => boolean = () => true) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout waiting for ' + name)), 10000)
    function check(payload: T) {
      if (!accept(payload)) return
      clearTimeout(timer)
      socket.off(name, check)
      resolve(payload)
    }
    socket.on(name, check)
  })
}

test('two socket clients, duplicated tab, synced voting, two rounds and disconnect', async (t) => {
  const http = createServer()
  let now = 0
  const arena = createArena(http, ':memory:', () => now)
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve))
  const addr = http.address()
  assert.ok(addr && typeof addr !== 'string')
  const url = 'http://127.0.0.1:' + addr.port
  const sockets: Socket[] = []
  t.after(async () => {
    sockets.forEach((s) => s.disconnect())
    await arena.close()
  })
  const connect = (token = randomBytes(24).toString('hex')) => {
    const s = io(url, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    })
    sockets.push(s)
    return s
  }
  const token = randomBytes(24).toString('hex')
  const a = connect(token)
  const first = await event<Profile>(a, 'profile')
  const b = connect()
  const [onlineA, onlineB] = await Promise.all(
    [a, b].map((s) => event<Online>(s, 'online', (p) => p.lobby === 2)),
  )
  assert.deepEqual(onlineA, onlineB)
  const twin = connect(token)
  const [copy, count] = await Promise.all([
    event<Profile>(twin, 'profile'),
    event<Online>(twin, 'online'),
  ])
  assert.equal(copy.id, first.id)
  assert.equal(count.lobby, 2)
  twin.disconnect()

  const both = [a, b]
  const advance = (dt: number) => {
    now += dt
    arena.tick()
  }
  const begin = async (rematch: boolean, map = 1) => {
    const wait = Promise.all(both.map((s) => event<Queue>(s, 'queue', (p) => p.count === 2)))
    for (const s of both) rematch ? s.emit('rematch') : s.emit('join', 'eggs')
    await wait
    const voting = Promise.all(both.map((s) => event<Vote>(s, 'vote')))
    advance(matchmaking.gather)
    await voting
    const voted = Promise.all(both.map((s) => event<Vote>(s, 'vote', (p) => p.votes[map] === 2)))
    for (const s of both) s.emit('vote', map)
    await voted
    const start = Promise.all(both.map((s) => event<Online>(s, 'online', (p) => p.match === 2)))
    advance(matchmaking.vote)
    await start
    const states = Promise.all(both.map((s) => event<State>(s, 'state', (p) => p.countdown === 0)))
    advance(matchmaking.countdown + 0.1)
    const [left, right] = await states
    assert.deepEqual(left, right)
    assert.equal(left.match.map, map)
    return left.match
  }
  for (const rematch of [false, true]) {
    await begin(rematch)
    a.emit('input', { ...neutral(), forward: 1e9, yaw: 1e9, score: [6, 0], hp: 10000 })
    const results = Promise.all(both.map((s) => event<Result>(s, 'result')))
    advance(rules.eggsTime + rules.golden + 1)
    const [left, right] = await results
    assert.deepEqual(left.match, right.match)
    assert.equal(left.match.done, true)
    assert.equal(left.match.aborted, false)
    assert.equal(left.delta.xp >= 25, true)
    assert.equal(Boolean(left.delta.gift), !rematch)
  }
  const third = await begin(true, 0)
  const [pilot, other] = third.players[0].id === first.id ? [a, b] : [b, a]
  pilot.emit('input', { ...neutral(), forward: 1, yaw: Math.atan(0.5) })
  // Wait for the authoritative acceleration, then cross the central arch.
  for (let i = 0; i < 5; i++) {
    const state = event<State>(other, 'state')
    advance(0.05)
    if ((await state).match.players[0].flapping) break
  }
  const carrying = event<State>(other, 'state')
  advance(6.1)
  const { match } = await carrying
  const egg = match.players[0].egg
  assert.notEqual(egg, null)
  const end = event<Result>(other, 'result')
  pilot.disconnect()
  const abort = await end
  assert.equal(abort.match.eggs[egg!].state, 'air')
  assert.equal(abort.match.eggs[egg!].carrier, null)
  assert.equal(abort.match.aborted, true)
  assert.deepEqual(abort.delta, { rank: 0, xp: 0, fame: 0 })
})
