import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import WebSocket from 'ws'
import { gameServer } from '../server.js'

async function roomTest(t) {
  const server = gameServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'ws://127.0.0.1:' + server.address().port + '/play'
  const clients = []
  t.after(() => {
    for (const socket of clients) socket.terminate()
    server.close()
  })
  return async (code = '', bird = 0, place = 0, mode) => {
    const socket = new WebSocket(url)
    clients.push(socket)
    const inbox = []
    socket.on('message', (buf) => inbox.push(JSON.parse(buf.toString())))
    socket.sendJSON = (data) => socket.send(JSON.stringify(data))
    socket.receive = async (pred) => {
      while (!inbox.some(pred)) await once(socket, 'message')
      return inbox.splice(0, inbox.findIndex(pred) + 1).at(-1)
    }
    await once(socket, 'open')
    socket.sendJSON({ type: 'join', bird, place, code, mode })
    return socket
  }
}
test('A 20-player room rejects player 21 and starts without bots', { timeout: 8000 }, async (t) => {
  const join = await roomTest(t)
  const host = await join()
  const { code } = await host.receive((m) => m.type === 'lobby')
  const rest = await Promise.all(Array.from({ length: 19 }, (_, i) => join(code, i + 1, i % 4)))
  await host.receive((m) => m.players?.length === 20)
  const extra = await join(code)
  assert.match((await extra.receive((m) => m.type === 'error')).reason, /20/)
  host.sendJSON({ type: 'go' })
  const start = await Promise.all([host, ...rest].map((c) => c.receive((m) => m.type === 'start')))
  assert.equal(new Set(start.map((m) => m.id)).size, 20)
  const w = await host.receive((m) => m.units)
  assert.equal(w.units.length, 20)
  assert(w.units.every((p) => !p.bot))
})
test('Invite, leader-only start, invalid join, shared match and takeover', { timeout: 8000 }, async (t) => {
  const join = await roomTest(t)
  const host = await join()
  const { code } = await host.receive((m) => m.type === 'lobby')
  const invalid = await join(code, 500)
  assert.equal((await invalid.receive(() => true)).type, 'error')
  const guest = await join(code, 1, 1)
  guest.sendJSON({ type: 'go' })
  const third = await join(code, 2, 2)
  await third.receive((m) => m.players?.length === 3)
  third.close()
  await host.receive((m) => m.players?.length === 3)
  await host.receive((m) => m.players?.length === 2)
  host.sendJSON({ type: 'go' })
  const w = await host.receive((m) => m.units)
  assert.deepEqual((await guest.receive((m) => m.units)).units, w.units)
  assert.equal(w.units.filter((u) => u.bot).length, 18)
  const late = await join(code)
  assert.equal((await late.receive(() => true)).type, 'error')
  host.close()
  const more = await guest.receive((m) => m.units?.[0].bot)
  assert.equal(more.units.filter((u) => u.bot).length, 19)
})

test(
  'The server sends altitude and vertical shot velocity to another player',
  { timeout: 10000 },
  async (t) => {
    const join = await roomTest(t)
    const host = await join()
    const { code } = await host.receive((m) => m.type === 'lobby')
    const guest = await join(code, 2, 1)
    await host.receive((m) => m.players?.length === 2)
    host.sendJSON({ type: 'go' })
    await guest.receive((m) => m.time > -0.32)
    host.sendJSON({ type: 'input', ax: 1, ay: 0, pitch: 0.4, high: true, shoot: true })
    const state = await guest.receive((m) => m.shots?.some((q) => q.owner === 0))
    const shot = state.shots.find((q) => q.owner === 0)
    assert.equal(shot.kind, 0)
    assert(shot.h > 0 && shot.vy > 0)
    assert(state.units[0].lift > 0)
    assert.equal(state.units[0].pitch, 0.4)
    const walk = { type: 'input', walk: true, x: 1 }
    host.sendJSON(walk)
    const timer = setInterval(() => host.sendJSON(walk), 170)
    t.after(() => clearInterval(timer))
    const landed = await guest.receive((m) => m.units?.[0].landing === 1)
    assert(landed.units[0].motion > 0 && landed.units[0].travel > 0)
    assert.equal(landed.units[0].maxHp, 110)
  },
)

test(
  'The host chooses each team mode. Both peers see the same scores, player teams and goals',
  { timeout: 8000 },
  async (t) => {
    const join = await roomTest(t)
    for (const mode of ['flocks', 'control']) {
      const host = await join('', 1, 0, mode)
      const lobby = await host.receive((m) => m.type === 'lobby')
      assert.equal(lobby.mode, mode)
      const guest = await join(lobby.code, 6, 2, 'royale')
      const waiting = await guest.receive((m) => m.type === 'lobby')
      assert.equal(waiting.mode, mode)
      assert.equal(waiting.id, 1)
      host.sendJSON({ type: 'go' })
      for (const c of [host, guest]) {
        assert.equal((await c.receive((m) => m.type === 'start')).mode, mode)
        const state = await c.receive((m) => m.units)
        assert.equal(state.mode, mode)
        assert.deepEqual(state.score, [0, 0])
        assert.equal(state.units.filter((u) => u.team === 0).length, 10)
        assert.equal(state.units.filter((u) => u.team === 1).length, 10)
        assert.equal(state.units[0].respawn, 0)
        assert.equal(state.units[1].swimming, false)
      }
      host.close()
      guest.close()
    }
  },
)

test(
  'A guest sees the exact intermediate height selected by the host and a stable hover after release',
  { timeout: 8500 },
  async (t) => {
    const join = await roomTest(t)
    const host = await join()
    const { code } = await host.receive((m) => m.type === 'lobby')
    const guest = await join(code, 2, 1)
    await host.receive((m) => m.players?.length === 2)
    host.sendJSON({ type: 'go' })
    await guest.receive((m) => m.type === 'start')
    host.sendJSON({ type: 'input', flightLevel: 7 })
    const first = await guest.receive((m) => m.units?.[0].lift === 0.5)
    const held = await guest.receive((m) => m.time > first.time + 0.8)
    assert.equal(held.units[0].lift, 0.5)
    host.sendJSON({ type: 'input', flightLevel: 2 })
    const low = await guest.receive((m) => m.units?.[0].landing === 0.5)
    assert.equal(low.units[0].lift, 0)
    assert.equal(low.units[0].swimming, false)
    const still = await guest.receive((m) => m.time > low.time + 0.5)
    assert.equal(still.units[0].landing, 0.5)
  },
)
