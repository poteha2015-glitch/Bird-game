// Coordinates are in metres. Shared by the server, local bots, camera and level renderer.
export type V = { x: number; y: number; z: number }
export type Box = { min: V; max: V }
export type World = {
  nests: V[]
  gold: V
  boxes: Box[]
  flows: V[]
  perches: V[]
  limit: number
  height: number
  water: number
}
export type Tree = V & { size: number }
export type House = V & { w: number; h: number; d: number; attic: boolean }
export type Layout = World & {
  land: Box[]
  trees: Tree[]
  houses: House[]
  spans: Box[]
  rings: V[]
  chimneys: Box[]
}
function v(x: number, y: number, z: number): V {
  return { x, y, z }
}
function level(id: number): Layout {
  const w: Layout = {
    limit: 46,
    height: id === 2 ? 36 : 30,
    water: 0,
    nests: [],
    gold: v(0, id === 0 ? 3.8 : id === 1 ? 10 : 17, 0),
    boxes: [],
    flows: [],
    perches: [],
    land: [],
    trees: [],
    houses: [],
    spans: [],
    rings: [],
    chimneys: [],
  }
  const box = (x: number, bottom: number, z: number, width: number, top: number, depth: number) => {
    const b = { min: v(x - width / 2, bottom, z - depth / 2), max: v(x + width / 2, top, z + depth / 2) }
    w.boxes.push(b)
    return b
  }
  function tree(x: number, y: number, z: number, size: number) {
    w.trees.push({ x, y, z, size })
    box(x, y, z, 0.95 * size, y + 5.25 * size, 0.95 * size)
    w.perches.push(v(x + 1.55 * size, y + 4.0 * size + 0.46, z))
  }
  function house(x: number, y: number, z: number, width: number, h: number, d: number, attic: boolean) {
    w.houses.push({ x, y, z, w: width, h, d, attic })
    box(x, y, z, width, y + h, d)
    if (attic) {
      box(x - width * 0.46, y + h, z, width * 0.08, y + h + 3, d)
      box(x + width * 0.46, y + h, z, width * 0.08, y + h + 3, d)
      w.perches.push(v(x, y + h + 0.53, z))
    }
    const eave = y + h + (attic ? 3 : 0)
    box(x, eave - 0.15, z, width + 0.5, eave + 1, d + 0.5)
    box(x, eave + 1, z, width * 0.55, eave + 2.35, d + 0.5)
    if (id === 1) {
      w.chimneys.push(box(x + Math.sign(z) * width * 0.28, eave + 0.8, z, 0.95, eave + 4.25, 0.95))
      w.flows.push(v(x + Math.sign(z) * width * 0.28, eave + 4.25, z))
    }
  }
  // Opposite halves are rotations of one another so shortest routes are symmetric.
  for (const s of [1, -1]) {
    w.nests.push(
      v(-16 * s, id === 0 ? 6 : id === 1 ? 10 : 15, 32 * s),
      v(16 * s, id === 0 ? 6 : id === 1 ? 10 : 21, 32 * s),
    )
    if (id === 0) {
      // A bend in the channel, stepped banks and orchard trails.
      for (let j = -4; j <= 4; j++) {
        const edge = [8, 9, 10, 9, 8, 7, 6, 7, 8][j + 4]!
        w.land.push(box((s * (60 + edge)) / 2, -2, s * j * 12, 60 - edge, 2, 12))
      }
      box(24 * s, 2, 32 * s, 6.6, 15, 6.6)
      box(24 * s, 15, 32 * s, 4.6, 19.5, 4.6)
      w.flows.push(v(24 * s, 16, 32 * s), v(14 * s, 2, 12 * s))
      for (const [x, z, r] of [
        [-21, 25, 0.97],
        [-11, 27, 0.83],
        [-20, 40, 1.16],
        [-26, 37, 1.2],
        [-29, 19, 1.12],
        [-35, 30, 0.97],
        [-24, 9, 0.84],
        [36, 19, 1.38],
        [12, 42, 1.1],
        [12, 18, 0.75],
        [33, 41, 0.85],
      ]) {
        tree(x * s, 2, z * s, r)
      }
      house(34 * s, 2, 8 * s, 8, 4, 7, false)
      house(-39 * s, 2, 17 * s, 7, 5, 8, true)
      house(36 * s, 2, 32 * s, 7, 4, 8, false)
      // Broad central arch, with a collision lip following its curve.
      box(12 * s, 0, 0, 10, 8.85, 5.6)
      for (let j = 0; j < 7; j++) {
        const t = (j + 0.5) / 7
        box((j + 0.5) * s, 2 + 5 * Math.sqrt(1 - t * t), 0, 1, 8.85, 5.6)
      }
      for (let j = 0; j < 5; j++) box((18 + j * 2) * s, 2, 0, 2, 8.1 - 1.3 * j, 5.6)
      w.perches.push(v(9 * s, 9.3, 1.9 * s))
    } else if (id === 1) {
      for (const [x, z, h, attic] of [
        [-29, 34, 8, 1],
        [-29, 19, 14, 0],
        [-13, 17, 6, 1],
        [0, 26, 4, 0],
        [0, 40, 8, 1],
        [28, 34, 12, 1],
        [15, 17, 10, 0],
        [30, 11, 7, 1],
        [-40, 7, 9, 0],
        [38, 24, 7, 0],
      ]) {
        house(s * x, 1, s * z, 9, h, 9, !!attic)
      }
      tree(6 * s, 1, 11 * s, 1.2)
      tree(20 * s, 1, 40 * s, 0.87)
      tree(-21 * s, 1, 7 * s, 1.4)
      w.chimneys.push(box(24 * s, 1, 0, 6, 19, 6))
      box(24 * s, 19, 0, 3.8, 24, 3.8)
    } else {
      for (const [x, z, r, top] of [
        [-18, 33, 8, 10],
        [18, 33, 8, 16],
        [0, 12, 5, 8],
        [32, 9, 6.5, 19],
        [-31, 18, 4, 7],
        [-13, 7, 4, 12],
        [13, 7, 4, 12],
        [-38, 39, 4, 18],
      ]) {
        w.land.push(box(s * x, -4, s * z, 2 * r, top, 2 * r))
        if (r >= 5) tree(s * (x + Math.sign(x || 1) * (r === 8 ? 4.8 : 3)), top, s * (z + 2), 0.87)
      }
      for (let j = 0; j < 10; j++) {
        const y = 10 + j * 0.6 - 3 * Math.sin((j * Math.PI) / 10)
        w.spans.push(box((-9 + j * 2) * s, y - 0.45, 33 * s, 2, y + 0.2, 3))
      }
      w.flows.push(v(22 * s, 1, 21 * s), v(-6 * s, 1, 24 * s))
      const ring = v(0, 17, 12 * s)
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        box(
          5.5 * Math.cos(a),
          ring.y + 5.5 * Math.sin(a) - 0.72,
          ring.z,
          1.44,
          ring.y + 5.5 * Math.sin(a) + 0.72,
          1.35,
        )
      }
      w.rings.push(ring)
      w.perches.push(v(0, 23.75, ring.z))
    }
  }
  if (id === 1) w.land.push(box(0, -1, 0, 115, 1, 115))
  return w
}
export const worlds: Layout[] = [level(0), level(1), level(2)]
