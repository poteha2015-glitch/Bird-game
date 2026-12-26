import {
  allied,
  controlRadius,
  modeKey,
  modes,
  respawnTime,
  teamFor,
  teamSpawn,
  updateTeams,
} from './modes.js'
import { validLevel, powerScale } from './progress.js'
import { gaits, sizeFactor } from './gait.js'
import { advanceHeight, contact } from './altitude.js'
import { birds, limit, flightSpeed } from './birds.js'

import { size, mid, arena, biome, altitude, height, ground, coverHeight, landmarks } from './island.js'
export { size, mid, arena, biome }
export const tick = 1 / 30
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const center = { x: mid, y: mid }
export function rng(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

const seed = rng(2412)
export const rocks = [...landmarks]
for (let i = 0; i < 1260; i++) {
  const x = 70 + seed() * (size - 140),
    y = 70 + seed() * (size - 140)
  const kind = [
    [0, 0, 1, 3],
    [5, 6, 5],
    [2, 2, 4],
    [7, 8, 7],
  ][biome(x, y)]
  let type = kind[Math.floor(seed() * kind.length)]
  if (height(x, y) < 2) {
    if (height(x, y) < -25 || seed() < 0.36) continue
    type = 5
  }
  const r = 27 + seed() * 22
  const p = { x, y, r, type }
  if (distance(p, center) > arena + r + 85 && rocks.every((t) => distance(p, t) > t.r + r + 72))
    rocks.push(p)
}

// Keep the most common player spawn in each region clear of foliage.
for (let i = rocks.length - 1; i >= 0; i--) {
  const { x, y } = rocks[i]
  if (Math.hypot(Math.abs(x - mid) - 682, Math.abs(y - mid) - 682) < 154) rocks.splice(i, 1)
}

function move(p, dx, dy, spawn = false) {
  p.x += dx
  p.y += dy
  const radius = p.tiny > 0 ? 13 : 24
  for (const q of rocks) {
    if (Math.abs(q.x - p.x) > q.r + radius || Math.abs(q.y - p.y) > q.r + radius) continue
    const d = distance(p, q)
    if (!spawn && altitude(p) > ground(q.x, q.y) + coverHeight(q) + 12) continue
    if (d < q.r + radius) {
      const a = Math.atan2(p.y - q.y, p.x - q.x)
      p.x = q.x + Math.cos(a) * (q.r + radius)
      p.y = q.y + Math.sin(a) * (q.r + radius)
    }
  }
  p.x = clamp(p.x, radius, size - radius)
  p.y = clamp(p.y, radius, size - radius)
}

function spawn(s, p) {
  const [x, y] = teamSpawn(p, s.baseSide)
  Object.assign(p, {
    x: mid + x,
    y: mid + y,
    angle: Math.atan2(-y, -x),
    bearing: Math.atan2(-y, -x),
    vx: 0,
    vy: 0,
  })
  move(p, 0, 0, true)
}

export function start(players, random = Math.random, mode = 'royale') {
  mode = modeKey(mode)
  if (!players.length || players.length > limit) throw Error('Нужно от 1 до 20 игроков')
  const s = {
    time: -3,
    mode,
    ...(mode !== 'royale'
      ? { baseSide: random() < 0.5 ? -1 : 1, score: [0, 0], hold: [0, 0], occupants: [0, 0], control: -1 }
      : {}),
    ring: mode === 'royale' ? 2550 : 1020,
    units: [],
    shots: [],
    fields: [],
    items: [],
    fx: [],
    end: false,
    next: 0,
  }
  const pool = birds.filter((b) => !players.some((p) => p.bird === b.id))
  const slots = [[], [], [], []]
  for (let i = 0; i < limit; i++) {
    const human = players[i]
    // Give each team the same bot matchups. A human slot always keeps its bird.
    const counterpart = s.score && i % 2 ? s.units[i - 1] : null
    const b = human
      ? birds[human.bird]
      : counterpart
        ? birds[counterpart.bird]
        : pool.splice(Math.floor(random() * pool.length), 1)[0]
    const requested = human?.place ?? i % 4
    let zone = requested
    while (slots[zone].length >= 5) zone = (zone + 1) % 4
    const slot = [2, 0, 4, 1, 3][slots[zone].length]
    slots[zone].push(i)
    const a = [Math.PI, Math.PI * 1.5, Math.PI / 2, 0][zone] + ((slot + 0.5) * Math.PI) / 10
    const d = slot % 2 === 0 ? 965 : 1300
    const powerLevel = validLevel(human?.powerLevel ?? counterpart?.powerLevel)
    const maxHp = Math.round(b.hp * powerScale(powerLevel))
    const p = {
      id: i,
      team: s.score ? teamFor(i) : null,
      respawn: 0,
      swimming: false,
      bird: b.id,
      bot: !human,
      x: mid + Math.cos(a) * d,
      y: mid + Math.sin(a) * d,
      powerLevel,
      maxHp,
      hp: maxHp,
      kills: 0,
      rank: 0,
      angle: a + Math.PI,
      lift: 0,
      landing: 0,
      travel: 0,
      motion: 0,
      bearing: a + Math.PI,
      pitch: 0,
      cd: 0,
      fire: 0,
      hurt: 0,
      mark: 0,
      root: 0,
      slow: 0,
      stun: 0,
      haste: 0,
      shield: 0,
      life: 0,
      rapid: 0,
      tiny: 0,
      drift: random() * 6.28,
      think: random() * 0.7,
      level: 0,
      flash: 0,
    }
    if (s.score) spawn(s, p)
    else move(p, 0, 0, true)
    s.units.push(p)
  }
  // Timed matches start from equal bases, without random damage boosts.
  if (s.score) return s
  for (let i = 0; i < 42; i++) {
    const item = { x: 100 + random() * (size - 200), y: 100 + random() * (size - 200), heal: i % 3 === 0 }
    if (distance(item, center) > arena + 30 && rocks.every((r) => distance(item, r) > r.r + 35))
      s.items.push(item)
  }
  return s
}

function effect(s, p, type, value, from) {
  s.fx.push({
    type,
    x: p.x,
    y: p.y,
    h: p.h ?? altitude(p),
    value,
    from: from && { x: from.x, y: from.y, h: altitude(from) },
    id: p.id,
  })
}
function heal(s, p, n) {
  const added = Math.min(p.maxHp - p.hp, n)
  if (added > 0 && p.hp > 0) {
    p.hp += added
    if (added >= 3) effect(s, p, 'heal', Math.round(added))
  }
}
function damage(s, p, amount, owner) {
  if (p.hp <= 0 || (owner && (p.shield > 0 || allied(owner, p)))) return 0
  if (owner) {
    amount *= (owner.bot ? 0.73 : 1) * (1 + owner.level * 0.05) * powerScale(owner.powerLevel)
    if (birds[p.bird].kind === 'ground' && contact(p) > 0.9) amount *= 0.88
    if (p.mark > 0 && p.hunter === owner.id) amount *= 1.4
  }
  const taken = Math.min(amount, p.hp)
  p.hp -= taken
  p.hurt = birds[p.bird].kind === 'water' ? 3 : 4
  p.flash = 0.135
  if (amount >= 3) effect(s, p, 'hit', Math.round(taken))
  if (p.hp <= 0) {
    if (p.life > 0) {
      p.life = 0
      p.hp = 55
      p.shield = 1
      effect(s, p, 'heal', 55)
    } else {
      if (s.score) {
        p.respawn = respawnTime
        if (owner && s.mode === 'flocks' && !s.decided) {
          s.score[owner.team]++
          if (s.score[owner.team] >= modes.flocks.goal) s.decided = true
        }
      } else p.rank = 1 + s.units.filter((u) => u.hp > 0).length
      if (owner) owner.kills++
      p.killer = owner?.bird ?? -1
      effect(s, p, 'out', p.bird)
      if (!s.score) s.items.push({ x: p.x, y: p.y, heal: false })
    }
  }
  return taken
}
function nearby(s, p, r, owner = p) {
  return s.units
    .filter(
      (u) =>
        u !== p && u !== owner && !allied(owner, u) && u.hp > 0 && !u.spawnShield && distance(p, u) <= r,
    )
    .sort((a, b) => distance(a, p) - distance(b, p))
}
function shoot(s, p, a, damage, speed = 675, range = 570, style = 'basic', track) {
  s.shots.push({
    x: p.x,
    y: p.y,
    owner: p.id,
    h: altitude(p),
    vy: Math.sin(p.pitch) * speed,
    a,
    speed: Math.cos(p.pitch) * speed,
    ttl: range / speed,
    damage,
    style,
    track,
    id: s.next++,
  })
}
function push(u, p, force) {
  const a = Math.atan2(u.y - p.y, u.x - p.x)
  move(u, Math.cos(a) * force, Math.sin(a) * force)
}

export function cast(s, p, a) {
  const k = p.bird,
    b = birds[k],
    targets = nearby(s, p, 620),
    target = targets[0]
  if (p.cd > 0 || p.stun > 0 || p.hp <= 0) return false
  if ([3, 4, 5, 24, 25, 26].includes(k) && !target) {
    effect(s, p, 'miss')
    return false
  }
  p.cd = b.cd
  effect(s, p, 'cast', k)
  const area = (r, fn) => targets.filter((t) => distance(t, p) <= r).forEach(fn)
  const field = (r, ttl, aim = false) => {
    const at = aim ? (target ?? { x: p.x + Math.cos(a) * 280, y: p.y + Math.sin(a) * 280 }) : p
    s.fields.push({ x: at.x, y: at.y, r, ttl, kind: k, owner: p.id, pulse: 0 })
  }
  const zap = (t, n) => {
    effect(s, t, 'arc', k, p)
    return damage(s, t, n, p)
  }
  const burst = (n, angle, step, dmg, speed, len, style) => {
    for (let i = 0; i < n; i++) shoot(s, p, angle + (i - (n - 1) / 2) * step, dmg, speed, len, style)
  }
  switch (k) {
    case 0:
      burst(7, a, 0.145, 12, 830, 660, 'fire')
      break
    case 1:
      p.shield = 2
      area(260, (t) => (t.slow = 2))
      break
    case 2: {
      const prev = { x: p.x, y: p.y },
        dx = Math.cos(a),
        dy = Math.sin(a)
      move(p, dx * 345, dy * 345)
      effect(s, p, 'dash', k, prev)
      p.shield = 0.35
      for (const t of targets) {
        const x = t.x - prev.x,
          y = t.y - prev.y
        if (Math.abs(x * dy - y * dx) < 78 && x * dx + y * dy >= 0 && x * dx + y * dy <= 400)
          damage(s, t, 48, p)
      }
      break
    }
    case 3:
      target.root = 2
      zap(target, 22)
      break
    case 4: {
      let prev = p
      const seen = new Set([p])
      for (let i = 0; i < 4; i++) {
        const t = nearby(s, prev, i ? 360 : 620, p).find((u) => !seen.has(u))
        if (!t) break
        seen.add(t)
        effect(s, t, 'arc', k, prev)
        damage(s, t, 34 - i * 4, p)
        prev = t
      }
      break
    }
    case 5:
      zap(target, 35)
      push(target, p, 80 - distance(p, target))
      target.slow = 1.5
      break
    case 6:
      heal(s, p, 48)
      break
    case 7:
      area(260, (t) => {
        damage(s, t, 34, p)
        push(t, p, 195)
      })
      break
    case 8:
      field(175, 5)
      break
    case 9:
      field(115, 20)
      break
    case 10:
      burst(12, a, 0.115, 8, 710, 305, 'fire')
      break
    case 11:
      p.haste = 4
      break
    case 12:
      for (let i = -1; i <= 1; i++) shoot(s, p, a + i * 0.62, 14, 495, 825, 'mail', target?.id)
      break
    case 13:
      area(230, (t) => {
        if (Math.cos(a - Math.atan2(t.y - p.y, t.x - p.x)) > 0.45) damage(s, t, 53, p)
      })
      break
    case 14:
      area(270, (t) => {
        t.stun = 1.6
        damage(s, t, 19, p)
      })
      break
    case 15:
      field(158, 4, true)
      break
    case 16:
      move(p, -Math.cos(a) * 190, -Math.sin(a) * 190)
      heal(s, p, 30)
      break
    case 17:
      p.life = 6
      break
    case 18:
      p.rapid = 3
      break
    case 19:
      burst(24, a, Math.PI / 12, 18, 755, 590, 'fan')
      break
    case 20: {
      const d = Math.min(265, target ? distance(p, target) : 265)
      move(p, Math.cos(a) * d, Math.sin(a) * d)
      area(157, (t) => {
        damage(s, t, 45, p)
        push(t, p, 130)
      })
      effect(s, p, 'cast', k)
      break
    }
    case 21:
      s.shots = s.shots.filter(
        (q) => q.owner === p.id || allied(p, s.units[q.owner]) || distance(q, p) > 580,
      )
      p.haste = 2
      p.shield = 0.7
      break
    case 22:
      shoot(s, p, a, 58, 1160, 1040, 'lance')
      break
    case 23:
      field(160, 5)
      break
    case 24:
      target.mark = 6
      target.hunter = p.id
      zap(target, 5)
      break
    case 25:
      heal(s, p, zap(target, 32))
      break
    case 26:
      targets.slice(0, 2).forEach((t) => zap(t, 31))
      break
    case 27:
      p.tiny = 5
      break
    case 28:
      field(195, 1, true)
      break
    case 29:
      field(215, 3, true)
      break
  }
  return true
}

function updateFields(s) {
  s.fields = s.fields.filter((f) => {
    f.ttl -= tick
    f.pulse -= tick
    const p = s.units[f.owner]
    if (f.kind === 23 && distance(p, f) <= f.r) heal(s, p, 13 * tick)
    const targets = s.units.filter(
      (t) => t !== p && !allied(t, p) && !t.spawnShield && t.hp > 0 && distance(t, f) <= f.r,
    )
    for (const t of targets) {
      if (f.kind === 8 && f.pulse <= 0) damage(s, t, 8, p)
      if (f.kind === 15) {
        t.slow = 0.45
        if (f.pulse <= 0) damage(s, t, 4, p)
      }
      if (f.kind === 29) {
        push(t, f, -Math.min(distance(t, f), 180 * tick))
        if (f.pulse <= 0) damage(s, t, 4, p)
      }
      if (f.kind === 9 && f.ttl < 19.35) {
        damage(s, t, 62, p)
        f.ttl = 0
      }
      if (f.kind === 28 && f.ttl <= 0) damage(s, t, 56, p)
    }
    if (f.pulse <= 0) f.pulse = 0.4
    if (f.ttl <= 0 && (f.kind === 28 || f.kind === 9)) effect(s, f, 'cast', f.kind)
    return f.ttl > 0
  })
}

export function basic(s, p, angle) {
  const k = p.bird,
    b = birds[k]
  p.combo = ((p.combo || 0) + 1) % 3
  const shot = (offset = 0, mod = {}) => {
    shoot(s, p, angle + offset, b.damage, b.velocity, b.range, 'shot')
    const q = s.shots.at(-1)
    Object.assign(q, { kind: k, base: q.a, age: 0 }, mod)
    return q
  }
  const spread = (n, step) => {
    for (let i = 0; i < n; i++) shot((i - (n - 1) / 2) * step)
  }
  switch (k) {
    case 2:
      for (const side of [-1, 1]) {
        const q = shot(-side * 0.045)
        q.x -= Math.sin(angle) * side * 18
        q.y += Math.cos(angle) * side * 18
      }
      break
    case 3:
      for (let i = -1; i <= 1; i++) shot(i * 0.077, { damage: i === 0 ? b.damage : 5 })
      break
    case 5:
      shot(0, { pierce: true })
      break
    case 6:
    case 29: {
      const count = k === 6 ? 3 : 4
      for (let j = 0; j < count; j++) shot(0, { spin: (Math.PI * 2 * j) / count })
      break
    }
    case 10:
      for (let i = -2; i <= 2; i++) shot(i * 0.137, { damage: i === 0 ? b.damage : 5 })
      break
    case 12: {
      const lock = nearby(s, p, b.range).find(
        (t) => Math.cos(angle - Math.atan2(t.y - p.y, t.x - p.x)) > 0.75,
      )
      shot(0, { track: lock?.id })
      break
    }
    case 13:
      shot(0, { width: 45 })
      break
    case 14:
      shot(0, { pierce: true })
      break
    case 15:
      spread(2, 0.1)
      break
    case 18:
    case 26:
      for (let j = 0; j < (k === 18 ? 3 : 2); j++) shot(0, { delay: j * 0.095 })
      break
    case 19:
      for (let i = -3; i <= 3; i++) shot(i * 0.119, { damage: i === 0 ? b.damage : 3 })
      break
    case 20:
      shot(0, { damage: b.damage * (p.combo ? 1 : 2), width: p.combo ? 2 : 23 })
      break
    case 21:
      shot(0, { wave: 1 })
      shot(0, { wave: -1 })
      break
    case 27:
      shot((p.combo - 1) * 0.067)
      break
    case 28:
      shot(0, { pierce: true })
      break
    default:
      shot()
  }
}
function impact(s, q, p, target) {
  const k = q.kind
  if (k === 9 || k === 17) {
    effect(s, q, 'cast', p.bird)
    for (const t of nearby(s, p, 900))
      if (t !== target && Math.hypot(distance(q, t), q.h - altitude(t)) < (k === 9 ? 140 : 106))
        damage(s, t, q.damage * 0.7, p)
  }
  if (!target) return
  const hit = damage(s, target, q.damage * (k === 24 ? 1 + Math.min(0.68, q.age * 1.12) : 1), p)
  if (hit > 0) {
    if (k === 1 || k === 15) target.slow = k === 1 ? 0.45 : 0.29
    if (k === 0 || k === 8) {
      target.dot = k === 0 ? 1 : 2
      target.burn = p.id
    }
    if (k === 7) push(target, p, 32)
    if (k === 25) heal(s, p, hit * 0.27)
    if (k === 4) {
      const another = nearby(s, target, 230, p).find((u) => u !== p)
      if (another) {
        effect(s, another, 'arc', k, target)
        damage(s, another, 7, p)
      }
    }
  }
}

function updateShots(s) {
  const splits = []
  s.shots = s.shots.filter((q) => {
    const p = s.units[q.owner],
      target = s.units[q.track],
      k = q.kind
    if (q.delay > 0) {
      q.delay -= tick
      q.x = p.x
      q.y = p.y
      q.h = altitude(p)
      return p.hp > 0
    }
    q.age = (q.age || 0) + tick
    if (q.spin !== undefined) {
      q.a = q.base + 0.22 * Math.sin(q.age * 19 + q.spin)
      q.h += tick * 135 * Math.cos(q.age * 19 + q.spin)
    }
    if (q.wave) q.a = q.base + q.wave * 0.36 * Math.cos(q.age * 11)
    if (k === 14) q.width = q.age * 36
    if (k === 22) {
      q.speed *= 1.029
      q.vy *= 1.029
      if (q.age > 0.91) return false
    }
    if (k === 23 && q.age >= 0.3) {
      for (const da of [-0.16, 0, 0.16])
        splits.push({
          ...q,
          kind: undefined,
          damage: da === 0 ? q.damage : 5,
          a: q.a + da,
          speed: q.speed * 1.33,
          id: s.next++,
        })
      effect(s, q, 'spark', k)
      return false
    }
    if (k === 28 && q.age > 0.57) {
      if (!q.back) {
        q.back = true
        q.damage *= 0.5
        q.hit = []
      }
      q.a = Math.atan2(p.y - q.y, p.x - q.x)
      q.vy = ((altitude(p) - q.h) * q.speed) / Math.max(28, distance(q, p))
    }
    if (target?.hp > 0) {
      const d = Math.atan2(target.y - q.y, target.x - q.x) - q.a
      const turn = k === 12 ? 0.053 : 0.12
      q.a += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -turn, turn)
      q.vy = clamp(((altitude(target) - q.h) * q.speed) / Math.max(1, distance(target, q)), -480, 480)
    }
    const dx = Math.cos(q.a) * q.speed * tick,
      dy = Math.sin(q.a) * q.speed * tick
    q.x += dx
    q.y += dy
    q.h += q.vy * tick
    q.ttl -= tick
    if (q.ttl <= 0 || q.x < 0 || q.y < 0 || q.x > size || q.y > size) return false
    const wall =
      q.style !== 'lance' &&
      rocks.find(
        (r) => Math.abs(r.x - q.x) < r.r && distance(r, q) < r.r && q.h < ground(r.x, r.y) + coverHeight(r),
      )
    if (wall || q.h <= ground(q.x, q.y)) {
      effect(s, q, 'spark', p.bird)
      if (k === 16 && !q.bounced) {
        q.bounced = true
        q.x -= dx
        q.y -= dy
        if (wall) q.a = 2 * Math.atan2(q.y - wall.y, q.x - wall.x) - q.a + Math.PI
        else {
          q.h = ground(q.x, q.y) + 5
          q.vy = Math.abs(q.vy) + 32
        }
        return true
      }
      impact(s, q, p, null)
      return false
    }
    for (const t of s.units) {
      if (t === p || allied(t, p) || t.hp <= 0 || q.hit?.includes(t.id)) continue
      if (Math.hypot(distance(q, t), q.h - altitude(t)) < (t.tiny > 0 ? 23 : 38) + (q.width || 0)) {
        impact(s, q, p, t)
        effect(s, q, 'spark', p.bird)
        if (q.style !== 'lance' && !q.pierce) return false
        ;(q.hit ??= []).push(t.id)
      }
    }
    return true
  })
  s.shots.push(...splits)
}

function ai(s, p, target) {
  const dist = target ? distance(p, target) : Infinity
  const toCenter = distance(p, center)
  const t = s.time
  const nearRing = toCenter > s.ring - 155
  const a = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.angle
  const wander = Math.sin(t * 1.6 + p.drift) * 0.78
  let direction = Math.atan2(mid - p.y, mid - p.x) + wander
  const rush = [7, 8, 9, 10, 13, 14, 20].includes(p.bird)
  if (s.mode === 'control' && toCenter > controlRadius * 0.74) {
    direction = Math.atan2(mid - p.y, mid - p.x) + wander * 0.31
  } else if (!nearRing && target && dist < 790) {
    direction =
      a + (dist < (rush ? 135 : 315) ? 1.72 * Math.sign(Math.cos(t * 0.56 + p.drift)) : 0) + wander * 0.6
  }
  const obstacle = rocks.find(
    (r) =>
      Math.abs(p.x - r.x) < 120 &&
      Math.hypot(p.x + 65 * Math.cos(direction) - r.x, p.y + 65 * Math.sin(direction) - r.y) < r.r + 40,
  )
  if (obstacle) {
    const bearing = Math.atan2(obstacle.y - p.y, obstacle.x - p.x)
    direction = bearing + (Math.sin(direction - bearing) > 0 ? 1 : -1) * 1.32
  }
  const walk =
    !nearRing &&
    (Math.sin(t * 0.44 + p.id * 2.36) <
      (birds[p.bird].kind === 'ground'
        ? 0.37
        : birds[p.bird].kind === 'water' && height(p.x, p.y) < 0
          ? 0.92
          : -0.54) ||
      (target?.landing > 0.85 && (s.score ? Math.floor(p.id / 2) : p.id) % 2 === 0)) &&
    !obstacle
  const aim = a + Math.sin(4 * t + p.drift) * 0.18
  p.think -= tick
  const use = p.think <= 0 && t > 4 && dist < (rush ? 198 : 470)
  if (use) p.think = 2 + (1 + Math.sin(p.drift + t)) * 1.5
  return {
    x: Math.cos(direction) * 0.77,
    y: Math.sin(direction) * 0.77,
    ax: Math.cos(aim),
    ay: Math.sin(aim),
    walk,
    high: !walk && (Math.sin(t * 0.38 + p.drift) > 0.65 || (!!target && target.lift > 0.7)),
    shoot: t > 1.5 && dist < birds[p.bird].range * 0.92,
    power: use,
  }
}
const countdowns = [
  'fire',
  'cd',
  'root',
  'slow',
  'stun',
  'haste',
  'shield',
  'life',
  'rapid',
  'tiny',
  'hurt',
  'flash',
  'mark',
]
function returnToBase(s, p) {
  for (const key of countdowns) if (key !== 'cd') p[key] = 0
  Object.assign(p, {
    hp: p.maxHp,
    respawn: 0,
    shield: 1.6,
    spawnShield: true,
    level: 0,
    lift: 0,
    landing: 0,
    swimming: false,
    travel: 0,
    motion: 0,
    pitch: 0,
    dot: 0,
    combo: 0,
    killer: undefined,
  })
  spawn(s, p)
}
export function step(s, inputs) {
  if (s.end) return
  s.time += tick
  if (s.time < 0) {
    // Let players set their altitude during the countdown, before horizontal movement unlocks.
    for (const p of s.units) {
      const input = inputs[p.id]
      if (!p.bot && Number.isFinite(input?.flightLevel))
        advanceHeight(p, input, birds[p.bird].kind, height(p.x, p.y) < 0, tick)
    }
    return
  }
  if (!s.score) s.ring = clamp(2200 - (s.time - 3) * 29, 0, 2550)
  for (const p of s.units) {
    if (p.hp <= 0) {
      if (s.score) {
        p.respawn = Math.max(0, p.respawn - tick)
        p.cd = Math.max(0, p.cd - tick)
        if (inputs[p.id]) inputs[p.id].tap = inputs[p.id].power = false
        if (p.respawn < 1e-6) returnToBase(s, p)
      }
      continue
    }
    for (const key of countdowns) if (p[key] > 0) p[key] = Math.max(0, p[key] - tick)
    if (p.dot > 0) {
      const owner = s.units[p.burn]
      p.dot -= tick
      damage(s, p, (owner.bird === 0 ? 6 : 9) * tick, owner)
      if (p.hp <= 0) continue
    }
    const b = birds[p.bird]
    const target = nearby(s, p, 900)[0]
    const input = p.bot ? ai(s, p, target) : inputs[p.id] || {}
    const { x = 0, y = 0, ax = 0, ay = 0, shoot: firing, power } = input
    // Only the simulation advances the stride. Respect collisions, movement
    // debuffs and roots rather than animating a bird against a wall.
    const mobile = p.stun <= 0 && p.root <= 0
    const water = height(p.x, p.y) < 0
    advanceHeight(p, input, b.kind, water, tick)
    const land = contact(p)
    const stride = gaits[p.bird].stride
    const flying = flightSpeed(b)
    const walkSpeed = p.swimming
      ? b.speed * 0.96
      : b.kind === 'ground'
        ? b.speed * 0.78
        : Math.min(b.speed * 0.52, stride * 2.85)
    const speed = flying + (walkSpeed - flying) * land
    const scale =
      (speed * tick * (p.haste > 0 ? 1.85 : p.tiny > 0 ? 1.38 : p.slow > 0 ? 0.4 : 1)) /
      Math.max(1, Math.hypot(x, y))
    const ox = p.x,
      oy = p.y
    move(p, mobile ? x * scale : 0, mobile ? y * scale : 0)
    // Crossing the shoreline changes the stance immediately for the renderer.
    p.swimming = land > 0 && b.kind === 'water' && height(p.x, p.y) < 0
    p.vx = mobile ? clamp((p.x - ox) / tick, -speed * 2, speed * 2) : 0
    p.vy = mobile ? clamp((p.y - oy) / tick, -speed * 2, speed * 2) : 0
    const moved =
      mobile && (x || y) ? Math.min(scale * Math.hypot(x, y), Math.hypot(p.x - ox, p.y - oy)) : 0
    if (moved > 0.01 && land > 0) {
      p.bearing = Math.atan2(p.y - oy, p.x - ox)
      p.travel += moved / sizeFactor(p)
      p.motion = Math.min(1, p.motion + tick * 10)
    } else p.motion = Math.max(0, p.motion - tick * 10)
    if (p.stun <= 0) {
      p.pitch = Number.isFinite(input.pitch)
        ? clamp(input.pitch, -1.22, 1.22)
        : target
          ? Math.atan2(altitude(target) - altitude(p), distance(target, p))
          : 0
      if (ax || ay) p.angle = Math.atan2(ay, ax)
      else if (target && distance(target, p) < 650) p.angle = Math.atan2(target.y - p.y, target.x - p.x)
      else if (x || y) p.angle = Math.atan2(y, x)
      if (p.spawnShield && (p.shield <= 0 || power || firing || input.tap)) {
        p.shield = 0
        p.spawnShield = false
      }
      if (power) cast(s, p, p.angle)
      if ((firing || input.tap) && p.fire <= 0) {
        const angle =
          input.tap && (input.tx || input.ty) ? Math.atan2(input.ty ?? 0, input.tx ?? 0) : p.angle
        basic(s, p, angle)
        p.fire = b.interval * (p.bot ? 1.55 : 1) * (p.rapid > 0 ? 0.5 : 1)
      }
    }
    input.power = false
    input.tap = false
    if (distance(p, center) > s.ring || s.ring <= 0) damage(s, p, (s.ring <= 0 ? 85 : 18) * tick)
    else if (p.hurt <= 0) heal(s, p, (p.swimming ? 8 : 5) * tick)
    if (p.hp <= 0) continue
    for (let i = s.items.length - 1; i >= 0; i--) {
      const item = s.items[i]
      if (distance(p, item) > 51 || (item.heal ? p.hp >= p.maxHp : p.level >= 5)) continue
      if (item.heal) heal(s, p, 32)
      else {
        p.level++
        effect(s, p, 'boost', p.level)
      }
      s.items.splice(i, 1)
    }
    for (const q of s.units) {
      if (q.hp <= 0 || q.id >= p.id) continue
      const d = distance(p, q)
      if (d < 49 && Math.abs(altitude(q) - altitude(p)) < 40) {
        push(p, q, (49 - d) / 2)
        push(q, p, (49 - d) / 2)
      }
    }
  }
  updateShots(s)
  updateFields(s)
  if (s.score) return updateTeams(s, (p) => distance(p, center) <= controlRadius, tick)
  const alive = s.units.filter((u) => u.hp > 0)
  if (alive.length <= 1) {
    s.end = true
    const winner = alive[0] ?? s.units.find((u) => u.rank === 1)
    winner.rank = 1
    s.winner = winner.id
  }
}
