import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { birds, limit, places } from './public/birds.js'
import { validLevel } from './public/progress.js'
import { modeKey } from './public/modes.js'
import { start, step } from './public/world.js'

const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css',
  webp: 'image/webp',
  woff2: 'font/woff2',
  txt: 'text/plain',
}
async function serve(req, res) {
  try {
    let path = new URL(req.url, 'http://localhost').pathname
    if (path === '/') path = '/index.html'
    if (path === '/three.js' || path === '/three.core.min.js') {
      const module = path === '/three.js' ? 'three.module.min.js' : 'three.core.min.js'
      const file = await readFile(new URL('./node_modules/three/build/' + module, import.meta.url))
      res.writeHead(200, { 'Content-Type': types.js })
      res.end(file)
      return
    }
    const type = types[path.split('.').at(-1)]
    if (!/^\/(?:art\/|fonts\/)?[a-zA-Z0-9-]+\.[a-z0-9]+$/.test(path) || !type) throw Error()
    const file = await readFile(new URL('./public' + path, import.meta.url))
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' })
    res.end(file)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
}

function send(client, data) {
  if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(data))
}
function newCode(rooms) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code
  do {
    code = Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join('')
  } while (rooms.has(code))
  return code
}
function lobby(room) {
  const players = room.clients.map((c) => c.player)
  room.clients.forEach((c, i) =>
    send(c, { type: 'lobby', code: room.code, host: i === 0, players, mode: room.mode, id: i }),
  )
}
function reject(c, reason) {
  send(c, { type: 'error', reason })
  c.close()
}
const axis = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0)
function onMessage(client, m, rooms) {
  if (!m || typeof m !== 'object') return
  let room = client.room
  if (!room) {
    if (
      m.type !== 'join' ||
      !Number.isInteger(m.bird) ||
      !birds[m.bird] ||
      !Number.isInteger(m.place) ||
      !places[m.place] ||
      typeof m.code !== 'string'
    )
      return reject(client, 'Проверь данные входа.')
    if (!m.code) {
      if (rooms.size >= 100) return reject(client, 'Сервер заполнен. Попробуй позже.')
      room = { code: newCode(rooms), mode: modeKey(m.mode), clients: [], inputs: [], world: null }
      rooms.set(room.code, room)
    } else room = rooms.get(m.code)
    if (!room) return reject(client, 'Комната не найдена. Проверь код и адрес игры.')
    if (room.world) return reject(client, 'Бой уже начался. Дождись следующего матча.')
    if (room.clients.length >= limit) return reject(client, 'В комнате уже 20 игроков.')
    client.room = room
    client.player = { bird: m.bird, place: m.place, powerLevel: validLevel(m.powerLevel) }
    room.clients.push(client)
    lobby(room)
    return
  }
  if (m.type === 'go' && !room.world && room.clients[0] === client) {
    room.world = start(
      room.clients.map((c) => c.player),
      Math.random,
      room.mode,
    )
    room.clients.forEach((c, id) => {
      c.slot = id
      send(c, { type: 'start', id, mode: room.mode })
    })
  }
  if (m.type === 'input' && room.world && !room.world.end) {
    const i = client.slot
    room.inputs[i] = {
      x: axis(m.x),
      y: axis(m.y),
      ax: axis(m.ax),
      high: m.high === true,
      walk: m.walk === true,
      flightLevel: Number.isInteger(m.flightLevel) ? m.flightLevel : undefined,
      pitch: Number.isFinite(m.pitch) ? Math.max(-1.22, Math.min(1.22, m.pitch)) : undefined,
      ay: axis(m.ay),
      shoot: m.shoot === true,
      tap: m.tap === true || !!room.inputs[i]?.tap,
      tx: m.tap ? axis(m.tx) : room.inputs[i]?.tx,
      ty: m.tap ? axis(m.ty) : room.inputs[i]?.ty,
      power: m.power === true || !!room.inputs[i]?.power,
    }
    client.lastInput = Date.now()
  }
}

// Only the server simulates the match. Do not send bot decisions or collision geometry.
function snapshot(world) {
  const round = (v) => Math.round(v * 10) / 10
  const units = world.units.map((p) => ({
    id: p.id,
    bird: p.bird,
    bot: p.bot,
    team: p.team,
    respawn: p.respawn,
    swimming: p.swimming,
    zoneTime: p.zoneTime,
    x: round(p.x),
    y: round(p.y),
    vx: round(p.vx || 0),
    vy: round(p.vy || 0),
    hp: Math.ceil(p.hp),
    maxHp: p.maxHp,
    powerLevel: p.powerLevel,
    angle: round(p.angle),
    lift: p.lift,
    landing: p.landing,
    bearing: p.bearing,
    travel: round(p.travel),
    motion: p.motion,
    pitch: round(p.pitch),
    cd: round(p.cd),
    kills: p.kills,
    rank: p.rank,
    killer: p.killer,
    level: p.level,
    flash: p.flash > 0,
    shield: p.shield > 0,
    life: p.life > 0,
    tiny: p.tiny > 0,
    mark: p.mark > 0,
    stun: p.stun > 0,
    slow: p.slow > 0,
    root: p.root > 0,
    rapid: p.rapid > 0,
    haste: p.haste > 0,
  }))
  const shots = world.shots
    .filter((q) => !(q.delay > 0))
    .map((q) => ({
      x: round(q.x),
      y: round(q.y),
      id: q.id,
      owner: q.owner,
      h: round(q.h),
      a: round(q.a),
      style: q.style,
      kind: q.kind,
      vy: q.vy,
      speed: q.speed,
      width: q.width,
    }))
  return JSON.stringify({ ...world, units, shots })
}
export function gameServer() {
  const server = createServer(serve)
  const wss = new WebSocketServer({ server, path: '/play', maxPayload: 1024 })
  const rooms = new Map()
  wss.on('connection', (client) => {
    client.alive = true
    client.count = 0
    client.on('pong', () => (client.alive = true))
    client.on('error', () => client.terminate())
    client.on('message', (data) => {
      if (++client.count > 120) return
      let m
      try {
        m = JSON.parse(data.toString())
      } catch {
        return reject(client, 'Неизвестный формат.')
      }
      onMessage(client, m, rooms)
    })
    client.on('close', () => {
      const room = client.room
      if (!room) return
      room.clients = room.clients.filter((c) => c !== client)
      if (!room.clients.length) rooms.delete(room.code)
      else if (room.world) room.world.units[client.slot].bot = true
      else lobby(room)
    })
  })
  let frame = 0
  const timer = setInterval(() => {
    frame++
    if (frame % 30 === 0)
      for (const c of wss.clients) {
        c.count = 0
        if (frame % 600 === 0) {
          if (!c.alive || !c.room) {
            c.terminate()
            continue
          }
          c.alive = false
          c.ping()
        }
      }
    for (const room of rooms.values()) {
      const w = room.world
      if (!w || w.end) continue
      for (const c of room.clients) {
        if (Date.now() - c.lastInput > 650) {
          // A lost connection stops movement while retaining the last safe altitude.
          room.inputs[c.slot] = { flightLevel: room.inputs[c.slot]?.flightLevel }
        }
      }
      step(w, room.inputs)
      if (frame % 2 === 0 || w.end) {
        const payload = snapshot(w)
        for (const c of room.clients) {
          if (c.readyState === 1 && (c.bufferedAmount < 150000 || w.end)) c.send(payload)
        }
        w.fx.length = 0
      }
    }
  }, 1000 / 30)
  timer.unref()
  server.on('close', () => {
    clearInterval(timer)
    wss.close()
  })
  return server
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000
  gameServer().listen(port, '0.0.0.0', () => {
    console.log('Bird Game · http://localhost:' + port)
    for (const net of Object.values(networkInterfaces()).flat()) {
      if (net.family === 'IPv4' && !net.internal)
        console.log(`В одной сети Wi-Fi · http://${net.address}:${port}`)
    }
  })
}
