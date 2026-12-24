import type { Input, Match, Member, Mode } from './game'

export type Gift = { game: number; bird?: number; coins?: number }
export type Perk = 'lift' | 'brake'
export interface Profile {
  id: string
  name: string
  bird: number
  birds: number[]
  xp: number[]
  perks: (Perk | null)[][]
  fame: number
  rank: number
  coins: number
  games: number
  gifts: Gift[]
  claimed: number[]
  items: number[]
  equipped: number[]
}
export type Change =
  | { name: string }
  | { bird: number }
  | { perk: Perk; slot: 0 | 1 }
  | { claim: number; bird?: number; item?: number }
  | { buy: number }
  | { equip: number }

export interface Delta {
  xp: number
  rank: number
  fame: number
  gift?: Gift
}
export interface Online {
  lobby: number
  queue: number
  match: number
  birds: Member[]
}
export interface Queue {
  mode: Mode
  count: number
  seconds: number | null
}
export interface Vote extends Queue {
  seconds: number
  votes: number[]
  mine: number | null
}
export interface State {
  match: Match
  countdown: number
}
export interface Result {
  match: Match
  delta: Delta
}

export interface ClientEvents {
  rematch: () => void
  join: (mode: Mode) => void
  vote: (map: number) => void
  input: (input: Input) => void
  change: (change: Change) => void
  train: (active: boolean) => void
  leave: () => void
}
export interface ServerEvents {
  profile: (profile: Profile) => void
  online: (online: Online) => void
  queue: (waiting: Queue) => void
  vote: (vote: Vote) => void
  state: (state: State) => void
  result: (result: Result) => void
  notice: (message: string) => void
  lobby: () => void
}

import { birds, progression as cfg } from './game'

export function newProfile(id = 'local', name = 'Пилот'): Profile {
  return {
    id,
    name,
    bird: 0,
    birds: [0],
    xp: birds.map(() => 0),
    perks: birds.map(() => cfg.perkLevels.map(() => null)),
    fame: 0,
    rank: 0,
    coins: 0,
    games: 0,
    gifts: [],
    claimed: [],
    items: [],
    equipped: [],
  }
}

export const rankIndex = (points: number) => cfg.thresholds.filter((n) => points >= n).length - 1
export const level = (xp: number) => Math.min(cfg.maxLevel, 1 + Math.floor(xp / cfg.xpStep))
export function member(p: Profile, team = 0): Member {
  const count = (perk: Perk) => p.perks[p.bird].filter((x) => x === perk).length
  return {
    id: p.id,
    name: p.name,
    bird: p.bird,
    team,
    equipped: p.equipped,
    brake: Math.min(cfg.maxPerk, count('brake') * cfg.perkBonus),
    lift: Math.min(cfg.maxPerk, count('lift') * cfg.perkBonus),
    special: level(p.xp[p.bird]) >= cfg.maxLevel,
  }
}
