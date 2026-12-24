import type { V } from './world'
export type Mode = 'eggs' | 'tag' | 'hide'
export const modeNames = { eggs: 'Кража яиц', tag: 'Догонялки', hide: 'Прятки' }
export const maps = ['Солнечная мельница', 'Город на крышах', 'Острова в облаках']
export const birds = [
  {
    name: 'Воробей',
    info: 'Легко тормозит. Уверенный полёт на любой высоте.',
    speed: 12,
    turn: 1,
    accel: 1,
    brake: 1.15,
    lift: 1,
    dive: 22,
    flap: 4.2,
  },
  {
    name: 'Ласточка',
    info: 'Крутые виражи и плавный разгон.',
    speed: 12,
    turn: 1.18,
    accel: 0.85,
    brake: 1,
    lift: 1,
    dive: 22,
    flap: 4.8,
  },
  {
    name: 'Сокол',
    info: 'Стремительное пике и широкие виражи.',
    speed: 12,
    turn: 0.89,
    accel: 1,
    brake: 1,
    lift: 1,
    dive: 25,
    flap: 3.1,
  },
  {
    name: 'Сова',
    info: 'Бесшумные взмахи и неспешный подъём.',
    speed: 12,
    turn: 1,
    accel: 1,
    brake: 1,
    lift: 0.88,
    dive: 22,
    flap: 2.6,
  },
  {
    name: 'Колибри',
    info: 'Зависает при торможении. Чуть медленнее на прямой.',
    speed: 11,
    turn: 1.1,
    accel: 1.1,
    brake: 1,
    lift: 1,
    dive: 22,
    flap: 11,
  },
]
export const rules = {
  hp: 100,
  dash: 6,
  dashTime: 0.3,
  dashCD: 4,
  attack: 5,
  attackCD: 1.6,
  damage: 30,
  diveDamage: 40,
  diveSpeed: 18,
  assistRange: 8,
  assistAngle: 25,
  assistMax: 15,
  respawn: 3,
  shield: 2,
  eggs: 3,
  carry: 0.9,
  ground: 8,
  golden: 60,
  eggsTime: 240,
  tagTime: 120,
  tagShield: 3,
  hideTime: 20,
  seekTime: 120,
  seekRange: 3,
}
export type Member = {
  id: string
  name: string
  bird: number
  team: number
  bot?: boolean
  brake?: number
  lift?: number
  equipped?: number[]
  special?: boolean
}
export type Input = {
  yaw: number
  pitch: number
  forward: number
  side: number
  up: boolean
  dive: boolean
  dash: boolean
  attack: boolean
}
export const neutral = (): Input => ({
  yaw: 0,
  pitch: 0,
  forward: 0,
  side: 0,
  up: false,
  dive: false,
  dash: false,
  attack: false,
})
export type Stats = {
  steals: number
  saves: number
  returns: number
  deliveries: number
  kills: number
  hits: number
  tags: number
  found: number
  itTime: number
}
export type Player = Member & {
  dashing: number
  winding: number
  attacking: number
  boost: number
  hover: number
  strike: number
  locked?: string
  landed: boolean
  pos: V
  vel: V
  yaw: number
  pitch: number
  bank: number
  hp: number
  dashCD: number
  attackCD: number
  respawn: number
  shield: number
  egg: number | null
  diving: boolean
  flapping: boolean
  braking: boolean
  sitting: boolean
  found: boolean
  stats: Stats
}
export type Egg = {
  rest: number
  delay: number
  id: number
  home: number
  state: 'home' | 'carried' | 'air' | 'ground' | 'scored'
  pos: V
  vel: V
  carrier: string | null
}
export type GameEvent = {
  time: number
  type: string
  id: string
  other?: string
  pos?: V
  home?: number
}
export type Match = {
  mode: Mode
  map: number
  players: Player[]
  eggs: Egg[]
  score: number[]
  gold: boolean
  time: number
  left: number
  it: string
  events: GameEvent[]
  done: boolean
  winners: string[]
  aborted: boolean
}

export const matchmaking = { min: 2, max: 8, gather: 10, vote: 12, countdown: 3 }
export const progression = {
  maxLevel: 10,
  xpStep: 100,
  baseXp: 25,
  actionXp: 5,
  maxBonus: 15,
  perkLevels: [3, 6],
  perkBonus: 0.025,
  maxPerk: 0.05,
  fame: 10,
  winFame: 5,
  choices: [30, 80, 150, 240],
  ranks: ['Птенец', 'Новичок', 'Пилот', 'Ас', 'Гроза небес', 'Легенда неба'],
  thresholds: [0, 60, 150, 300, 500, 800],
  win: 20,
  draw: 5,
  loss: -5,
  giftEvery: 3,
  birdChance: 0.2,
  giftCoins: 40,
  items: [
    { name: 'Алый шарф', price: 60, fame: 15 },
    { name: 'Янтарный след', price: 80, fame: 50 },
    { name: 'Малиновое перо', price: 100, fame: 100 },
    { name: 'Голубой шарф', price: 60, fame: 0 },
    { name: 'Морозный след', price: 80, fame: 0 },
    { name: 'Бирюзовое перо', price: 100, fame: 0 },
  ],
}

export const flight = {
  windup: 0.115,
  strikeTime: 0.2,
  hitRadius: 1.55,
  knockback: 7,
  radius: 0.4,
  maxPitch: 1.28,
  yawRate: 4.7,
  pitchRate: 4.5,
  idleSpeed: 7,
  slowSpeed: 1.2,
  liftSpeed: 8.7,
  divePitch: -0.84,
  energyLoss: 7,
  flowRadius: 2.8,
  flowLift: 7.5,
  hoverTime: 2,
  nestRadius: 2.25,
  eggRadius: 0.23,
  catchRadius: 1.45,
  gravity: 11.5,
  bounceDelay: 0.5,
  bounceSpeed: 6.5,
  tagRadius: 1.6,
  tagSpeed: 1.11,
  perchRange: 2.8,
}
