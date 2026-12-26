import { birds } from './birds.js'

export const winSeeds = 10,
  levelBonus = 2,
  maxLevel = 11
const starter = [0, 1, 2]
const schedule = [
  { name: 'Сундук', icon: 'box', coins: 90, points: 20, box: true },
  { name: 'Монеты', icon: 'coin', coins: 140, points: 0 },
  { name: 'Серебряный', icon: 'box', coins: 100, points: 30, box: true, silver: true },
  { name: 'Очки силы', icon: 'power', coins: 0, points: 60 },
  { name: 'Золотой сундук', icon: 'gold', coins: 140, points: 35, box: true, gold: true },
]
export function rewardAt(index) {
  return { ...schedule[index % schedule.length], goal: (index + 1) * winSeeds }
}
export function titleFor(seeds) {
  if (seeds >= 1000) return 'Легенда неба'
  if (seeds >= 500) return 'Повелитель ветра'
  if (seeds >= 200) return 'Ас полёта'
  if (seeds >= 50) return 'Высший пилотаж'
  return seeds >= 10 ? 'Пилот' : 'Новичок'
}
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0)
export const validLevel = (n) => (Number.isInteger(n) && n >= 1 && n <= maxLevel ? n : 1)
export const powerScale = (n) => 1 + (levelBonus / 100) * (validLevel(n) - 1)
export function loadProgress(serialized) {
  let data
  try {
    data = JSON.parse(serialized)
  } catch {}
  const seeds = count(data?.seeds)
  const claimed = Math.min(count(data?.claimed), Math.floor(seeds / winSeeds))
  const unlocked = birds
    .filter(
      (b) => starter.includes(b.id) || (Array.isArray(data?.unlocked) && data.unlocked.includes(b.id)),
    )
    .map((b) => b.id)
  const levels = birds.map((b) => (unlocked.includes(b.id) ? validLevel(data?.levels?.[b.id]) : 1))
  return {
    seeds,
    claimed,
    unlocked,
    levels,
    coins: count(data?.coins),
    points: count(data?.points),
    misses: Math.min(count(data?.misses), 2),
  }
}
export const owned = (profile, id) => profile.unlocked.includes(id)
export function odds(profile, box) {
  if (!box.box || profile.unlocked.length === birds.length) return 0
  return box.gold || box.goal === winSeeds || profile.misses > 0 ? 1 : box.silver ? 0.65 : 0.5
}
// A box without a bird always provides at least one first-level upgrade extra.
export const extraResources = { coins: 30, points: 10 }
function addBonus(prize) {
  return {
    ...prize,
    coins: prize.coins + extraResources.coins,
    points: prize.points + extraResources.points,
    bonus: true,
  }
}
export function previewReward(profile, index) {
  const prize = rewardAt(index)
  if (!prize.box) return prize
  if (profile.unlocked.length === birds.length) return addBonus(prize)
  const nextBox =
    index === profile.claimed || (index === profile.claimed + 1 && !rewardAt(profile.claimed).box)
  const guaranteed = prize.gold || index === 0 || (nextBox && odds(profile, prize) === 1)
  const base = 100 * odds({ ...profile, misses: 0 }, prize)
  return {
    ...prize,
    chance: guaranteed ? '100%' : !nextBox && prize.silver && index > 2 ? base + '–100%' : base + '%',
  }
}
// Free milestones, claimed in order. Coins and power points are guaranteed.
// The first chest fills the starter roster's missing habitat. Gold chests
// let the player choose a habitat, with no duplicates or consumed seeds.
export function remaining(profile, kind) {
  return birds.filter((b) => !owned(profile, b.id) && (!kind || b.kind === kind))
}
export function claim(profile, index, random = Math.random, kind = null) {
  if (index !== profile.claimed) return null
  let prize = rewardAt(index)
  if (profile.seeds < prize.goal) return null
  const focus = index === 0 ? 'ground' : prize.gold ? kind : null
  const matching = remaining(profile, focus)
  if (prize.gold && kind && !matching.length) return null
  const pool = matching.length ? matching : remaining(profile)
  if (prize.box && pool.length) {
    if (random() < odds(profile, prize)) {
      prize.bird = pool[Math.floor(random() * pool.length)].id
      profile.unlocked.push(prize.bird)
      profile.misses = 0
    } else profile.misses++
  }
  if (prize.box && prize.bird === undefined) prize = addBonus(prize)
  profile.claimed++
  profile.coins += prize.coins
  profile.points += prize.points
  return prize
}
export function cost(level) {
  return level >= maxLevel ? null : { coins: 30 + 20 * (level - 1), points: 10 + 6 * (level - 1) }
}
export function canUpgrade(profile, id) {
  const price = cost(profile.levels[id])
  return owned(profile, id) && !!price && profile.coins >= price.coins && profile.points >= price.points
}
export function upgrade(profile, id) {
  if (!canUpgrade(profile, id)) return false
  const price = cost(profile.levels[id])
  profile.coins -= price.coins
  profile.points -= price.points
  profile.levels[id]++
  return true
}
export function matchReward(profile) {
  let awarded = false
  return (player, winner, match) => {
    if (awarded) return 0
    let amount = 0
    if (match?.score) {
      if (!match.end) return 0
      if (match.teamWinner === -1) amount = 5
      else if (player.team === match.teamWinner) amount = winSeeds
      else if (player.kills > 0 || player.zoneTime >= 3 - 1e-6) amount = 2
    } else if (player.rank === 1 && winner?.id === player.id) amount = winSeeds
    else if (player.rank >= 2 && player.rank <= 5) amount = 5
    if (!amount) return 0
    awarded = true
    profile.seeds += amount
    return amount
  }
}
