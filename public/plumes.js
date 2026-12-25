import * as T from 'three'
import { Batch } from './shapes.js'

// Each vane follows a curved spine. Width is a vector in the plane of
// the feather, so the same shape works on a wing, a crest or a vertical fan.
export function plume(batch, from, to, width, arc, base, tip, depth = 0.6) {
  const a = new T.Color(base),
    b = new T.Color(tip)
  const point = (u, side) => {
    const breadth = Math.pow(Math.max(0, Math.sin(Math.PI * (0.09 + 0.91 * u))), 0.64)
    return from.map(
      (x, k) =>
        x +
        u * (to[k] - x) +
        arc[k] * (4 * u * (1 - u)) +
        breadth * (side * width[k] + (1 - Math.abs(side)) * depth * arc[k]),
    )
  }
  for (const s of [-1, 1]) {
    let l = point(0, 0),
      r = point(0, s)
    for (let i = 1; i <= 5; i++) {
      const u = i / 5,
        v = point(u, 0),
        w = point(u, s)
      const mid = a
        .clone()
        .lerp(b, u * u)
        .multiplyScalar(1.34)
      const edge = mid.clone().multiplyScalar(s > 0 ? 0.39 : 0.54)
      batch.tri(l, v, r, mid, mid, edge)
      if (i < 5) batch.tri(v, w, r, mid, edge, edge)
      l = v
      r = w
    }
  }
}

const wingColors = {
  0: [0x441923, 0x972224, 0xe03020, 0xff5426],
  2: [0x25162f, 0x492256, 0x6d3975, 0x513161],
  3: [0x49401f, 0x586629, 0x7d9427, 0x65913a],
  4: [0xf6a112, 0xffd421, 0x412c27, 0x302728],
  6: [0xff6558, 0xff9297, 0xffc7ba, 0xff8483],
  8: [0x146543, 0x419a28, 0x8cc727, 0xd4e236],
  10: [0x134087, 0x1592de, 0x2cab54, 0xffca26, 0xfa3121],
  11: [0x0b496a, 0x197695, 0x1cb7ba, 0x109672],
  12: [0x22273b, 0x30374b, 0x8292ae, 0xa3b4c6],
  14: [0xee938b, 0xf7bca9, 0xffece1, 0xffdac7],
  15: [0xaca9af, 0xe9e1d8, 0xfdf6ee, 0xfffef7],
  16: [0x37242b, 0xffedcc, 0x2451b1, 0xbe9970],
  17: [0x66162a, 0xa92818, 0x1f3761, 0xfea519],
  18: [0x251e22, 0x322c34, 0x131726, 0x242230],
  19: [0x273446, 0x714527, 0xc08651, 0x4e896b],
  20: [0xba9d85, 0xf3ddcc, 0xfff8eb, 0xfff8eb],
  22: [0x074b99, 0x0864bc, 0x1397cb, 0x42c6d6],
  25: [0x0a3658, 0x075986, 0x191a28, 0xf8f2ed],
  26: [0x201e28, 0x33262b, 0xfff5dd, 0x1b1821, 0xf4bf1d],
  28: [0x854620, 0xcd6d29, 0xf4a93f, 0xffd768],
  29: [0x1a1640, 0x293d78, 0x175fa1, 0x813882],
}

export function foldedWing(id, main, outer) {
  const b = new Batch()
  const colors = wingColors[id] || [outer, outer.clone().lerp(main, 0.68), main, main]
  const short = id === 9 || id === 23
  b.smooth(colors[1], 9.5, 1.3, 2, 3.54, 8.35, 13.4, [0.18, 0, 0])
  for (let row = 0; row < colors.length; row++) {
    const u = row / (colors.length - 1)
    for (let i = 0; i < 7; i++) {
      const v = (i - 3 + (row % 2) * 0.3) / 3.2
      const x = 13.12 + u * 1.6 - 2.98 * v * v
      const z = 4 - 15 * u - 2.5 * v * v
      const end = (short ? 17 : 28) * (1 - u) + 1.5 * u - 6 * v * v + v * 2
      const y = 7.6 * v + 1.6
      const col = new T.Color(colors[row]).multiplyScalar(0.93 + 0.14 * Math.cos(i * 13.7 + row))
      const edge =
        [2, 11, 22, 28].includes(id) && row > 1
          ? col.clone().lerp(new T.Color(0xffbe55), 0.45)
          : col.clone().multiplyScalar(0.35)
      plume(
        b,
        [x - 0.6, y, z],
        [x + (u - 1) * 2.65, y * (0.42 + 0.5 * u) - 2 + u * 1.3, end],
        [-1.28 * v, 2.32, 0.4],
        [1.49, 0, 0.2],
        col,
        edge,
        0.43,
      )
      if ((id === 15 || id === 18) && row > 0 && i % 2 === 0) {
        b.ball(
          id === 18 ? 0xfff3dd : 0x826861,
          x + 1.6,
          y * 0.88 - 1,
          z + (end - z) * 0.64,
          0.41,
          0.76,
          1.08,
        )
      }
    }
  }
  return b.mesh(downMaterial)
}

export function crest(b, id, head) {
  const colors = {
    0: 0xe83118,
    1: 0x106acb,
    4: 0xffb514,
    14: 0xff95ae,
    17: 0xffc222,
    18: 0xd90b15,
    22: 0x0076df,
  }
  if (colors[id]) {
    const tall = id === 4 || id === 14
    for (let j = -4; j <= 4; j++) {
      const v = j / 4
      const tint = new T.Color(colors[id]).multiplyScalar(1.35 - 0.48 * Math.abs(v))
      const length = id === 18 ? 10 : tall ? 18 : id === 1 ? 10 : 14
      const height = (tall ? 14 : id === 1 ? 8 : 7) - Math.abs(v) * 10
      plume(
        b,
        [v * 6, 8 - v * v * 5, -5],
        [v * (id === 1 ? 10 : 12), height + (j % 2 === 0 ? 1 : 3), length + Math.abs(j % 3) * 2],
        [2.4, -2 * v, 0.4],
        [v * 1.5, 3 + (tall ? 1 : 0), 0],
        tint,
        id === 4 ? 0xffe267 : colors[id],
        0.33,
      )
    }
  }
  if (id === 2)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        plume(
          b,
          [side * 2, 4 + i, -10],
          [side * (14 + i * 1.2), 7 + 2.6 * i, 5 + i],
          [0.5, 2.7, 1.9],
          [side * 2, 1.5, 0],
          head,
          0x2d1f48,
        )
    }
  if (id === 20) {
    b.smooth(0xe71f23, 0, 8, -2, 2.5, 4.3, 9)
    for (let j = -2; j <= 2; j++)
      b.ball(0xeb2021, 0, 11 - j * j * 0.62, -3 + j * 3.4, 1.9, 6.2, 2, [0.57, 0, 0])
    for (const s of [-1, 1]) b.ball(0xc6191a, s * 1.65, -6, -10, 2, 4, 2.8)
  }
}

// The train opens behind the standing bird and folds away in flight.
export function train() {
  const b = new Batch()
  for (let row = 0; row < 3; row++) {
    const n = 9 - row * 2,
      length = 52 - row * 12
    for (let i = -n; i <= n; i++) {
      const a = (i * 1.53) / n,
        s = Math.sin(a),
        c = Math.cos(a)
      const r = length - 6 * s * s
      const z = 14 - row * 5
      plume(
        b,
        [0, 0, 0],
        [r * s, r * c, z],
        [c * 5.2, -s * 5.2, 0],
        [0, 2, -1],
        i % 2 ? 0x006d70 : 0x236e48,
        0x7da929,
      )
      for (const [tint, size, d] of [
        [0xb7af2e, 3.55, 0],
        [0x00b7af, 2.8, 0.4],
        [0x153274, 1.9, 0.85],
      ]) {
        b.ball(tint, (r - 6) * s, (r - 6) * c, z * 0.86 - 1.1 - d, size, size * 1.27, 0.64, [0, 0, -a])
      }
    }
  }
  return b.mesh()
}

// Fine overlapping feather tips follow local space and fade out at range.
// Avoid a screen-space noise pattern when the model moves or rotates.
export const downMaterial = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
downMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 coat;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoat=position;')
  shader.fragmentShader =
    'varying vec3 coat;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    float across=coat.y*.93+coat.x*.66;
    float along=coat.z-.32*coat.y;
    float a=along+.55*cos(2.16*across+.24*along);
    float edge=smoothstep(.57,1.,sin(a*2.35));
    float barb=sin(across*17.+3.*a+sin(coat.x*9.));
    float detail=1.-smoothstep(.15,.83,length(fwidth(coat)));
    diffuseColor.rgb*=1.+detail*(.046-.245*edge+.102*barb+.07*sin(across*8.4+a));
    `,
    )
}
