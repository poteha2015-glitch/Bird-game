import * as T from 'three'

const { cos, sin, abs, max, min } = Math
const TAU = Math.PI * 2
const sat = (x: number) => max(0, min(1, x))
const smooth = (n: number) => {
  const a = sat(n)
  return a * a * (3 - 2 * a)
}
function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Tileable, stratified granite. Cache pixels instead of the GPU texture so
// the game can dispose each scene independently, including voting previews.
let grain: Uint8Array | undefined
function relief(meadow = false) {
  const n = 128
  if (!grain) {
    const random = rng(1152)
    const noise = Float32Array.from({ length: n * n }, () => random() - 0.5)
    const at = (x: number, y: number, p: number) => noise[(x & (p - 1)) + 128 * (y & (p - 1))]
    const layer = (u: number, v: number, p: number) => {
      const x = Math.floor(u * p),
        y = Math.floor(v * p)
      const fx = smooth(u * p - x),
        fy = smooth(v * p - y)
      return (
        (at(x, y, p) * (1 - fx) + at(x + 1, y, p) * fx) * (1 - fy) +
        (at(x, y + 1, p) * (1 - fx) + at(x + 1, y + 1, p) * fx) * fy
      )
    }
    grain = new Uint8Array(n * n * 4)
    for (let i = 0; i < n * n; i++) {
      const u = (i % n) / n,
        v = Math.floor(i / n) / n
      const grit =
        0.45 * layer(u, v, 4) +
        0.26 * layer(u, v, 8) +
        0.3 * layer(u, v, 16) +
        0.25 * layer(u, v, 32) +
        0.19 * layer(u, v, 64) +
        0.22 * noise[i]
      const vein = sin(TAU * (3 * v + grit * 0.44) + 0.42 * sin(TAU * u))
      const value =
        255 * sat(0.74 + grit - 0.23 * smooth((-vein - 0.84) * 7) + 0.09 * smooth((vein - 0.74) * 6))
      grain.set([value, value, value, 255], i * 4)
    }
  }
  let data = grain
  if (meadow) {
    // Use green and gold tints sampled from the same multiscale noise.
    data = grain.slice()
    for (let i = 0; i < n * n; i++) {
      const v = grain[(i * 4 + 2568) % grain.length] / 255
      data[4 * i] = v * 255
      data[4 * i + 1] = v * 226 + 26
      data[4 * i + 2] = 165 + 64 * (1 - v)
    }
  }
  const map = new T.DataTexture(data, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Three static batches for the grass, woodland skyline and granite. Faces share vertices for rounded normals on each crag.
class Surface {
  points: number[] = []
  colors: number[] = []
  uv: number[] = []
  indices: number[] = []
  seams: [number, number][] = []
  vertex(x: number, y: number, z: number, tint: T.Color, light = 1, u = 0, v = 0) {
    this.points.push(x, y, z)
    this.colors.push(tint.r * light, tint.g * light, tint.b * light)
    this.uv.push(u, v)
    return this.points.length / 3 - 1
  }
  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, c, d, a)
  }
  finish(scene: T.Scene, texture?: 'stone' | 'grass') {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    if (texture) geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const n = geo.attributes.normal
    const a = new T.Vector3(),
      b = new T.Vector3()
    for (const [left, right] of this.seams) {
      a.fromBufferAttribute(n, left).add(b.fromBufferAttribute(n, right)).normalize()
      n.setXYZ(left, a.x, a.y, a.z)
      n.setXYZ(right, a.x, a.y, a.z)
    }
    const material = new T.MeshLambertMaterial({
      vertexColors: true,
      map: texture ? relief(texture === 'grass') : null,
    })
    const mesh = new T.Mesh(geo, material)
    mesh.name = texture ?? 'Alpine valley'
    mesh.renderOrder = texture ? 3 : 4
    scene.add(mesh)
    return mesh
  }
}

function mountains(field: Surface, lite: boolean) {
  // Rolling foothills and a more jagged distant range. Offset each contour
  // radially to give the ridgeline parallax when flying along the river.
  const random = rng(5297),
    treeTint = new T.Color(0x244945)
  for (let layer = 0; layer < 2; layer++) {
    const count = lite ? 384 : 512
    const base = layer ? 112 : 81
    const rows = [0, 0.39, 0.7, 0.9, 1]
    const tint = new T.Color(layer ? 0x77778e : 0x465b63)
    const summit = new T.Color(layer ? 0xc1ada0 : 0x8c8990)
    const hue = new T.Color()
    const begin = field.points.length / 3
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count
      const ridge =
        abs(sin(a * 4 + layer * 7 + sin(a * 9))) + 0.52 * abs(cos(a * 17 + layer)) + 0.21 * sin(a * 37)
      const valley = 1 - 0.31 * smooth((cos(a + 1.12) - 0.78) / 0.22)
      const jagged =
        1.42 * sin(52 * a + 2) + 0.98 * cos(79 * a) + 0.63 * sin(131 * a + layer) + 0.77 * sin(a * 193)
      const skyline = ((layer ? 21 : 8) + ridge * (layer ? 12 : 9) + jagged) * valley
      for (let j = 0; j < rows.length; j++) {
        const f = rows[j]
        const radius = base + 29 * f + 3 * sin(a * 7) + 4 * sin(a * 22 + f * 2) + 1.5 * sin(a * 39 + f)
        const y = -6 * (1 - f) + f * skyline + (1 - f) * f * 13 * sin(a * 19 + 3 * f)
        const color = hue.copy(tint).lerp(summit, smooth((y - (layer ? 31 : 17)) / 16))
        const here = field.vertex(
          radius * cos(a),
          y,
          radius * sin(a),
          color,
          0.84 + 0.15 * cos(29 * a + f),
        )
        if (!j) continue
        const next = begin + ((i + 1) % count) * rows.length + j
        field.quad(here - 1, next - 1, next, here)
      }
    }
    if (layer === 0) {
      // Distant wood line. Three overlapping branch fans per pine, flush
      // with the actual ridge vertices rather than intersecting the sky.
      for (let i = 0; i < count; i++) {
        const a = (i * TAU) / count
        const cluster = sin(a * 16) + cos(a * 31)
        const limit = cluster > 0.48 ? 3 : cluster < -0.65 ? 0 : 1
        for (let tier = 0; tier < limit; tier++) {
          const idx = 3 * (begin + i * rows.length + 4 - tier)
          const x = field.points[idx],
            z = field.points[idx + 2],
            y = field.points[idx + 1] - 0.65
          const h = 2 + random() * 5,
            width = h * 0.22
          for (let j = 0; j < 3; j++) {
            const Y = y + h * j * 0.26,
              w = width * (1 - 0.22 * j)
            const n = field.vertex(x - w * sin(a), Y, z + w * cos(a), treeTint, 0.78)
            field.vertex(x, Y + h * 0.5, z, treeTint, 1.52)
            field.vertex(x + w * sin(a), Y, z - w * cos(a), treeTint, 0.9)
            field.indices.push(n, n + 1, n + 2)
          }
        }
      }
    }
  }
}

function ground(x: number, z: number) {
  const reach = max(abs(x) - 60, abs(z) - 54)
  if (reach <= 0) return 2
  // Continue the channel from the playable banks and taper it above the bend.
  const taper = smooth((abs(z) - 64) / 25)
  const river = smooth((abs(x + 3.1 * sin((abs(z) - 54) * 0.17)) - 5 + 13 * taper) / 5)
  const hills =
    8 +
    4.1 * sin(0.142 * x + cos(0.23 * z)) +
    3.9 * cos(0.23 * z + 0.17 * x) +
    1.4 * sin(0.57 * x - 0.21 * z)
  return -2 + river * (4 + smooth(reach / 35) * hills)
}

function meadows(field: Surface, lite: boolean) {
  const width = 108
  const gap = lite ? 6 : 3
  const n = (width * 2) / gap + 1
  const near = new T.Color(0x759d4b),
    far = new T.Color(0x395c52),
    tint = new T.Color()
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = i * gap - width,
        z = j * gap - width
      // Overlap the last strip with the playable grass, keeping its far
      // edge uneven instead of leaving a straight seam at the play limit.
      const offset = max(abs(x) - 60, abs(z) - 54)
      let h = ground(x, z)
      if (offset < 0) h = 1.74
      if (offset === 0) h = abs(x) < 7 ? -2 : 2.22 + 0.16 * cos(0.78 * x + 0.37 * z)
      const hue = tint.copy(near).lerp(far, smooth(max(abs(x) - 60, abs(z) - 54) * 0.034))
      const index = field.vertex(
        x,
        h,
        z,
        hue,
        1.14 + 0.15 * cos(0.27 * x + 0.41 * z) + 0.12 * cos(0.61 * x),
        (x * 0.61 + z * 0.8) / 12,
        (x * 0.8 - z * 0.61) / 12,
      )
      const inset = max(abs(x - gap / 2) - 60, abs(z - gap / 2) - 54)
      if (!i || !j || inset < -gap || (inset < 0 && abs(x - gap / 2) < 10)) continue
      field.quad(index - n - 1, index - n, index, index - 1)
    }
}

// Sample the rendered triangles, including on the low-resolution mesh.
function footing(x: number, z: number, lite: boolean) {
  const size = lite ? 6 : 3
  const x0 = Math.floor(x / size) * size,
    z0 = Math.floor(z / size) * size
  const dx = (x - x0) / size,
    dz = (z - z0) / size
  return (
    (1 - max(dx, dz)) * ground(x0, z0) +
    min(dx, dz) * ground(x0 + size, z0 + size) +
    max(0, dz - dx) * ground(x0, z0 + size) +
    max(0, dx - dz) * ground(x0 + size, z0)
  )
}

type Outcrop = [x: number, z: number, width: number, depth: number, height: number]
const peaks: Outcrop[] = [
  [-59, -15, 6, 6, 18],
  [-57, 14, 9, 7, 9],
  [-64, 44, 5, 8, 16],
  [-41, 60, 8, 6, 11],
  [-19, 65, 5, 6, 16],
  [18, 57, 6, 7, 8],
  [41, 66, 8, 7, 14],
  [61, 30, 7, 6, 16],
  [58, -2, 7, 10, 9],
  [64, -33, 5, 5, 19],
  [38, -62, 9, 7, 9],
  [20, -71, 5, 5, 15],
  [-21, -60, 7, 5, 8],
  [-44, -67, 6, 9, 19],
]

function rocks(surface: Surface, lite: boolean, preview: boolean) {
  const random = rng(73617)
  function crag(x: number, z: number, width: number, depth: number, height: number, spire: boolean) {
    const y = footing(x, z, lite)
    const broad = width > 3
    const n = broad ? (lite ? 9 : 14) : 6
    const bands = spire
      ? [1, 0.86, 0.96, 0.8, 0.82, 0.59, 0.48, 0.28, 0.05]
      : broad
        ? [1, 0.98, 0.89, 0.92, 0.79, 0.69, 0.38]
        : [1, 0.9, 0.51]
    const lean = (random() - 0.5) * width * 0.48
    const base = new T.Color(0x69728a).lerp(new T.Color(0x9c9084), random() * 0.72)
    const tilt = (random() - 0.5) * 0.37
    const shape = Array.from({ length: n }, () => 0.75 + random() * 0.35)
    const repeat = max(1, Math.round((width + depth) * 0.46))
    const begin = surface.points.length / 3
    const top = surface.vertex(x + lean, y + height, z, base, 1.05, 0.5, (height + y) * 0.22)
    for (let i = 0; i <= n; i++) {
      const a = (TAU * i) / n
      for (let j = 0; j < bands.length; j++) {
        const f = j / (bands.length - 1)
        const r = bands[j] * (shape[i % n] + 0.09 * sin(3 * a + j * 2.7))
        const X = x + width * r * cos(a) + lean * f,
          Z = z + depth * r * sin(a)
        const H = y - 1.6 + f * (1.6 + height * 0.94) + width * r * tilt * sin(a) + 0.11 * cos(5 * a + j)
        const id = surface.vertex(
          X,
          j === 0 ? min(H, footing(X, Z, lite) - 0.57) : H,
          Z,
          base,
          0.27 + 0.79 * f + 0.24 * sin(a * 5 + j * 0.7),
          (repeat * i) / n,
          (H + 0.36 * cos(a * 3)) * 0.22,
        )
        if (!i) continue
        const prev = id - bands.length
        if (j) surface.quad(prev - 1, prev, id, id - 1)
        if (j === bands.length - 1) surface.indices.push(prev, top, id)
      }
    }
    for (let i = 0; i < bands.length; i++)
      surface.seams.push([begin + 1 + i, begin + 1 + i + n * bands.length])
  }
  // Lower broken rocks run down both sides of the stream at the head of the valley.
  for (const side of [-1, 1]) {
    for (const bank of [-1, 1]) {
      const z = side * 72
      for (let i = 0; i < 4; i++) {
        const x = bank * (4.45 + i * 2.7)
        crag(x, z + 3.4 * sin(i * 1.7), 2.6, 2.1, 1.7 + 1.8 * random(), false)
      }
    }
  }
  for (const s of [-1, 1]) {
    crag(1, 73 * s, 5.6, 4.2, 5.4, false)
    crag(5.2, 69 * s, 4.3, 4, 4.9, false)
    crag(-5.3, 77 * s, 5.1, 4, 4.1, false)
    crag(-8, 66 * s, 5.78, 4, 3.8, false)
    for (let j = 0; j < 8; j++) {
      const X = (j % 2 ? 1 : -1) * (6.6 + random() * 2.9)
      crag(X, s * (52 + 1.55 * j), 1.25, 1.33, 1 + random(), false)
    }
  }
  for (const [x, z, width, depth, h] of peaks) {
    crag(x, z, width, depth, h, h > 13)
    const side = abs(x) > abs(z)
    const count = preview ? 2 : lite ? 4 : 8
    for (let i = 0; i < count; i++) {
      const r = i === 0 ? width * 0.57 : i === 1 ? depth * 0.48 : 0.65 + 2 * random()
      const offset = (i % 2 ? 1 : -1) * ((side ? depth : width) * 0.91 + random() * 5)
      const u = side ? x : z
      const t = Math.sign(u) * max(48 + r * 1.35, abs(u) - random() * 8)
      const X = side ? t : x + offset,
        Z = side ? z + offset : t
      if (abs(X) > 10) crag(X, Z, r, r * 0.79, r * (0.58 + random() * 0.97), false)
    }
  }
}

function pines(field: Surface, lite: boolean, preview: boolean) {
  const random = rng(5515)
  const bark = new T.Color(0x523c37),
    dark = new T.Color(0x163f3d),
    light = new T.Color(0x4f744c)
  const count = preview ? 60 : lite ? 121 : 205
  for (let i = 0; i < count; i++) {
    const a = (TAU * (i + random())) / count
    const radius = 1 + (i % 3 === 0 ? random() * 0.11 - 0.07 : random() * 0.55)
    const u = radius / max(abs(cos(a)) / 60, abs(sin(a)) / 54)
    const x = u * cos(a),
      z = u * sin(a)
    if (abs(x) < 11 || peaks.some(([X, Z, w, d]) => Math.hypot((x - X) / w, (z - Z) / d) < 1.02))
      continue
    const y = footing(x, z, lite) - 1
    const height = 4.2 + random() * 8.9
    const spread = height * (0.122 + random() * 0.087)
    const tint = dark.clone().lerp(light, random())
    const tiers = radius < 1.17 ? (lite ? 5 : 7) : 4
    const branches = tiers === 7 ? 16 : tiers === 5 ? 10 : 8
    const lean = (random() - 0.5) * 1.25
    if (!preview && radius < 1.18) {
      const base = field.vertex(x, y + 1.034, z, dark, 0.72)
      for (let k = 0; k < 8; k++) {
        const X = x + spread * 1.07 * cos((TAU * k) / 8),
          Z = z + spread * 0.9 * sin((TAU * k) / 8)
        const id = field.vertex(X, footing(X, Z, lite) + 0.036, Z, light, 0.76)
        field.indices.push(id, base, base + 1 + ((k + 1) % 8))
      }
    }
    const bottom = field.points.length / 3
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4
      const t = field.vertex(x + 0.19 * cos(a), y, z + 0.19 * sin(a), bark)
      field.vertex(x + 0.11 * cos(a), y + height * 0.68, z + 0.11 * sin(a), bark)
      const next = bottom + 2 * ((i + 1) % 4)
      field.quad(t, t + 1, next + 1, next)
    }
    for (let j = 0; j < tiers; j++) {
      const f = j / tiers
      const h = height * (0.28 + f * 0.59)
      const reach = spread * (1.02 - 0.75 * f)
      const apex = field.vertex(
        x + lean * f,
        y + (j === tiers - 1 ? height : h + height * 0.255),
        z,
        tint,
        1.3 + 0.38 * f,
      )
      for (let k = 0; k < branches; k++) {
        const a = (k * TAU) / branches + j * 1.6
        const r = reach * (k % 2 ? 0.38 : 1) * (0.64 + 0.62 * random())
        const id = field.vertex(
          x + lean * f + r * cos(a),
          y + h + (k % 2 ? 0.61 : -0.25) + 0.38 * sin(5 * a),
          z + r * sin(a),
          tint,
          0.56 + 0.42 * f,
        )
        field.indices.push(id, apex, apex + 1 + ((k + 1) % branches))
      }
    }
  }
}

export function valley(scene: T.Scene, lite: boolean, preview: boolean) {
  const land = new Surface(),
    stone = new Surface(),
    grass = new Surface()
  mountains(land, lite)
  meadows(grass, lite)
  pines(land, lite, preview)
  rocks(stone, lite, preview)
  land.finish(scene)
  grass.finish(scene, 'grass').receiveShadow = !lite
  const granite = stone.finish(scene, 'stone')
  granite.castShadow = granite.receiveShadow = !lite
}
