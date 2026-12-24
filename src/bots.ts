import { neutral, rules, flight, type Input, type Match, type Player } from './game'
import { worlds, type V } from './world'
import { trace, visible } from './sim'

const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const nearest = <T>(items: T[], origin: V, pos: (item: T) => V) =>
  items.reduce<T | undefined>(
    (best, item) => (!best || dist(origin, pos(item)) < dist(origin, pos(best)) ? item : best),
    undefined,
  )

type Route = { goal: V; via: V; ttl: number }

function clear(map: number, a: V, b: V) {
  return trace(map, a, b, flight.radius) === 1
}

// Only route around obstacles when direct pursuit is blocked. Try the
// arch/central lane, then both flanks of the obstacle and a route over it.
function detour(map: number, a: V, b: V) {
  const { limit, height, gold, water } = worlds[map]
  const dx = b.x - a.x,
    dz = b.z - a.z,
    mag = Math.hypot(dx, dz) || 1
  const t = trace(map, a, b, flight.radius)
  const pivot = { x: a.x + dx * t, y: a.y + (b.y - a.y) * t, z: a.z + dz * t }
  const candidates: V[] = [gold]
  for (const s of [4, 8, 14, 24]) {
    const y = Math.min(height - 1, pivot.y + s)
    candidates.push({ x: pivot.x, y, z: pivot.z }, { x: a.x, y, z: a.z })
    for (const dir of [-1, 1]) {
      candidates.push({
        x: pivot.x + (dir * s * dz) / mag,
        y: pivot.y,
        z: pivot.z - (dir * s * dx) / mag,
      })
      candidates.push({ x: a.x + (dir * s * dz) / mag, y: a.y, z: a.z - (dir * s * dx) / mag })
    }
  }
  let via: V | undefined,
    score = Infinity
  for (const p of candidates) {
    if (
      Math.max(Math.abs(p.x), Math.abs(p.z)) >= limit ||
      p.y <= water + 0.5 ||
      dist(p, a) < 1.5 ||
      !clear(map, a, p)
    )
      continue
    const cost = dist(a, p) + dist(p, b) + (clear(map, p, b) ? 0 : 50)
    if (cost < score) {
      score = cost
      via = p
    }
  }
  return via ?? { x: a.x, y: Math.min(height - 1, a.y + 6), z: a.z }
}

const routes = new WeakMap<Player, Route>()
const aim = (p: Player, lead: number): V => ({
  x: p.pos.x + p.vel.x * lead,
  y: p.pos.y + p.vel.y * lead,
  z: p.pos.z + p.vel.z * lead,
})

function eggGoal(m: Match, p: Player) {
  const { nests } = worlds[m.map]
  const allies = m.players.filter((q) => q.team === p.team)
  const rivals = m.players.filter((q) => q.team !== p.team && !q.respawn)
  const index = allies.indexOf(p)
  const defend = allies.length > 1 && index === 1
  // In 3v3 the third bird carries, the second guards its base, and the
  // first controls the centre until its team needs an extra attacker.
  const support =
    allies.length > 2 && index === 0 && (m.time % 35 < 19 || m.score[p.team] > m.score[1 - p.team])
  const side = Math.sign(nests[p.team * 2].z)
  const loose = nearest(
    m.eggs.filter((e) => e.state === 'air' || e.state === 'ground'),
    p.pos,
    (e) => e.pos,
  )
  const home = nests.slice(2 * p.team, 2 * p.team + 2)
  if (p.egg !== null) {
    return nearest(home, p.pos, (n) => n)!
  }
  if (loose && (dist(loose.pos, p.pos) < 24 || m.gold)) {
    const lead = loose.state === 'ground' ? 0 : Math.min(0.26, dist(p.pos, loose.pos) / 12)
    return {
      x: loose.pos.x + loose.vel.x * lead,
      y: Math.max(0.7, loose.pos.y + loose.vel.y * lead),
      z: loose.pos.z + loose.vel.z * lead,
    }
  }
  const thief = nearest(
    rivals.filter((q) => q.egg !== null),
    p.pos,
    (q) => q.pos,
  )
  if (thief && (defend || support || m.gold || dist(thief.pos, p.pos) < 14)) return aim(thief, 0.32)
  if (m.gold && m.eggs[0].state === 'home') return m.eggs[0].pos

  const intruder = nearest(
    rivals.filter((q) => side * q.pos.z > 3),
    p.pos,
    (q) => q.pos,
  )
  if (defend && intruder) return aim(intruder, 0.25)
  const runner = nearest(
    allies.filter((q) => q.egg !== null),
    p.pos,
    (q) => q.pos,
  )
  if (runner && (defend || support || m.gold || dist(p.pos, runner.pos) < 12)) {
    const threat = nearest(rivals, runner.pos, (q) => q.pos)
    if (threat && dist(threat.pos, runner.pos) < 14) return aim(threat, 0.22)
    const escort = aim(runner, 0.4)
    escort.x += side * 2
    return escort
  }
  if (defend) {
    const nest = home[Math.floor(m.time / 5) % 2]
    return { x: nest.x, y: nest.y + 1, z: nest.z - 6 * side }
  }
  if (support && !m.gold) {
    const opponent = nearest(
      rivals.filter((q) => q.pos.z * side > -15),
      p.pos,
      (q) => q.pos,
    )
    if (opponent) return aim(opponent, 0.22)
    const center = worlds[m.map].gold
    return { ...center, z: center.z + side * 6 }
  }
  const targets = m.eggs.filter((e) => e.state === 'home' && Math.floor(e.home / 2) !== p.team)
  const preferred = targets.find((e) => e.home % 2 === (index === 0 ? 1 : 0))
  const objective = preferred ?? nearest(targets, p.pos, (e) => e.pos)
  if (!objective) return nests[p.team * 2]
  // A low route through the mill arch alternates with the high flank.
  if (m.map === 0 && side * p.pos.z > 2 && p.stats.steals % 2 === 0) return worlds[m.map].gold
  return objective.pos
}
function nonCombatGoal(m: Match, p: Player, i: Input) {
  const w = worlds[m.map]
  const others = m.players.filter((q) => q !== p && !q.found && visible(m.map, p.pos, q.pos))
  const slot = m.players.indexOf(p)
  if (p.id === m.it) {
    const prey = nearest(
      others.filter((q) => !q.shield),
      p.pos,
      (q) => q.pos,
    )
    if (prey) {
      const d = dist(prey.pos, p.pos)
      i.attack = m.mode === 'hide' && d <= rules.seekRange
      return aim(prey, Math.min(0.4, d / 24))
    }
    const patrol = [w.gold, ...w.nests, ...w.perches]
    return patrol[(Math.floor(m.time / 3) + slot) % patrol.length]
  }
  if (m.mode === 'hide') {
    const spot = w.perches[(slot * 3 + 1) % w.perches.length]
    if (!p.sitting && dist(spot, p.pos) < flight.perchRange - 0.4) i.attack = true
    return spot
  }
  const pursuer = others.find((q) => q.id === m.it)
  if (pursuer && dist(p.pos, pursuer.pos) < 16) {
    const x = p.pos.x - pursuer.pos.x,
      z = p.pos.z - pursuer.pos.z
    const scale = 22 / (Math.hypot(x, z) || 1)
    const inside = (n: number) => (Math.abs(n) < w.limit - 3 ? n : Math.sign(n) * (w.limit - 18))
    return {
      x: inside(p.pos.x + (x - z * 0.35) * scale),
      y: Math.max(4, Math.min(w.height - 3, p.pos.y + Math.cos(m.time) * 5)),
      z: inside(p.pos.z + (z + x * 0.35) * scale),
    }
  }
  const patrol = [w.nests[0], w.gold, w.nests[2], w.nests[3], w.nests[1]]
  return patrol[(Math.floor(m.time / 4) + slot) % patrol.length]
}
export function think(m: Match, p: Player, dt: number): Input {
  const i = neutral()
  if (p.respawn || p.found) return i
  if (p.sitting) {
    i.up = m.mode !== 'hide' || m.it === p.id
    return i
  }
  const goal = m.mode === 'eggs' ? eggGoal(m, p) : nonCombatGoal(m, p, i)
  let via = goal
  const path = routes.get(p)
  if (path) path.ttl -= dt
  if (path && path.ttl > 0 && dist(goal, path.goal) < 5 && dist(path.via, p.pos) > 1.4) {
    via = path.via
  } else if (!clear(m.map, p.pos, goal)) {
    via = detour(m.map, p.pos, goal)
    routes.set(p, { goal: { ...goal }, via, ttl: 0.85 })
  } else routes.delete(p)
  if (m.mode === 'eggs' && !p.attackCD && !p.dashing) {
    const rival = nearest(
      m.players.filter(
        (q) => q.team !== p.team && !q.respawn && !q.shield && visible(m.map, p.pos, q.pos),
      ),
      p.pos,
      (q) => q.pos,
    )
    if (rival && dist(p.pos, rival.pos) < 6.8) {
      const attacked = aim(rival, 0.14)
      const yaw = Math.atan2(attacked.x - p.pos.x, p.pos.z - attacked.z)
      if (Math.cos(yaw - p.yaw) > 0.86) {
        via = attacked
        i.attack = true
      }
    }
  }
  const dx = via.x - p.pos.x,
    dz = via.z - p.pos.z,
    dy = via.y - p.pos.y
  const d = dist(via, p.pos)
  i.yaw = Math.atan2(dx, -dz)
  i.pitch = Math.atan2(dy, Math.hypot(dx, dz))
  const facing = Math.cos(i.yaw - p.yaw)
  const chase =
    m.it === p.id ||
    (m.mode === 'eggs' &&
      m.players.some((q) => q.team !== p.team && q.egg !== null && dist(q.pos, p.pos) < 18))
  i.forward = facing < 0.35 || d < 1.6 ? -1 : chase ? 1 : m.mode === 'eggs' ? 0.6 : 0.76
  i.up = dy > 3 && Math.hypot(dx, dz) < 1.4
  i.dive = dy < -6 && i.pitch < -0.72
  i.dash =
    (chase ||
      m.mode !== 'eggs' ||
      (p.egg !== null && m.players.some((q) => q.team !== p.team && dist(p.pos, q.pos) < 11))) &&
    !i.attack &&
    d > 13 &&
    facing > 0.98 &&
    Math.abs(i.pitch - p.pitch) < 0.1 &&
    !p.dashCD
  return i
}
