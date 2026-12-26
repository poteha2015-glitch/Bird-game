// The same rules drive the lobby, authoritative simulation and both renderers.
export const modes = {
  royale: {
    name: 'Шедевр',
    format: 'Каждый за себя',
    icon: 'cup',
    art: [0, 2],
    hint: 'Останься последней птицей на острове. За красной границей теряешь здоровье.',
  },
  flocks: {
    name: 'Битва стай',
    format: '10 на 10',
    icon: 'skull',
    art: [1, 5],
    hint: 'Побеждает стая, которая первой выбьет 25 соперников.',
    goal: 25,
    duration: 90,
  },
  control: {
    name: 'Захват круга',
    format: '10 на 10',
    icon: 'target',
    art: [7, 10],
    hint: 'Собери в круге больше союзников, чем врагов. Удерживай перевес 30 секунд в сумме.',
    goal: 30,
    duration: 90,
  },
}
export const modeKey = (key) => (typeof key === 'string' && Object.hasOwn(modes, key) ? key : 'royale')
export const respawnTime = 3
export const controlRadius = 290
export const allied = (a, b) => a.team != null && a.team === b.team
export const teamFor = (id) => id % 2
export const teamNames = ['Лазурные', 'Алые']
export const zoneTint = (s, me) =>
  s.control === -1 ? '#ffd944' : s.control === me.team ? '#39dfff' : '#ff5362'

export function teamSpawn(p, baseSide) {
  const side = p.team === 0 ? baseSide : -baseSide
  const slot = Math.floor(p.id / 2)
  return [side * (665 + (slot % 2) * 92), side * (slot - 4.5) * 93]
}

export function updateTeams(s, inZone, tick) {
  const rules = modes[s.mode]
  if (s.mode === 'control') {
    const counts = [0, 0]
    for (const u of s.units)
      if (u.hp > 0 && inZone(u)) {
        counts[u.team]++
        u.zoneTime = (u.zoneTime || 0) + tick
      }
    s.occupants = counts
    s.control = counts[0] === counts[1] ? -1 : counts[0] > counts[1] ? 0 : 1
    if (s.control !== -1) {
      s.hold[s.control] += tick
      s.score[s.control] = Math.floor(s.hold[s.control] + 1e-6)
    }
  }
  if (Math.max(...s.score) < rules.goal && s.time + 1e-6 < rules.duration) return
  s.end = true
  s.teamWinner = s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1
  for (const p of s.units) p.rank = s.teamWinner === -1 ? 0 : p.team === s.teamWinner ? 1 : 2
}
