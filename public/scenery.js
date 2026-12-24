import * as T from 'three'
import { Batch } from './shapes.js'
import { rng, rocks } from './world.js'
import { size, mid, arena, biome, height, ground, coverHeight, noise } from './island.js'

function tower(b, x, y, z, r, h, light) {
  const stone = light ? 0xffefe1 : 0x9e9082,
    trim = light ? 0xc04535 : 0x615044,
    roof = light ? 0xbc3320 : 0x3e5470
  const lift = (k) => [x, y + h * k, z]
  b.tube(stone, lift(-0.21), lift(0.78), r, r * 0.63, light ? 18 : 8)
  for (const k of [0.1, 0.32, 0.55, 0.72]) {
    const radius = r * (0.97 - 0.35 * k)
    b.tube(trim, lift(k), lift(k + (light ? 0.081 : 0.026)), radius, radius * 0.98, 16)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + k
      b.box(
        0x282e3a,
        x + Math.cos(a) * radius * 0.925,
        y + h * (k + 0.11),
        z + Math.sin(a) * radius * 0.925,
        r * 0.21,
        h * 0.072,
        r * 0.1,
        [0, Math.PI / 2 - a, 0],
      )
    }
  }
  b.tube(trim, lift(0.76), lift(0.81), r * 0.9, r * 0.9, 16)
  b.tube(light ? 0xffca50 : 0x343448, lift(0.81), lift(0.97), r * 0.54, r * 0.52, 12)
  for (let i = 0; i < 10; i++) {
    const a = (2 * Math.PI * i) / 10
    b.box(
      0x422933,
      x + Math.cos(a) * r * 0.58,
      y + h * 0.89,
      z + Math.sin(a) * r * 0.58,
      r * 0.063,
      h * 0.18,
      r * 0.063,
    )
  }
  b.tube(roof, lift(0.96), lift(1.13), r * 0.87, 1, 12)
  b.tube(0x835029, lift(1.1), lift(1.29), 2)
  b.tri([x, y + h * 1.29, z], [x + r, y + h * 1.21, z + 9], [x, y + h * 1.16, z], 0xf64437, 0xff8844)
}
function temple(b, x, y, z, r, h) {
  for (let i = 0; i < 7; i++) {
    const side = r * (2.55 - i * 0.18)
    b.box(i % 2 ? 0xd59359 : 0xe6b973, x, y + h * (i * 0.07 - 0.013), z, side, h * 0.115, side)
  }
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      b.tube(
        0xe4b45c,
        [x + i * r * 0.45, y + h * 0.41, z + j * r * 0.45],
        [x + i * r * 0.45, y + h * 0.94, z + j * r * 0.45],
        r * 0.14,
        r * 0.12,
        8,
      )
  b.box(0xab6538, x, y + h * 0.95, z, r * 1.62, 14, r * 1.62)
  b.tube(0xf9cb79, [x, y + h, z], [x, y + h * 1.35, z], r * 0.97, 0, 4)
}

function conifer(b, x, y, z, h, snow, rand, small = false) {
  const w = h * (0.22 + rand() * 0.1)
  if (!small) b.tube(0x69402c, [x, y - 8, z], [x, y + h * 0.8, z], h * 0.057, h * 0.014, 7)
  const layers = small ? 3 : 7,
    steps = small ? 7 : 21
  const sun = snow ? 0xf9ffff : rand() > 0.5 ? 0x698739 : 0x469361,
    shade = snow ? 0x6485a9 : 0x123932
  for (let i = 0; i < layers; i++) {
    const t = i / layers,
      base = h * (0.17 + 0.77 * t),
      radius = w * (1 - t * 0.87)
    let prev, first
    for (let j = 0; j <= steps; j++) {
      const angle = (Math.PI * 2 * j) / steps + i * 3.1
      const d = radius * (0.75 + rand() * 0.35)
      const point =
        j === steps
          ? first
          : [x + d * Math.cos(angle), y + base + rand() * h * 0.06, z + Math.sin(angle) * d]
      if (j === 0) first = point
      if (prev)
        b.tri(
          prev,
          [x, y + Math.min(h, base + h * (small ? 0.39 : 0.35)), z],
          point,
          snow ? 0xb8cdea : shade,
          sun,
          rand() > 0.6 ? sun : shade,
        )
      prev = point
    }
  }
}
function palm(b, x, y, z, h, rand) {
  const p = [x + 16, y + h * 0.81, z - 6]
  b.tube(0x925232, [x, y - 12, z], p, h * 0.075, h * 0.034, 10)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39,
      c = Math.cos(a),
      s = Math.sin(a),
      l = (0.43 + rand() * 0.29) * h
    function leaf(f, side) {
      const offset = side * Math.sin(f * Math.PI) * l * 0.18
      return [
        p[0] + c * l * f + offset * s,
        p[1] + h * (0.18 * Math.sin(f * Math.PI) - 0.16 * f + 0.15 * (i % 2) * f) - Math.abs(offset) * 0.72,
        p[2] + s * l * f - offset * c,
      ]
    }
    for (let j = 0; j < 8; j++) {
      for (const side of [-1, 1]) {
        const f = j / 8
        b.tri(leaf(f, 0), leaf((j + 1) / 8, 0), leaf((j + 1) / 8, side), 0x226230, 0x68a13f, 0xa7bf49)
        b.tri(leaf(f, 0), leaf(f, side), leaf((j + 0.95) / 8, side), 0x1e542a, 0x4f8936, 0x94ae37)
      }
    }
  }
}
export function buildScenery(scene, cast, software, grainMap) {
  const textured = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  textured.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: grainMap }
    shader.vertexShader =
      'varying vec3 worldPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldPos = position;',
      )
    shader.fragmentShader = 'varying vec3 worldPos;uniform sampler2D grainMap;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 uv=vec2(worldPos.x+worldPos.z*.4,worldPos.y+worldPos.z*.7);
      vec3 n=texture2D(grainMap,uv*.011).rgb;
      float blotch=texture2D(grainMap,uv*.0043).r;
      diffuseColor.rgb*=max(.29,.06+n.r*.92+.18*n.g+blotch*.73);
    `,
    )
  }
  const rand = rng(843)
  const batches = new Map()
  function region(x, y) {
    const k = Math.floor(x / 540) + Math.floor(y / 540) * 10
    if (!batches.has(k)) batches.set(k, new Batch())
    return batches.get(k)
  }
  for (const p of rocks) {
    const { x, y: z, r, type } = p,
      h = coverHeight(p),
      y = ground(x, z)
    const b = region(x, z)
    if (type === 9 || type === 10) tower(b, x, y, z, r, h, type === 9)
    if (type === 11) temple(b, x, y, z, r, h)
    if (type === 0) {
      b.tube(0x694331, [x, y - 23, z], [x, y + h * 0.85, z], r * 0.26, r * 0.12)
      for (let j = 0; j < 19; j++) {
        const a = j * 2.39,
          l = rand(),
          f = 0.48 + 0.41 * l
        b.rock(
          [0x296830, 0x4e8c35, 0x659435, 0x85ae33][j % 4],
          x + Math.cos(a) * r * f,
          y + h * (0.85 - l * 0.3),
          z + Math.sin(a) * r * f,
          r * 0.78,
          r * 0.67,
          r * 0.76,
          [0, a, 0.1],
        )
      }
    }
    if (type === 1 || type === 2) conifer(b, x, y, z, h, type === 2, rand)
    if (type === 3 || type === 5 || type === 8) {
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4,
          f = j === 0 ? 0 : 1,
          w = j === 0 ? r : r * (rand() * 0.46 + 0.35)
        const X = x + Math.sin(a) * r * f,
          Z = z + Math.cos(a) * r * f
        if (type === 8) {
          for (let k = 0; k < 4; k++)
            b.rock(
              [0xb85937, 0xda7240, 0xe68c54, 0xffb36e][k],
              X,
              y + w * k * 0.54,
              Z,
              w * 1.3 - k * 0.04 * w,
              w * 0.68,
              w * 1.15,
              [0.05, a, 0.12],
            )
        } else
          b.rock([0x736b65, 0x87847a, 0xa6a198][j % 3], X, y + w * 0.51, Z, w * 1.12, w * 1.36, w, [
            rand() * 0.3,
            a,
            0.2,
          ])
      }
    }
    if (type === 4) {
      for (let i = -1; i <= 1; i++)
        b.tube(
          i === 0 ? 0x8edff1 : 0x498abc,
          [x + i * r * 0.5, y - 10, z],
          [x + i * r, y + h * (1 - Math.abs(i) * 0.35), z - i * r * 0.4],
          r * 0.6,
          2,
          5,
        )
    }
    if (type === 6) palm(b, x, y, z, h, rand)
    if (type === 7) {
      for (let i = -1; i <= 1; i++) {
        b.tube(0x428046, [x, y + h * 0.25, z], [x + r * 0.69 * i, y + h * 0.39, z], r * 0.25, r * 0.22)
        b.tube(
          0x578538,
          [x + r * 0.69 * i, y + (i ? 0.34 : -0.35) * h, z],
          [x + r * 0.69 * i, y + h * (i ? 0.7 : 1), z],
          r * 0.23,
          r * 0.19,
        )
        b.rock(0xef5348, x + r * 0.69 * i, y + h * (i ? 0.7 : 1), z, r * 0.16, r * 0.14, r * 0.18)
      }
    }
  }
  // Small details stay below the lowest flight path.
  for (let i = 0; i < (software ? 3600 : 6900); i++) {
    const x = rand() * size,
      z = rand() * size,
      y = height(x, z)
    if (y < 3 || Math.hypot(x - mid, z - mid) < arena + 20) continue
    const k = biome(x, z),
      b = region(x, z),
      n = noise(x / 182, z / 182)
    if (k < 3 && n > 0.48 && y > 24 && rand() < 0.62) {
      const h = 21 + 34 * rand()
      conifer(b, x, y - 3, z, h, k === 2, rand, true)
      cast(x, z, h * 0.23, h)
    } else if (rand() < 0.24) {
      const w = 2 + rand() * 10
      b.rock(k === 2 ? 0xd6e8ed : k === 3 ? 0xcb814f : 0x797662, x, y + 1, z, w * 1.3, w, w * 0.96, [
        0.3,
        rand() * 3,
        0.1,
      ])
      cast(x, z, w, w)
    } else if (k === 0 || k === 3) {
      const tint = k === 3 ? 0xe2bf67 : n > 0.5 ? 0x86b645 : 0xc2cb56
      for (let j = 0; j < 11; j++) {
        const l = rand() * 13,
          a = j * 2.4,
          X = x + Math.cos(a) * l,
          Z = z + Math.sin(a) * l,
          Y = height(X, Z) - 2
        b.tri(
          [X - 2, Y, Z - 1],
          [X + Math.cos(a) * 6, Y + 7 + rand() * 14, Z + Math.sin(a) * 6],
          [X + 2, Y, Z + 1],
          0x52632b,
          tint,
          0x465323,
        )
      }
    }
  }
  for (const b of batches.values()) if (b.idx.length) scene.add(b.mesh(textured))
  // Beyond the playable coast, distant ridges give the horizon real parallax.
  const range = new Batch()
  // Irregular mountain ridges aligned along the outer coast. Each vertex
  // has an altitude-dependent tint for snow, distant rock or foothills.
  const steps = 360
  const ridge = (i, j) => {
    const a = (2 * Math.PI * i) / steps,
      c = Math.cos(a),
      s = Math.sin(a)
    const n = noise(c * 12 + 4, s * 12),
      m = noise(c * 45, s * 45)
    const r = 2280 + j * 176 + n * 320
    const v = noise(c * 89 + j, s * 89)
    const shoulder = Math.max(0, 1 - Math.abs(4 - j + (v - 0.5) * 1.3) / 4)
    const h = (155 + 545 * n * n + 214 * m + 107 * v) * shoulder ** 1.5 - 52
    const col = new T.Color(h + v * 124 > 485 ? 0xe2f3ff : h > 200 ? 0x637790 : 0x385771)
    return { p: [mid + c * r, h, mid + s * r], col }
  }
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps
    if (Math.cos(a) > 0.05 && Math.sin(a) < -0.03) continue
    for (let j = 0; j < 7; j++) {
      const l = ridge(i, j),
        r = ridge(i + 1, j),
        k = ridge(i, j + 1),
        q = ridge(i + 1, j + 1)
      range.tri(l.p, r.p, k.p, l.col, r.col, k.col)
      range.tri(r.p, q.p, k.p, r.col, q.col, k.col)
    }
  }
  scene.add(range.mesh(textured))
}
