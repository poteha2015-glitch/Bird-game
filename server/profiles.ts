import { DatabaseSync } from 'node:sqlite'
import { birds, progression as cfg, type Player, type Match } from '../src/game'
import { level, newProfile, type Delta, type Profile, type Change } from '../src/net'

const validItem = (id: number | undefined): id is number =>
  typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < cfg.items.length

// No client-supplied prices, deltas, match outcomes or gift rolls.
function edit(p: Profile, change: Change): boolean {
  if (!change || typeof change !== 'object') return false
  if ('name' in change) {
    if (typeof change.name !== 'string') return false
    const name = change.name.normalize('NFC').trim().replace(/\s+/gu, ' ')
    if (!/^[\p{L}\p{M}\p{N} _-]{1,18}$/u.test(name)) return false
    p.name = name
  } else if ('claim' in change) {
    const { claim, bird, item } = change
    if (!cfg.choices.includes(claim) || claim > p.fame || p.claimed.includes(claim)) return false
    if (p.birds.length < birds.length) {
      if (bird === undefined || !Number.isInteger(bird) || !birds[bird] || p.birds.includes(bird))
        return false
      p.birds.push(bird)
    } else if (p.items.length === cfg.items.length) {
      p.coins += cfg.giftCoins
    } else {
      if (!validItem(item) || p.items.includes(item)) return false
      p.items.push(item)
    }
    p.claimed.push(claim)
  } else if ('bird' in change) {
    if (!p.birds.includes(change.bird)) return false
    p.bird = change.bird
  } else if ('perk' in change) {
    const { perk, slot } = change
    if ((slot !== 0 && slot !== 1) || (perk !== 'brake' && perk !== 'lift')) return false
    if (level(p.xp[p.bird]) < cfg.perkLevels[slot]) return false
    p.perks[p.bird][slot] = perk
  } else if ('buy' in change) {
    const id = change.buy
    if (!validItem(id) || p.items.includes(id) || p.coins < cfg.items[id].price) return false
    p.coins -= cfg.items[id].price
    p.items.push(id)
  } else if ('equip' in change) {
    const id = change.equip
    if (!p.items.includes(id)) return false
    const off = p.equipped.includes(id)
    p.equipped = p.equipped.filter((x) => x % 3 !== id % 3)
    if (!off) p.equipped.push(id)
  } else return false
  return true
}

function reward(p: Profile, match: Match, player: Player, random: () => number): Delta {
  const won = match.winners.includes(p.id)
  const draw = match.winners.length === 0
  const { deliveries, returns, saves, tags, found, kills } = player.stats
  const survived = won && match.mode === 'hide' && match.it !== p.id
  const actions = deliveries + returns + saves + tags + found + kills + Number(survived)
  const delta: Delta = {
    xp: cfg.baseXp + Math.min(cfg.maxBonus, cfg.actionXp * actions),
    rank: Math.max(0, p.rank + (won ? cfg.win : draw ? cfg.draw : cfg.loss)) - p.rank,
    fame: cfg.fame + (won ? cfg.winFame : 0),
  }
  p.xp[player.bird] += delta.xp
  p.rank += delta.rank
  p.fame += delta.fame
  cfg.items.forEach((item, id) => {
    if (item.fame > 0 && p.fame >= item.fame && !p.items.includes(id)) p.items.push(id)
  })
  // Free attendance awards are granted automatically. Reading them is side-effect-free.
  if (p.games++ % cfg.giftEvery === 0) {
    const missing = birds.map((_, i) => i).filter((i) => !p.birds.includes(i))
    if (missing.length && random() < cfg.birdChance) {
      const bird = missing[Math.floor(random() * missing.length)]
      delta.gift = { game: p.games, bird }
      p.birds.push(bird)
    } else {
      delta.gift = { game: p.games, coins: cfg.giftCoins }
      p.coins += cfg.giftCoins
    }
    p.gifts.push(delta.gift)
  }
  return delta
}

export class Profiles {
  private db: DatabaseSync
  constructor(
    path: string,
    private random = Math.random,
  ) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS awards(
        match_id TEXT NOT NULL, player_id TEXT NOT NULL, delta TEXT NOT NULL,
        PRIMARY KEY(match_id,player_id)
      );
    `)
  }
  close() {
    this.db.close()
  }
  private save(profile: Profile) {
    this.db
      .prepare('INSERT INTO profiles VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data')
      .run(profile.id, JSON.stringify(profile))
  }
  get(id: string): Profile {
    const row = this.db.prepare('SELECT data FROM profiles WHERE id=?').get(id)
    if (row) return JSON.parse(row.data as string)
    const p = newProfile(id, 'Пилот ' + id.slice(0, 4).toUpperCase())
    this.save(p)
    return p
  }
  change(id: string, change: Change): Profile | undefined {
    const p = this.get(id)
    if (!edit(p, change)) return
    this.save(p)
    return p
  }
  // Match and account form a unique receipt. Save every profile plus every
  // receipt in the same transaction so a retry can replay the original deltas.
  settle(matchId: string, match: Match) {
    const result = new Map<string, Delta>()
    if (!match.done || match.aborted) return result
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const receipt = this.db.prepare('SELECT delta FROM awards WHERE match_id=? AND player_id=?')
      const record = this.db.prepare('INSERT INTO awards VALUES(?,?,?)')
      for (const player of match.players) {
        if (player.bot) continue
        const id = player.id
        const existing = receipt.get(matchId, id)
        if (existing) {
          result.set(id, JSON.parse(existing.delta as string))
          continue
        }
        const profile = this.get(id)
        const delta = reward(profile, match, player, this.random)
        record.run(matchId, id, JSON.stringify(delta))
        this.save(profile)
        result.set(id, delta)
      }
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
}
