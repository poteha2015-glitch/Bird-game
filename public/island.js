import { stanceHeight } from './gait.js'
import { contact } from './altitude.js'

// Coordinates are shared by the authoritative simulation, the renderer and the map.
// X is east, Y is south, h is the altitude above the sea.
export const size = 3600,
  mid = size / 2,
  arena = 485,
  plaza = 49,
  segments = 216
const stride = segments + 1
export const mix = (a, b, f) => a + (b - a) * f
export function smooth(a, b, t) {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
export function hash(x, y) {
  let h = (Math.imul(x, 33552479) ^ Math.imul(y, 2067923)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, y - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

export function biome(x, y) {
  return (
    (x + 112 * Math.sin(y * 0.007) + 64 * Math.cos(y * 0.014) > mid ? 1 : 0) +
    (y + 95 * Math.cos(x * 0.008) + 45 * Math.sin(x * 0.013) > mid ? 2 : 0)
  )
}
function mountain(x, y, cx, cy, r) {
  return Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r) ** 1.55
}
function elevation(x, y) {
  const d = Math.hypot(x - mid, y - mid)
  if (d < arena + 16) return plaza
  const u = x - mid,
    v = y - mid,
    theta = Math.atan2(v, u)
  const n = noise(x / 331, y / 331),
    m = noise(x / 120, y / 120)
  const island = 1560 + 112 * Math.sin(5 * theta) + 71 * Math.sin(9 * theta) + 180 * (m - 0.5)
  let h = 40 + (n - 0.38) * 123 + (m - 0.5) * 35 + 10 * noise(x / 51, y / 51)
  // Snow massif in the southwest, a ridgeline to the north and desert mesas.
  const peaks =
    mountain(x, y, 820, 2650, 635) + mountain(x, y, 1310, 3040, 550) + mountain(x, y, 545, 2240, 416)
  h += peaks * (360 + 130 * m) + 220 * mountain(x, y, 720, 1080, 475) + 204 * mountain(x, y, 1570, 483, 645)
  h += 160 * smooth(0.25, 0.62, mountain(x, y, 2870, 2350, 454) + mountain(x, y, 2340, 3020, 493))
  // A winding channel from the forest, and a chain of tropical islands.
  const stream = Math.abs(y - (1380 + 138 * Math.sin(x * 0.006) + 45 * Math.sin(x * 0.017)))
  if (x < 1510) h = mix(-13, h, smooth(38, 181, stream))
  const bay = smooth(-260, 440, u) * smooth(190, -280, v)
  const isle =
    mountain(x, y, 2640, 930, 372) + mountain(x, y, 2280, 560, 270) + mountain(x, y, 2970, 1490, 404)
  h = mix(h, -53 + 44 * n + 18 * (m - 0.5) + isle * 185, bay)
  h = mix(-82, h, smooth(-125, 183, island - d))
  return mix(plaza, h, smooth(arena + 16, arena + 233, d))
}
export const heights = new Float32Array(stride * stride)
for (let j = 0; j <= segments; j++)
  for (let i = 0; i <= segments; i++)
    heights[j * stride + i] = elevation((i * size) / segments, (j * size) / segments)

export function height(x, y) {
  const u = Math.min(segments - 0.0001, Math.max(0, (x * segments) / size)),
    v = Math.min(segments - 0.0001, Math.max(0, (y * segments) / size))
  const i = Math.floor(u),
    j = Math.floor(v),
    offset = i + j * stride
  return mix(
    mix(heights[offset], heights[offset + 1], u - i),
    mix(heights[offset + stride], heights[offset + stride + 1], u - i),
    v - j,
  )
}
export const ground = (x, y) => Math.max(0, height(x, y))
export const altitude = (p) =>
  ground(p.x, p.y) +
  (p.landing ? mix(94, stanceHeight(p), p.landing) : 94) +
  (p.swimming ? (8 - stanceHeight(p)) * contact(p) : 0) +
  (p.lift || 0) * 125
export function coverHeight(r) {
  return [2.83, 3.8, 3.8, 1.76, 2, 1.92, 3.3, 1.86, 2.38, 4.7, 4.4, 3.1][r.type] * r.r
}
export const landmarks = [
  { x: 2650, y: 910, r: 55, type: 9 }, // lighthouse
  { x: 1225, y: 935, r: 48, type: 10 }, // watchtower
  { x: 1110, y: 2640, r: 48, type: 10 },
  { x: 2560, y: 2235, r: 53, type: 11 }, // sun temple
]
