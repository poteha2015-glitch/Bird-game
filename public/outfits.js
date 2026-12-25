import * as T from 'three'
import { crest, plume } from './plumes.js'
const gold = 0xffbb39,
  cream = 0xffe6a1,
  ink = 0x201c2b,
  leather = 0x6c3823
const sides = [-1, 1]
const torus = new T.TorusGeometry(1, 0.15, 6, 24)
const slim = new T.TorusGeometry(1, 0.05, 5, 32)
const gem = new T.OctahedronGeometry()
const moon = new T.TorusGeometry(2.4, 0.62, 6, 24, 4.7)
const turn = Math.PI * 2

function jewel(b, x, y, z, tint) {
  b.part(gem, gold, x, y, z, 2.7, 3.55, 1.2)
  b.part(gem, tint, x, y, z - 0.66, 2.1, 2.95, 1.3)
  b.rock(0xffffff, x + 0.4, y + 1, z - 1.6, 0.4, 0.6, 0.4)
}
function star(b, x, y, z, tint, r) {
  for (let i = 0; i < 5; i++) {
    const a = (turn * i) / 5
    b.tri(
      [x + Math.sin(a) * r, y + Math.cos(a) * r, z],
      [x + Math.sin(a - 1) * r * 0.4, y + Math.cos(a - 1) * r * 0.4, z],
      [x + Math.sin(a + 1) * r * 0.4, y + Math.cos(a + 1) * r * 0.4, z],
      tint,
      gold,
      gold,
    )
  }
}
function chain(b, path, tint, radius) {
  for (let j = 1; j < path.length; j++) b.tube(tint, path[j - 1], path[j], radius)
}
function glasses(b, h, z, r, tinted) {
  for (const s of sides) {
    const x = 4.5 * s
    const rot = [h > 3 ? 0.65 : 0, -0.33 * s, 0]
    b.part(torus, gold, x, h, z, r, r, r, rot)
    b.part(slim, leather, x, h, z, 0.83 * r, 0.83 * r, r, rot)
    if (tinted) {
      b.smooth(0x243450, x, h, z, r * 0.88, r * 0.88, 0.91, rot)
      b.ball(0x7cdfff, x + 0.15, h + 0.98, z - 0.55, 1.55, 0.46, 0.53, [0.4, 0, 0.4])
    }
    chain(
      b,
      [
        [s * 6.9, h, z + 1],
        [s * 9.6, h * 0.86, -4],
        [s * 10.4, h * 0.58, 2],
        [s * 7, h * 0.46, 9],
      ],
      tinted ? leather : gold,
      tinted ? 0.96 : 0.22,
    )
  }
  b.tube(gold, [-2, h, z - 0.9], [2, h, z - 0.9], 0.5)
}

// Tubular scarf folds alternate fabric panels along an elliptical neck line.
function wrap(b, y, rx, rz, r, colors, tilt, offset = 3) {
  const n = 48,
    m = 8
  const p = (i, j) => {
    const a = (turn * i) / n,
      t = (turn * j) / m
    return [
      Math.sin(a) * (rx + r * Math.cos(t)),
      y + tilt * Math.sin(a) + r * Math.sin(t),
      offset - Math.cos(a) * (rz + r * Math.cos(t)),
    ]
  }
  for (let i = 0; i < n; i++) {
    const color = colors[Math.floor((i + 2) / 4) % colors.length]
    for (let j = 0; j < m; j++) {
      const a = p(i, j),
        d = p(i + 1, j + 1)
      const tint = new T.Color(color).multiplyScalar(0.95 + 0.22 * Math.sin((turn * j) / m))
      b.tri(a, p(i, j + 1), d, tint)
      b.tri(a, d, p(i + 1, j), tint)
    }
  }
}

function streamer(b, colors, base, length, drop, width, phase, front = false) {
  const point = (u, side) => {
    const wave = Math.sin(u * 8 + phase)
    const [x, y, z] = base
    return front
      ? [
          x + side * width + u * 3,
          y - u * length,
          z - Math.sin(u * 2.35) * drop + 0.5 * wave - 0.6 * Math.abs(side),
        ]
      : [
          x + u * 1.6 + wave * 1.9 - 0.83 * Math.abs(side),
          y - u * drop + side * width + 2.25 * wave,
          z + length * u,
        ]
  }
  for (let i = 0; i < 24; i++) {
    const c = new T.Color(colors[Math.floor(i / 4) % colors.length])
    for (const s of sides) {
      const a = point(i / 24, 0),
        d = point((i + 1) / 24, s)
      const edge = c.clone().multiplyScalar(0.58)
      b.tri(a, point(i / 24, s), d, c, edge, edge)
      b.tri(a, d, point((i + 1) / 24, 0), c, edge, c)
    }
  }
  for (let j = -4; j <= 4; j++)
    b.tube(colors.at(-1), point(1, j / 4), point(1.09 + 0.01 * Math.abs(j % 2), j * 0.31), 0.31, 0.08, 5)
}
const scarves = {
  0: [0xff9a0a, 0xffc333],
  1: [0x153373, 0x6498d9, 0x183f85, 0xd7efff],
  2: [0x341939, 0x622d70],
  3: [0x21402c, 0x416332],
  5: [0x701125, 0xc41c28],
  7: [0x142558, 0x24468d],
  8: [0x926735, 0xd8b261],
  10: [0x571923, 0x9f252d],
  21: [0x1d2953, 0xe3ecff],
  23: [0x94192f, 0xf7dfc8, 0xb92636, 0xffead8],
  24: [0x653020, 0x973b26],
  26: [0xaa101f, 0xfa3421],
  27: [0x254338, 0x426e48],
  29: [0x281546, 0x4f287a],
}
function scarf(b, id) {
  const palette = scarves[id],
    striped = palette.length > 2
  const [base, accent] = palette
  const r = id === 2 ? 13.5 : 12.15
  const tilt = id === 1 ? -0.7 : -1.45
  for (let j = 0; j < 3; j++) {
    const color = striped ? palette : [j === 1 ? accent : base]
    wrap(b, -7.8 - j * 1.85, r - 0.6 + Math.sin(j * 1.5), 12 + j * 0.68, 1.82, color, j % 2 ? -tilt : tilt)
  }
  const cape = [2, 7, 24, 29].includes(id)
  if (cape) {
    wrap(b, -12.1, r - 0.24, 13.8, 0.46, [gold], tilt)
    for (const s of sides)
      for (let k = 0; k < 4; k++) {
        plume(
          b,
          [s * (7 + k), -8, 6 - k * 2],
          [s * (8 + k * 2.2), -19 - k * 2, 36 - 5 * k],
          [s * 2.7, -1.7, -1],
          [s * 2, 3, 1],
          accent,
          base,
          0.4,
        )
      }
  }
  if ([0, 1, 2, 5].includes(id)) {
    streamer(b, striped ? palette : [base], [r - 0.3, -9, 4], id === 0 ? 39 : 34, 2, 2.8, 0)
    streamer(b, striped ? palette : [accent], [r - 1, -9, 5], 28, 10, 2.6, 2.4)
  }
  if ([1, 23, 27].includes(id))
    streamer(b, striped ? palette : [accent], [4, -10, -10], 16, id === 27 ? 1 : 2.5, 2.95, 0, true)
  const front = -12.3
  if (id === 1) {
    b.ball(0x125bac, 0, -10, front, 3.6, 3.6, 1)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      b.tube(0xceffff, [0, -10, front - 1], [3.1 * Math.sin(a), -10 + 3.1 * Math.cos(a), front - 1], 0.32)
    }
  } else if (id === 2 || id === 29) {
    b.part(moon, cream, 0, -11, front - 0.5, 1, 1, 1, [0, 0, 1.02])
    star(b, 1.2, -11, front - 0.6, cream, 1.65)
  } else if ([3, 7, 21, 23, 24, 27].includes(id)) {
    b.ball(leather, 0, -11, front, 2.8, 2.8, 0.87)
    b.part(torus, gold, 0, -11, front - 0.48, 2.42, 2.42, 2.42)
    star(b, 0, -11, front - 1, cream, 2.2)
  }
}
function hat(b, id) {
  const wizard = id === 29,
    pirate = id === 10,
    sailor = id === 21
  const col = wizard ? 0x48216d : pirate ? 0x30222b : sailor ? 0x182444 : id === 8 ? 0xb4833f : leather
  const brim = wizard ? 17 : sailor ? 11 : 15
  b.smooth(col, 0, 6, 0, brim, 1, brim)
  b.part(slim, gold, 0, 6, 0, brim, 0.99 * brim, 4, [Math.PI / 2, 0, 0])
  if (wizard) {
    const path = [
      [0, 6, 0],
      [0, 12, 1],
      [0, 17, 5],
      [0, 19, 10],
      [0, 18, 16],
      [0, 12, 20],
    ]
    for (let i = 1; i < path.length; i++) {
      const r = 12 - 2 * i
      b.tube(col, path[i - 1], path[i], r, r - 1.86, 20)
      b.ball(col, ...path[i], r - 1.9, r - 1.8, r - 1.92)
    }
    b.part(torus, gold, 0, 9, 0, 9.3, 9.4, 3.8, [Math.PI / 2, 0, 0])
    for (const side of sides) star(b, side * 4, 11, -7, cream, 2.3)
    jewel(b, 0, 11, 20, 0xa343ef)
  } else {
    b.tube(col, [0, 6, 0], [0, 12, 0], 10, sailor ? 12 : 7, 28)
    b.smooth(col, 0, 12, 0, sailor ? 12 : 7, 1.8, sailor ? 12 : 7)
    b.tube(pirate ? 0xbf2519 : ink, [0, 6, 0], [0, 8.5, 0], 10.45, sailor ? 11 : 9.6, 28)
    if (pirate || id === 26)
      for (const s of sides) {
        b.smooth(col, s * 11, 8, 1, 6, 1, 10, [0, 0, s * 0.69])
      }
    if (pirate) {
      b.smooth(col, 0, 9, -10, 13, 5, 2, [0.21, 0, 0])
      b.part(torus, gold, 0, 9, -10.4, 12.65, 4.7, 4, [0.21, 0, 0])
      plume(b, [7, 9, 2], [11, 4, 30], [2, 3, 0], [2, 9, 0], 0xea2028, 0x9b0021, 0.23)
    }
    star(b, 0, 9, pirate ? -12.4 : -11.6, cream, 3.7)
    if (id === 8) plume(b, [8, 8, 1], [10, 20, 17], [2, 2, -1], [2, 1, 1], 0x18b393, 0x153b70)
  }
}

function quiver(b) {
  b.tube(leather, [5, 9, 7], [9, 20, 1], 3.7, 4.4, 12)
  b.tube(gold, [9, 19, 1], [9, 20, 1], 4.6, 4.6, 12)
  for (let i = -1; i <= 1; i++) {
    const x = 9 + 2.55 * i
    b.tube(0xa6723d, [x, 19, 1], [x + i, 30 - i, -2], 0.37)
    b.ball(i ? 0xd88142 : cream, x + i, 28 - i, -1.7, 0.58, 3, 1.1, [-0.3, 0, -0.12 * i])
  }
}

function flower(b, x, y, z) {
  for (let i = 0; i < 6; i++)
    b.ball(
      i % 2 ? 0xff906c : cream,
      x + Math.sin((turn * i) / 6),
      y + Math.cos((turn * i) / 6),
      z,
      0.85,
      1,
      0.75,
    )
  b.ball(gold, x, y, z - 0.68, 0.83, 0.83, 0.81)
}

function faceDetails(b, id, head) {
  crest(b, id, head)
  if (scarves[id]) scarf(b, id)
  if ([8, 10, 21, 26, 29].includes(id)) hat(b, id)
  if (id === 0) glasses(b, 7.1, -6.8, 3.8, true)
  if (id === 3) {
    b.smooth(0x274128, 0, 2, 2, 12.5, 12, 11.8)
    b.part(slim, gold, 0, 0, -6, 10.6, 10.7, 5)
    b.smooth(0x3e5b34, 0, 7, -4, 10.7, 3.3, 8.5, [-0.25, 0, 0])
    plume(b, [0, 11, 0], [0, 2, 23], [6, 0, 0], [0, 3, 1], 0x3b5f2d, 0x1d3d24)
  }
  if (id === 4) {
    for (const s of sides) {
      b.smooth(ink, 10 * s, 0, 0, 3, 5.3, 5.3)
      b.part(torus, gold, 12 * s, 0, 0, 4, 4, 3, [0, Math.PI / 2, 0])
      b.tri([13.15 * s, 3, -0.6], [13.2 * s, -0.6, 2], [13.2 * s, -0.4, -1.4], gold)
      b.tri([13.2 * s, 0.4, -2], [13.2 * s, 0.4, 1.2], [13.2 * s, -3, 0.5], gold)
    }
  }
  if (id === 5 || id === 24) {
    wrap(b, 5, 9, 10, 1.95, [id === 5 ? 0xaa1925 : 0xa5522c], 1.7, 0)
    wrap(b, 6.6, 8.6, 9.3, 0.51, [id === 5 ? 0xda2437 : cream], 1.7, 0)
    for (const s of sides)
      plume(
        b,
        [2, 6, 9],
        [s * 7, id === 5 ? s * 6 - 1 : 12 + s * 6, 27],
        [0, 2.4, 0],
        [2, 3, 0],
        id === 5 ? 0xa72a37 : cream,
        id === 5 ? 0x750b20 : leather,
      )
  }
  if (id === 6) {
    wrap(b, 6, 8.1, 9, 0.69, [gold], 1, 0)
    for (let i = -3; i <= 3; i++)
      flower(b, 8.6 * Math.sin(i * 0.58), 6 + Math.cos(i * 3), -9.2 * Math.cos(i * 0.58))
  }
  if (id === 8 || id === 9)
    glasses(b, id === 8 ? 8 : 1.75, id === 8 ? -8.8 : -10.64, id === 8 ? 2.85 : 3.88, id === 8)
  if ([11, 12, 16, 17, 22, 25, 28].includes(id)) {
    const neck = {
      11: [0x33eac1, 0x147995, gold],
      12: [0x117972, 0x5b358d, 0xab4887],
      16: [0x035134, 0xfffcf4],
      17: [0xf5911b, 0x231e32, 0xfa7e17, 0x253049, 0xf38912],
      22: [0x033470, 0x209cdb, gold],
      25: [0xb6b8c2, 0xdee3f0],
      28: [gold, 0x036b9b, gold, 0x007abe, gold],
    }[id]
    neck.forEach((c, j) => wrap(b, -7 - j * 1.35, 9 + j * 0.63, 10 + j * 0.68, 0.95, [c], 0.5))
    if ([11, 22, 25, 28].includes(id))
      jewel(b, 0, -9 - neck.length, -7.8 - neck.length * 0.76, id === 25 ? 0xbdceff : 0x13cdef)
  }
  if (id === 28) {
    for (let j = 0; j < 9; j++) {
      const radius = 11 - j * j * 0.075
      b.tube(
        j % 2 ? gold : 0x133a7e,
        [0, 4 + j * 1.26, 1],
        [0, 5.4 + j * 1.26, 1],
        radius,
        radius - 0.16,
        24,
      )
      for (const s of sides)
        b.tube(
          j % 2 ? 0x123478 : gold,
          [s * (10 + 0.5 * j), 5 - j * 2.7, 2],
          [s * (10.5 + 0.5 * j), 2 - j * 2.7, 2],
          3.2,
          3.35,
        )
    }
    jewel(b, 0, 7, -10, 0x06bacb)
  }
}
// Bake the accessories into the animated bones once per species. No
// additional draw call per button, scarf stripe or feather.
export function outfit(id, face, body, head) {
  faceDetails(face, id, head)
  if ([3, 5, 8, 9, 10, 24].includes(id)) {
    const belt = [
      [10, -3, -9],
      [8, -10, -6],
      [2, -12.5, -1],
      [-6, -11.4, 5],
      [-11, -7, 7],
    ]
    chain(body, belt, leather, 1.42)
    body.box(gold, 2, -13.6, -1, 3.9, 0.8, 4.35, [0, 0.64, 0])
    body.box(ink, 2, -14, -1, 2.9, 0.65, 2.95, [0, 0.64, 0])
  }
  if (id === 3 || id === 24) quiver(body)
  if (id === 8 || id === 9) {
    const x = id === 9 ? 13 : 0,
      y = id === 9 ? -4 : 13
    body.box(leather, x, y, 6, 10, 10, 13, [0.25, 0, 0])
    body.box(0x985634, x + 1, y + 1, 4, 9, 10, 9, [0.25, 0, 0])
    body.box(gold, x + 5.5, y, 4, 1, 3, 3)
    if (id === 8) body.tube(0xc3844e, [-10, 19, 4], [10, 19, 4], 3)
  }
  if (id === 6) for (const s of sides) flower(body, s * 7, 2, -14)
}
