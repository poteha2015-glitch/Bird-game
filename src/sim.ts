import {
  birds,
  neutral,
  rules,
  flight,
  type Egg,
  type Match,
  type Mode,
  type Member,
  type Player,
  type Input,
} from './game'
import { think } from './bots'
import { worlds, type V as Vec } from './world'
// Fixed-step simulation. Coordinates are in metres, all timers in seconds.
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(x, lo))
const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z })
const add = (a: Vec, b: Vec, t = 1) => vec(a.x + t * b.x, a.y + t * b.y, a.z + t * b.z)
const scale = (a: Vec, t: number) => vec(a.x * t, a.y * t, a.z * t)
const diff = (a: Vec, b: Vec) => add(a, b, -1)
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
const length = (a: Vec) => Math.hypot(a.x, a.y, a.z)
const unit = (a: Vec) => scale(a, 1 / (length(a) || 1))
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const lerp = (a: Vec, b: Vec, t: number) => add(a, diff(b, a), t)
const decay = (x: number, dt: number) => (x > dt + 1e-8 ? x - dt : 0)
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n))

// First contact between two moving spheres, as a fraction of this tick.
// Use their relative segment rather than the distance at either endpoint.
function contact(a: Vec, b: Vec, c: Vec, d: Vec, radius: number) {
  const offset = diff(a, c)
  const sq = dot(offset, offset) - radius * radius
  if (sq <= 0) return 0
  const delta = diff(diff(b, d), offset)
  const towards = -dot(offset, delta)
  if (towards <= 0) return Infinity
  const speedSq = dot(delta, delta)
  const discriminant = towards * towards - sq * speedSq
  if (discriminant < 0) return Infinity
  const time = sq / (towards + Math.sqrt(discriminant))
  return time > 1 ? Infinity : time
}

const axes = ['x', 'y', 'z'] as const
type Axis = (typeof axes)[number]
type Wall = { t: number; axis: Axis; sign: number }

// Segment/slab test against every expanded box. Thin obstacles remain solid
// even when a dash crosses them in a single frame.
function sweep(map: number, a: Vec, b: Vec, r: number) {
  const d = diff(b, a)
  const hit: Wall = { t: 1, axis: 'y', sign: 1 }
  const x0 = Math.min(a.x, b.x) - r,
    x1 = Math.max(a.x, b.x) + r
  const y0 = Math.min(a.y, b.y) - r,
    y1 = Math.max(a.y, b.y) + r
  const z0 = Math.min(a.z, b.z) - r,
    z1 = Math.max(a.z, b.z) + r
  box: for (const { min, max } of worlds[map].boxes) {
    if (x1 < min.x || x0 > max.x || z1 < min.z || z0 > max.z || y1 < min.y || y0 > max.y) continue
    let entry = -Infinity,
      exit = hit.t,
      face: Axis = 'y'
    for (const k of axes) {
      const lo = min[k] - r - a[k],
        hi = max[k] + r - a[k]
      if (Math.abs(d[k]) < 1e-10) {
        if (lo >= 0 || hi <= 0) continue box
        continue
      }
      const near = (d[k] > 0 ? lo : hi) / d[k],
        far = (d[k] > 0 ? hi : lo) / d[k]
      if (near > entry) {
        entry = near
        face = k
      }
      exit = Math.min(exit, far)
      if (entry >= exit || exit <= 0) continue box
    }
    if (entry >= -1e-8 && entry < hit.t) {
      hit.t = Math.max(0, entry)
      hit.axis = face
      hit.sign = d[face] > 0 ? -1 : 1
    }
  }
  return hit
}
export function trace(map: number, a: Vec, b: Vec, radius = 0) {
  return sweep(map, a, b, radius).t
}
export function visible(map: number, a: Vec, b: Vec) {
  return trace(map, a, b) === 1
}

function heading(yaw: number, pitch: number) {
  return vec(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
}
function aimPitch(p: Player) {
  return p.diving ? Math.min(flight.divePitch, p.pitch) : p.pitch
}
function steer(dir: Vec, toward: Vec, maxAngle: number) {
  const theta = Math.acos(clamp(dot(dir, toward), -1, 1))
  if (theta <= maxAngle) return toward
  // Spherical interpolation, preserving both the angle limit and strike range.
  return unit(add(scale(dir, Math.sin(theta - maxAngle)), toward, Math.sin(maxAngle)))
}

const sample = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)]
function emit(m: Match, type: string, id = '', other?: string, pos?: Vec, home?: number) {
  m.events.push({ time: m.time, type, id, other, pos: pos ? { ...pos } : undefined, home })
}
function egg(m: Match, id: number, home: number): Egg {
  const w = worlds[m.map]
  return {
    id,
    home,
    pos: { ...(home === -1 ? w.gold : w.nests[home]) },
    vel: vec(),
    state: 'home',
    carrier: null,
    rest: 0,
    delay: 0,
  }
}
function spawn(p: Member, pos: Vec, yaw: number): Player {
  return {
    ...p,
    pos: { ...pos },
    vel: vec(),
    yaw,
    pitch: 0,
    bank: 0,
    hp: rules.hp,
    dashCD: 0,
    attackCD: 0,
    respawn: 0,
    shield: 0,
    egg: null,
    diving: false,
    flapping: false,
    braking: false,
    sitting: false,
    found: false,
    landed: false,
    dashing: 0,
    winding: 0,
    attacking: 0,
    boost: 0,
    hover: flight.hoverTime,
    strike: 0,
    locked: undefined,
    stats: {
      steals: 0,
      saves: 0,
      returns: 0,
      deliveries: 0,
      kills: 0,
      hits: 0,
      tags: 0,
      found: 0,
      itTime: 0,
    },
  }
}
// The launch path at the mill points through the arch, away from the piers.
function initialHeading(map: number, pos: Vec) {
  return map === 0 ? Math.atan2(-pos.x, pos.z) : pos.z > 0 ? 0 : Math.PI
}
export function createMatch(mode: Mode, map: number, roster: Member[], previousIt?: string): Match {
  const { nests } = worlds[map]
  const counts = [0, 0]
  const players = roster.map((p, i) => {
    const lane = mode === 'eggs' ? counts[p.team]++ : Math.floor(i / 2)
    const side = mode === 'eggs' ? p.team : i % 2
    const base = nests[2 * side + (lane % 2)]
    const pos = add(base, vec(0, 0, (side === 0 ? -1 : 1) * Math.floor(lane / 2) * 3))
    return spawn(p, pos, initialHeading(map, pos))
  })
  const options = players.filter((p) => p.id !== previousIt)
  const it = mode === 'eggs' ? '' : sample(options.length ? options : players).id
  const left =
    mode === 'eggs' ? rules.eggsTime : mode === 'tag' ? rules.tagTime : rules.hideTime + rules.seekTime
  const m: Match = {
    mode,
    map,
    players,
    eggs: [],
    score: [0, 0],
    gold: false,
    time: 0,
    left,
    it,
    events: [],
    done: false,
    winners: [],
    aborted: false,
  }
  if (mode === 'eggs') {
    for (let i = 0; i < nests.length * rules.eggs; i++)
      m.eggs.push(egg(m, i, Math.floor(i / rules.eggs)))
  }
  return m
}

function respawn(m: Match, p: Player) {
  const enemies = m.players.filter((q) => q.team !== p.team && !q.respawn)
  const safe = (n: Vec) => Math.min(...enemies.map((q) => distance(q.pos, n)))
  const [a, b] = worlds[m.map].nests.slice(2 * p.team, 2 * p.team + 2)
  const home = safe(b) > safe(a) ? b : a
  Object.assign(p, spawn(p, home, initialHeading(m.map, home)), { stats: p.stats, shield: rules.shield })
  emit(m, 'respawn', p.id, undefined, p.pos)
}
export function target(m: Match, p: Player) {
  if (m.mode !== 'eggs' || p.respawn) return undefined
  const facing = heading(p.yaw, aimPitch(p))
  let score = Math.cos((rules.assistAngle * Math.PI) / 180),
    nearest = Infinity,
    best: Player | undefined
  for (const q of m.players) {
    if (q.team === p.team || q.respawn || q.shield) continue
    const delta = diff(q.pos, p.pos),
      d = length(delta)
    const cosine = dot(facing, delta) / (d || 1)
    if (
      d > rules.assistRange ||
      cosine < score ||
      (cosine === score && d >= nearest) ||
      !visible(m.map, p.pos, q.pos)
    )
      continue
    nearest = d
    score = cosine
    best = q
  }
  return best
}

// For ordinary flight, remove the normal velocity after contact and continue
// along the wall. A dash or attack stops immediately, even at a glancing angle.
function move(m: Match, p: Player, dt: number, burst: boolean) {
  const w = worlds[m.map],
    r = flight.radius
  let remaining = dt,
    blocked = false
  p.landed = false
  for (let i = 0; i < 3 && remaining > 1e-8; i++) {
    const end = add(p.pos, p.vel, remaining)
    const wall = sweep(m.map, p.pos, end, r)
    if (wall.t === 1) {
      p.pos = end
      break
    }
    blocked = true
    p.pos = lerp(p.pos, end, wall.t)
    p.pos[wall.axis] += wall.sign * 0.00001
    if (wall.axis === 'y' && wall.sign > 0) p.landed = true
    if (burst) {
      p.vel = vec()
      break
    }
    p.vel[wall.axis] = 0
    remaining *= 1 - wall.t
  }
  const clipped = vec(
    clamp(p.pos.x, -w.limit, w.limit),
    clamp(p.pos.y, w.water + 0.65, w.height),
    clamp(p.pos.z, -w.limit, w.limit),
  )
  for (const k of axes)
    if (p.pos[k] !== clipped[k]) {
      blocked = true
      p.vel[k] = 0
      p.pos[k] = clipped[k]
    }
  return blocked
}
function fly(m: Match, p: Player, i: Input, dt: number) {
  const b = birds[p.bird],
    w = worlds[m.map]
  const movingSlow = i.forward < -0.5
  p.diving = i.dive
  p.flapping = !i.dive && (i.up || i.forward > 0.35 || i.pitch > 0.25)
  p.braking = !i.dive && movingSlow
  const hover = p.braking && p.bird === 4 && p.hover > 0 && !i.up
  p.hover = hover
    ? decay(p.hover, dt)
    : p.braking
      ? p.hover
      : Math.min(flight.hoverTime, p.hover + dt * 0.5)
  const speedFactor =
    (p.egg === null ? 1 : rules.carry) * (m.mode === 'tag' && p.id === m.it ? flight.tagSpeed : 1)
  const cruise =
    i.forward >= 0
      ? flight.idleSpeed + (b.speed - flight.idleSpeed) * i.forward
      : flight.idleSpeed + (flight.idleSpeed - flight.slowSpeed) * i.forward
  const pitch = aimPitch(p)
  const forward = heading(p.yaw, pitch)
  const lateral = heading(p.yaw + Math.PI / 2, 0)
  const dir = unit(add(forward, lateral, i.side * (movingSlow ? 1.8 : 0.72)))
  const base = (i.dive ? b.dive : hover ? 0 : cruise) * speedFactor
  let desired = scale(dir, base)
  if (!i.dive) {
    // Bleed off dive speed gradually. Pulling up converts it into height.
    const extra = movingSlow ? 0 : p.boost
    if (i.up) {
      desired.y = Math.max(
        desired.y,
        flight.liftSpeed * b.lift * (1 + (p.lift ?? 0)) * speedFactor + extra,
      )
      desired = scale(unit(desired), Math.min(b.speed * speedFactor, length(desired)) + extra)
    } else {
      desired = add(desired, dir, extra)
      if (!p.flapping && !hover) desired.y -= 0.4
    }
    if (
      !hover &&
      w.flows.some(
        (f) => p.pos.y >= f.y - 0.5 && Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < flight.flowRadius,
      )
    )
      desired.y += flight.flowLift
  }
  if (p.pos.y > w.height - 4) desired.y = Math.min(desired.y, (w.height - p.pos.y) * 2 - 1.6)
  const response = p.braking ? 9 * b.brake * (1 + (p.brake ?? 0)) : (i.dive ? 3.5 : 5.8) * b.accel
  p.vel = lerp(p.vel, desired, 1 - Math.exp(-response * dt))
  if (move(m, p, dt, false) || movingSlow) p.boost = 0
  else if (i.dive && p.vel.y < -0.35 * rules.diveSpeed) {
    // Store the excess speed before changing direction. Otherwise smoothing
    // the velocity vector discards this energy during a sharp pull-up.
    p.boost = clamp(length(p.vel) - b.speed * speedFactor, 0, (b.dive - b.speed) * speedFactor)
  }
  if (p.landed && p.braking && !i.up) {
    p.sitting = true
    p.vel = vec()
  }
}

function perch(m: Match, p: Player) {
  if (p.sitting) {
    p.sitting = false
    p.vel.y = 3
    return
  }
  const options = worlds[m.map].perches.filter(
    (a) => distance(a, p.pos) <= flight.perchRange && trace(m.map, p.pos, a, flight.radius) === 1,
  )
  let spot = options.sort((a, b) => distance(a, p.pos) - distance(b, p.pos))[0]
  if (!spot) {
    const end = add(p.pos, vec(0, -flight.perchRange, 0))
    const t = trace(m.map, p.pos, end, flight.radius)
    if (t === 1) return
    spot = lerp(p.pos, end, Math.max(0, t - 0.00001))
  }
  p.sitting = true
  p.pos = { ...spot }
  p.vel = vec()
  p.pitch = p.bank = 0
  p.flapping = p.diving = false
}

function controls(m: Match, p: Player, i: Input, dt: number) {
  p.dashCD = decay(p.dashCD, dt)
  p.attackCD = decay(p.attackCD, dt)
  p.shield = decay(p.shield, dt)
  p.boost = decay(p.boost, dt * flight.energyLoss)
  if (p.respawn) {
    p.respawn = decay(p.respawn, dt)
    if (!p.respawn) respawn(m, p)
    return false
  }
  if (p.found || (m.mode === 'hide' && p.id === m.it && m.time < rules.hideTime)) return false
  if (p.dashing || p.attacking) return true
  if (m.mode === 'hide' && p.id !== m.it && i.attack) {
    perch(m, p)
    if (p.sitting) return false
  }
  if (p.sitting) {
    if (i.up || i.dash || i.forward > 0.4) p.sitting = false
    else return false
  }
  const b = birds[p.bird]
  const turn = angle(i.yaw - p.yaw)
  const maxTurn = flight.yawRate * dt * b.turn
  p.yaw += clamp(turn, -maxTurn, maxTurn)
  const pitchDiff = clamp(i.pitch, -flight.maxPitch, flight.maxPitch) - p.pitch
  p.pitch += clamp(pitchDiff, -flight.pitchRate * dt, flight.pitchRate * dt)
  const lean = clamp(turn * 1.65 + i.side * 0.45, -0.91, 0.91)
  p.bank += (lean - p.bank) * (1 - Math.exp(-7 * dt))

  if (p.winding) {
    p.winding = decay(p.winding, dt)
    if (!p.winding) {
      const lock = target(m, p)
      let dir = heading(p.yaw, aimPitch(p))
      if (lock && lock.id === p.locked)
        dir = steer(dir, unit(diff(lock.pos, p.pos)), (rules.assistMax * Math.PI) / 180)
      p.attacking = flight.strikeTime
      p.vel = scale(dir, rules.attack / p.attacking)
      p.boost = 0
      p.locked = undefined
    }
  } else if (i.dash && !p.dashCD) {
    const dir = add(
      scale(
        heading(p.yaw, p.pitch),
        Math.max(i.forward, Math.abs(i.side) < 0.1 && !i.up && !i.dive ? 1 : 0),
      ),
      heading(p.yaw + Math.PI / 2, 0),
      i.side,
    )
    if (i.up || i.dive) dir.y += i.dive ? -1 : 1
    p.diving = false
    p.boost = 0
    p.dashing = rules.dashTime
    p.dashCD = rules.dashCD
    p.vel = scale(unit(dir), rules.dash / rules.dashTime)
    p.flapping = true
    emit(m, 'dash', p.id, undefined, p.pos)
  } else if (i.attack && m.mode === 'eggs' && !p.attackCD) {
    p.shield = 0
    p.attackCD = rules.attackCD
    p.winding = flight.windup
    p.locked = target(m, p)?.id
    p.strike = p.boost > 0 && length(p.vel) >= rules.diveSpeed ? rules.diveDamage : rules.damage
    emit(m, 'attack', p.id, undefined, p.pos)
  }
  return true
}

function drop(m: Match, p: Player) {
  if (p.egg === null) return
  const e = m.eggs.find((e) => e.id === p.egg)!
  p.egg = null
  e.carrier = null
  e.state = 'air'
  e.pos = { ...p.pos }
  e.vel = scale(p.vel, 0.58)
  e.vel.y = Math.max(e.vel.y, 2.4)
  emit(m, 'drop', p.id, undefined, e.pos, e.home)
  return e
}

type History = Map<Player, Vec>
function strikes(m: Match, old: History, attackers: Player[]) {
  // Resolve contacts in time order rather than roster order.
  const released = new Map<Egg, number>()
  const hits: { p: Player; q: Player; t: number }[] = []
  for (const p of attackers) {
    if (!p.strike) continue
    for (const q of m.players) {
      if (q.team === p.team || q.respawn || q.shield) continue
      const t = contact(old.get(p)!, p.pos, old.get(q)!, q.pos, flight.hitRadius)
      if (t < Infinity && visible(m.map, lerp(old.get(p)!, p.pos, t), lerp(old.get(q)!, q.pos, t)))
        hits.push({ p, q, t })
    }
  }
  for (const { p, q, t } of hits.sort((a, b) => a.t - b.t)) {
    if (!p.strike || p.respawn || q.respawn) continue
    q.hp = Math.max(0, q.hp - p.strike)
    // Resolve the impact at contact, not after travelling through the other
    // bird. A little recoil leaves a loose egg contestable by both teams.
    p.pos = lerp(old.get(p)!, p.pos, t)
    p.vel = scale(heading(p.yaw, aimPitch(p)), -flight.knockback * 0.6)
    p.attacking = p.strike = 0
    p.stats.hits++
    emit(m, 'hit', p.id, q.id, q.pos)
    if (!q.hp) {
      q.pos = lerp(old.get(q)!, q.pos, t)
      const dropped = drop(m, q)
      if (dropped) released.set(dropped, t)
      q.respawn = rules.respawn
      q.dashing = q.winding = q.attacking = q.strike = 0
      q.vel = vec()
      p.stats.kills++
      emit(m, 'kill', p.id, q.id, q.pos)
    } else if (!q.dashing && !q.attacking)
      q.vel = add(q.vel, heading(p.yaw, aimPitch(p)), flight.knockback)
  }
  for (const p of attackers)
    if (!p.attacking && p.strike) {
      p.strike = 0
      emit(m, 'miss', p.id, undefined, p.pos)
    }
  return released
}
function returnEgg(m: Match, e: Egg, p?: Player) {
  Object.assign(e, egg(m, e.id, e.home))
  if (p) p.stats.returns++
  emit(m, 'return', p?.id, undefined, e.pos, e.home)
}
function carry(m: Match, e: Egg, p: Player) {
  const name = e.state === 'air' ? 'catch' : e.state === 'home' && !m.gold ? 'steal' : 'pickup'
  if (name === 'steal') p.stats.steals++
  if (name === 'catch') p.stats.saves++
  e.state = 'carried'
  e.pos = { ...p.pos }
  p.egg = e.id
  e.carrier = p.id
  e.vel = vec()
  e.rest = 0
  emit(m, name, p.id, undefined, p.pos, e.home)
}
function deliver(m: Match, e: Egg, p: Player) {
  e.state = 'scored'
  e.carrier = null
  p.egg = null
  p.stats.deliveries++
  m.score[p.team]++
  emit(m, 'score', p.id, undefined, p.pos, e.home)
}

function loose(m: Match, e: Egg, old: History, frame: number, release: number) {
  // A mid-tick knock-out leaves only the remainder of the frame for the
  // egg's arc. A bird that flew past before release cannot intercept it.
  const dt = frame * (1 - release)
  const w = worlds[m.map]
  const start = e.pos
  let end = start,
    cutoff = 1,
    outside = false
  let wall: Wall | undefined
  if (e.state === 'air') {
    e.vel.y -= flight.gravity * dt
    end = add(start, e.vel, dt)
    wall = sweep(m.map, start, end, flight.eggRadius)
    cutoff = wall.t
    for (const k of ['x', 'z'] as const) {
      if (Math.abs(end[k]) > w.limit) {
        const t = (Math.sign(end[k]) * w.limit - start[k]) / (end[k] - start[k])
        if (t <= cutoff) {
          cutoff = t
          outside = true
        }
      }
    }
    if (end.y < w.water + flight.eggRadius) {
      const t = Math.max(0, (w.water + flight.eggRadius - start.y) / (end.y - start.y))
      if (t <= cutoff) {
        cutoff = t
        outside = true
      }
    }
  } else if (e.state === 'ground') {
    cutoff = Math.min(1, e.rest / dt)
  }
  const priorDelay = e.delay
  e.delay = decay(e.delay, dt)
  let first = Infinity,
    winner: Player | undefined,
    tie = false
  const homeSide = Math.floor(e.home / 2)
  const radius = e.state === 'home' && !m.gold ? flight.nestRadius : flight.catchRadius
  for (const p of m.players) {
    const defense = p.team === homeSide
    if (
      p.respawn ||
      (priorDelay > 0 && priorDelay >= dt) ||
      (defense ? e.state === 'home' : p.egg !== null)
    )
      continue
    const a = release ? lerp(old.get(p)!, p.pos, release) : old.get(p)!
    const delay = priorDelay > 0 ? priorDelay / dt : 0
    const t =
      delay + (1 - delay) * contact(lerp(a, p.pos, delay), p.pos, lerp(start, end, delay), end, radius)
    if (t > cutoff || t > first + 1e-8 || !visible(m.map, lerp(a, p.pos, t), lerp(start, end, t)))
      continue
    if (t < first - 1e-8) {
      first = t
      winner = p
      tie = false
    } else {
      tie = true
      if (defense) winner = p
    }
  }
  if (winner) {
    if (tie && m.gold) {
      e.state = 'air'
      e.pos = lerp(start, end, first)
      e.vel = vec(0, flight.bounceSpeed, 0)
      e.delay = flight.bounceDelay
      emit(m, 'bounce', '', undefined, e.pos, e.home)
    } else if (winner.team === homeSide) returnEgg(m, e, winner)
    else {
      carry(m, e, winner)
      return release + first * (1 - release)
    }
    return
  }
  if (outside) {
    returnEgg(m, e)
    return
  }
  if (e.state === 'ground') {
    e.rest = decay(e.rest, dt)
    if (!e.rest) returnEgg(m, e)
  } else if (wall) {
    e.pos = lerp(start, end, wall.t)
    if (wall.t < 1) {
      e.pos[wall.axis] += wall.sign * 0.00001
      if (wall.axis === 'y' && wall.sign === 1) {
        e.state = 'ground'
        e.vel = vec()
        e.rest = rules.ground
      } else e.vel[wall.axis] *= -0.3
    }
  }
}
function eggs(m: Match, old: History, dt: number, released: Map<Egg, number>) {
  const w = worlds[m.map]
  // Complete all pickups before freeing any talons for scoring. A delivery
  // is valid only on the part of the path flown with that egg.
  const arrivals = new Map<Egg, number>()
  for (const e of m.eggs) {
    if (e.state === 'scored' || e.state === 'carried') continue
    const caught = loose(m, e, old, dt, released.get(e) ?? 0)
    if (caught !== undefined) arrivals.set(e, caught)
  }
  for (const e of m.eggs) {
    if (e.state !== 'carried') continue
    const p = m.players.find((q) => q.id === e.carrier)!
    e.pos = { ...p.pos }
    const from = lerp(old.get(p)!, p.pos, arrivals.get(e) ?? 0)
    for (let i = p.team * 2; i < p.team * 2 + 2; i++) {
      const home = w.nests[i]
      const t = contact(from, p.pos, home, home, flight.nestRadius)
      if (t <= 1 && visible(m.map, lerp(from, p.pos, t), home)) {
        deliver(m, e, p)
        break
      }
    }
  }
  if (
    m.left > 0 &&
    (m.gold ? !m.eggs.some((e) => e.state === 'scored') : Math.max(...m.score) < 2 * rules.eggs)
  )
    return
  const tie = m.score[0] === m.score[1]
  if (tie && !m.gold) {
    m.gold = true
    m.eggs = [egg(m, w.nests.length * rules.eggs, -1)]
    for (const p of m.players) p.egg = null
    m.left = rules.golden
    emit(m, 'gold', '', undefined, w.gold)
  } else {
    m.done = true
    m.winners = m.players
      .filter((p) => !tie && m.score[p.team] === Math.max(...m.score))
      .map((p) => p.id)
  }
}
function tag(m: Match, old: History, dt: number) {
  const it = m.players.find((p) => p.id === m.it)!
  let next: Player | undefined,
    time = Infinity
  for (const p of m.players) {
    if (it === p || p.shield) continue
    const t = contact(old.get(it)!, it.pos, old.get(p)!, p.pos, flight.tagRadius)
    if (t < time && visible(m.map, lerp(old.get(it)!, it.pos, t), lerp(old.get(p)!, p.pos, t))) {
      time = t
      next = p
    }
  }
  it.stats.itTime += dt * Math.min(1, time)
  if (next) {
    next.stats.itTime += dt * (1 - time)
    it.shield = rules.tagShield
    it.stats.tags++
    m.it = next.id
    emit(m, 'tag', it.id, next.id, next.pos)
  }
  if (m.left === 0) {
    m.done = true
    const best = Math.min(...m.players.map((p) => p.stats.itTime))
    m.winners = m.players.filter((p) => p.stats.itTime <= best + 1e-8).map((p) => p.id)
  }
}
function hide(m: Match, inputs: Record<string, Input>, dt: number) {
  if (m.time < rules.hideTime) return
  if (m.time - dt < rules.hideTime) emit(m, 'seek', m.it)
  const it = m.players.find((p) => p.id === m.it)!
  if (inputs[it.id]?.attack) {
    const visibleBirds = m.players.filter(
      (p) =>
        it !== p &&
        !p.found &&
        distance(p.pos, it.pos) <= rules.seekRange &&
        visible(m.map, it.pos, p.pos),
    )
    const victim = visibleBirds.sort((a, b) => distance(a.pos, it.pos) - distance(b.pos, it.pos))[0]
    if (victim) {
      victim.found = true
      it.stats.found++
      emit(m, 'found', it.id, victim.id, victim.pos)
    }
  }
  const unseen = m.players.filter((p) => p !== it && !p.found)
  if (!unseen.length || m.left === 0) {
    m.done = true
    m.winners = unseen.length ? unseen.map((p) => p.id) : [it.id]
  }
}

function tick(m: Match, inputs: Record<string, Input>, dt: number) {
  const previous = m.left
  m.time += dt
  m.left = decay(m.left, dt)
  if (previous > 60 && m.left <= 60) emit(m, 'minute')
  while (m.events.length && m.events[0].time < m.time - 2) m.events.shift()
  const drivers: Record<string, Input> = Object.create(null)
  const old: History = new Map()
  const attackers: Player[] = []
  for (const p of m.players) {
    const input = p.bot
      ? think(m, p, dt)
      : (inputs[p.id] ?? { ...neutral(), yaw: p.yaw, pitch: p.pitch })
    drivers[p.id] = input
  }
  const active = m.players.filter((p) => controls(m, p, drivers[p.id], dt))
  for (const p of m.players) old.set(p, p.pos)
  for (const p of active) {
    if (p.dashing || p.attacking) {
      const t = Math.min(p.dashing || p.attacking, dt)
      if (p.attacking) attackers.push(p)
      const blocked = move(m, p, t, true)
      p.dashing = blocked ? 0 : decay(p.dashing, t)
      p.attacking = blocked ? 0 : decay(p.attacking, t)
    } else fly(m, p, drivers[p.id], dt)
  }
  if (m.mode === 'eggs') {
    const released = strikes(m, old, attackers)
    eggs(m, old, dt, released)
  } else if (m.mode === 'tag') tag(m, old, dt)
  else hide(m, drivers, dt)
}

export function step(m: Match, inputs: Record<string, Input>, dt: number) {
  // The host normally supplies 1/60s. Subdivide slower ticks identically.
  let remaining = dt
  while (!m.done && remaining > 1e-8) {
    const h = Math.min(remaining, 1 / 60, m.left || 1 / 60)
    tick(m, inputs, h)
    remaining -= h
    if (remaining > 1e-8)
      inputs = Object.fromEntries(
        Object.entries(inputs).map(([id, input]) => [id, { ...input, dash: false, attack: false }]),
      )
  }
}
export function leave(m: Match, id: string) {
  const p = m.players.find((p) => p.id === id)
  if (!p || m.done) return
  drop(m, p)
  m.players = m.players.filter((q) => q !== p)
  if (
    m.players.length < 2 ||
    (m.mode === 'eggs' && !m.players.some((q) => q.team === p.team)) ||
    (m.mode === 'hide' && id === m.it)
  ) {
    m.aborted = m.done = true
    return
  }
  if (m.mode === 'tag' && id === m.it) m.it = sample(m.players).id
}
