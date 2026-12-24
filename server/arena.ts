import { createHash, randomUUID } from 'node:crypto'
import type { Server as HTTP } from 'node:http'
import { Server } from 'socket.io'
import {
  flight,
  matchmaking as cfg,
  modeNames,
  neutral,
  type Mode,
  type Input,
  type Match,
} from '../src/game'
import {
  member,
  type ClientEvents,
  type ServerEvents,
  type Online,
  type Profile,
  type Result,
} from '../src/net'
import { createMatch, step, leave } from '../src/sim'
import { Matchmaker, type Start } from './matchmaker'
import { Profiles } from './profiles'

interface Room {
  id: string
  start: number
  ticks: number
  inputs: Record<string, Input>
  match: Match
}
interface Session {
  profile: Profile
  sockets: number
  room?: Room
  result?: Result
  training: boolean
  previousIt?: string
  lastView?: string
}

const stepSize = 1 / 60
const clock = () => performance.now() / 1000
const clamp = (x: number, n = 1) => Math.max(-n, Math.min(n, x))

// Retain the latest axes and latch edge-triggered actions until the next tick.
function controls(current: Input, input: Input) {
  if (!input || ![input.yaw, input.pitch, input.forward, input.side].every(Number.isFinite)) return
  current.yaw = input.yaw % (2 * Math.PI)
  current.pitch = clamp(input.pitch, flight.maxPitch)
  current.forward = clamp(input.forward)
  current.side = clamp(input.side)
  current.up = input.up === true
  current.dive = input.dive === true
  current.dash ||= input.dash === true
  current.attack ||= input.attack === true
}

export function createArena(http: HTTP, path: string, manualClock?: () => number) {
  const io = new Server<ClientEvents, ServerEvents>(http, { maxHttpBufferSize: 8192 })
  const db = new Profiles(path)
  const sessions = new Map<string, Session>()
  const rooms = new Set<Room>()
  const queue = new Matchmaker()
  const now = manualClock ?? clock

  function presence() {
    const data: Online = { lobby: 0, queue: 0, match: 0, birds: [] }
    for (const [id, s] of sessions) {
      if (s.room || s.training) data.match++
      else if (queue.has(id)) data.queue++
      else {
        data.lobby++
        if (data.birds.length < 8) data.birds.push(member(s.profile))
      }
    }
    io.emit('online', data)
  }

  function publishQueues() {
    for (const [id, s] of sessions) {
      const view = queue.view(id, now())
      const json = JSON.stringify(view)
      if (!view || s.lastView === json) continue
      s.lastView = json
      if ('votes' in view) io.to(id).emit('vote', view)
      else io.to(id).emit('queue', view)
    }
  }

  function start({ mode, map, ids }: Start) {
    const group = ids.map((id) => sessions.get(id)!)
    const roster = group.map((s, i) => member(s.profile, i % 2))
    const previous = group.find((s) => s.previousIt && ids.includes(s.previousIt))?.previousIt
    const match = createMatch(mode, map, roster, mode === 'tag' ? previous : undefined)
    const room: Room = { id: randomUUID(), start: now() + cfg.countdown, match, inputs: {}, ticks: 0 }
    rooms.add(room)
    for (const [i, s] of group.entries()) {
      s.room = room
      s.lastView = undefined
      if (mode === 'tag') s.previousIt = match.it
      const p = match.players[i]
      room.inputs[p.id] = { ...neutral(), yaw: p.yaw }
    }
    presence()
  }

  function finish(room: Room) {
    const { match } = room
    const rewards = db.settle(room.id, match)
    rooms.delete(room)
    for (const { id } of match.players) {
      const s = sessions.get(id)
      if (s?.room !== room) continue
      s.room = undefined
      s.profile = db.get(id)
      const delta = rewards.get(id) ?? { xp: 0, rank: 0, fame: 0 }
      s.result = { match, delta }
      io.to(id).emit('profile', s.profile)
      io.to(id).emit('result', s.result)
    }
    presence()
  }

  function exit(id: string, s: Session) {
    queue.leave(id, now())
    s.training = false
    s.lastView = undefined
    s.result = undefined
    if (s.room) {
      const room = s.room
      s.room = undefined
      delete room.inputs[id]
      const { match, start } = room
      leave(match, id)
      // The flyover is still pre-game. Re-form an even roster before the
      // controls unlock instead of starting one side at a disadvantage.
      if (now() < start && (match.done || match.mode === 'eggs')) {
        rooms.delete(room)
        const remaining = match.players.map((p) => p.id)
        for (const other of remaining) sessions.get(other)!.room = undefined
        queue.restore(match.mode, remaining, now())
      } else if (match.done) finish(room)
    }
    presence()
    publishQueues()
  }

  let nextSend = 0
  function tick() {
    const time = now()
    for (const group of queue.advance(time)) start(group)
    const send = time >= nextSend
    if (send) {
      nextSend = time + 1 / 24
      publishQueues()
    }
    for (const room of rooms) {
      const { match, inputs } = room
      const elapsed = time - room.start
      while (!match.done && (room.ticks + 1) * stepSize <= elapsed) {
        step(match, inputs, stepSize)
        room.ticks++
        for (const i of Object.values(inputs)) i.dash = i.attack = false
      }
      if (match.done) finish(room)
      else if (send) {
        io.to(Object.keys(inputs)).volatile.emit('state', { match, countdown: Math.max(0, -elapsed) })
      }
    }
  }

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token
    if (typeof token !== 'string' || !/^[a-f0-9]{48}$/i.test(token))
      return next(new Error('Неверный ключ профиля'))
    socket.data.id = createHash('sha256').update(token).digest('hex').slice(0, 32)
    next()
  })
  io.on('connection', (socket) => {
    const id: string = socket.data.id
    const s: Session = sessions.get(id) ?? { profile: db.get(id), sockets: 0, training: false }
    sessions.set(id, s)
    s.sockets++
    socket.join(id)
    socket.emit('profile', s.profile)
    if (s.result) socket.emit('result', s.result)
    if (s.room)
      socket.emit('state', { match: s.room.match, countdown: Math.max(0, s.room.start - now()) })
    s.lastView = undefined
    presence()
    publishQueues()

    function join(mode: Mode) {
      if (typeof mode !== 'string' || !Object.hasOwn(modeNames, mode) || s.room || queue.has(id)) return
      s.training = false
      s.result = undefined
      queue.join(id, mode, now())
      presence()
      publishQueues()
    }
    socket.on('join', join)
    socket.on('rematch', () => {
      if (s.result) join(s.result.match.mode)
    })
    socket.on('vote', (map) => {
      queue.vote(id, map)
      publishQueues()
    })
    socket.on('input', (input) => {
      if (s.room && now() >= s.room.start) controls(s.room.inputs[id], input)
    })
    socket.on('leave', () => {
      exit(id, s)
      io.to(id).emit('lobby')
    })
    socket.on('train', (active) => {
      if (s.room || queue.has(id) || typeof active !== 'boolean' || active === s.training) return
      s.result = undefined
      s.training = active
      presence()
    })
    socket.on('change', (change) => {
      if (s.room || queue.has(id) || s.training) return
      const profile = db.change(id, change)
      if (!profile) {
        socket.emit('notice', 'Выбор недоступен')
        return
      }
      s.profile = profile
      io.to(id).emit('profile', profile)
      presence()
    })
    socket.on('disconnect', () => {
      if (--s.sockets) return
      sessions.delete(id)
      exit(id, s)
    })
  })

  const timer = manualClock ? undefined : setInterval(tick, 1000 / 60)
  return {
    tick,
    async close() {
      clearInterval(timer)
      await io.close()
      db.close()
    },
  }
}
