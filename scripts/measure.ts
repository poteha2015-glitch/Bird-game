import { createMatch, step } from '../src/sim'
import { birds, maps, neutral } from '../src/game'
import { worlds } from '../src/world'

function route(map: number, home: number, x: number, y: number) {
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
    step(m, { p: input }, 1 / 60)
    if (p.egg !== null) return i + 1
  }
  return Infinity
}
for (const [map, name] of maps.entries()) {
  console.log(name)
  for (const lane of [0, 1]) {
    const n = worlds[map].nests[lane]
    let best = { ticks: Infinity, x: 0, y: 0 }
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 20; j++) {
        const x = n.x + (j % 2 ? 1 : -1) * Math.ceil(j / 2),
          y = worlds[map].gold.y + (map === 0 ? 2.2 : 0) + i
        const ticks = route(map, lane, x, y)
        if (ticks < best.ticks) best = { ticks, x, y }
      }
    console.log({
      lane,
      ...best,
      reverse: route(map, lane + 2, -best.x, best.y),
      seconds: best.ticks / 60,
    })
  }
  for (const idle of [false, true]) {
    const m = createMatch(
      'eggs',
      map,
      Array.from({ length: 6 }, (_, i) => ({
        id: String(i),
        name: String(i),
        team: i % 2,
        bird: i % birds.length,
        bot: !idle || i !== 0,
      })),
    )
    while (!m.done) step(m, {}, 1 / 60)
    console.log({
      idle,
      time: Math.round(m.time),
      score: m.score,
      saves: m.players.reduce((n, p) => n + p.stats.saves, 0),
    })
  }
}
