import { maps, matchmaking as cfg, type Mode } from '../src/game'
import type { Queue, Vote } from '../src/net'

interface Line {
  mode: Mode
  ids: string[]
  end: number | null
}
interface Ballot extends Line {
  votes: Map<string, number>
  end: number
}
export interface Start {
  mode: Mode
  ids: string[]
  map: number
}

function tally(b: Ballot) {
  const count = maps.map(() => 0)
  for (const id of b.ids) {
    const map = b.votes.get(id)
    if (map !== undefined) count[map]++
  }
  return count
}

// A profile is in at most one line or ballot. Absolute times are in seconds
// on the monotonic server clock, not a client's wall clock.
export class Matchmaker {
  private lines = new Map<Mode, Line>()
  private ballots = new Set<Ballot>()
  private waiting = new Map<string, Line | Ballot>()

  has(id: string) {
    return this.waiting.has(id)
  }

  join(id: string, mode: Mode, now: number) {
    if (this.has(id)) return
    const line = this.lines.get(mode) ?? { mode, ids: [] as string[], end: null }
    this.lines.set(mode, line)
    line.ids.push(id)
    this.waiting.set(id, line)
    this.gather(line, now)
  }

  restore(mode: Mode, ids: string[], now: number) {
    const line = this.lines.get(mode)!
    line.ids.unshift(...ids)
    for (const id of ids) this.waiting.set(id, line)
    this.gather(line, now)
  }

  private gather(line: Line, now: number) {
    if (line.ids.length < cfg.min) {
      line.end = null
      return
    }
    line.end ??= now + cfg.gather
    if (line.ids.length < cfg.max && line.end > now) return
    let size = Math.min(cfg.max, line.ids.length)
    if (line.mode === 'eggs') size -= size % 2
    const ballot: Ballot = {
      mode: line.mode,
      ids: line.ids.splice(0, size),
      votes: new Map(),
      end: now + cfg.vote,
    }
    this.ballots.add(ballot)
    for (const id of ballot.ids) this.waiting.set(id, ballot)
    line.end = null
    this.gather(line, now)
  }

  leave(id: string, now: number) {
    const group = this.waiting.get(id)
    if (!group) return
    group.ids.splice(group.ids.indexOf(id), 1)
    this.waiting.delete(id)
    if ('votes' in group) {
      group.votes.delete(id)
      if (!group.ids.length) this.ballots.delete(group)
      else this.balance(group, now)
    } else this.gather(group, now)
  }

  private balance(ballot: Ballot, now: number) {
    if (ballot.ids.length >= cfg.min && (ballot.mode !== 'eggs' || ballot.ids.length % 2 === 0))
      return true
    const line = this.lines.get(ballot.mode)!
    const replacement = line.ids.shift()
    if (replacement) {
      ballot.ids.push(replacement)
      this.waiting.set(replacement, ballot)
    } else {
      this.ballots.delete(ballot)
      line.ids.unshift(...ballot.ids)
      for (const id of ballot.ids) this.waiting.set(id, line)
    }
    this.gather(line, now)
    return Boolean(replacement)
  }

  vote(id: string, map: number) {
    const group = this.waiting.get(id)
    if (!group || !('votes' in group) || !Number.isInteger(map) || !maps[map]) return
    group.votes.set(id, map)
  }

  view(id: string, now: number): Queue | Vote | undefined {
    const group = this.waiting.get(id)
    if (!group) return
    const { mode, ids, end } = group
    const count = ids.length
    const seconds = end === null ? null : Math.max(0, Math.ceil(end - now))
    if ('votes' in group)
      return { mode, count, seconds: seconds!, mine: group.votes.get(id) ?? null, votes: tally(group) }
    return { mode, count, seconds }
  }

  advance(now: number): Start[] {
    const starts: Start[] = []
    for (const line of this.lines.values()) this.gather(line, now)
    for (const ballot of this.ballots) {
      if (ballot.end > now || !this.balance(ballot, now)) continue
      const scores = tally(ballot)
      const best = Math.max(...scores)
      const leaders = scores.map((_, i) => i).filter((i) => scores[i] === best)
      const map = leaders[Math.floor(Math.random() * leaders.length)]
      for (const id of ballot.ids) this.waiting.delete(id)
      this.ballots.delete(ballot)
      starts.push({ mode: ballot.mode, ids: ballot.ids, map })
    }
    return starts
  }
}
