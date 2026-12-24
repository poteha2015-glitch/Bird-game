import * as T from 'three'

// Each panel lives in one bone's space. In local coordinates +Z points
// downstream, +X along the span and +Y out of the upper wing surface.
// The perched panel wraps around the flank instead of flattening in place.
type Point = [number, number, number]
type Paint = T.Color
type Feather = {
  root: Point
  tip: Point
  width: number
  depth: number
  color: Paint
  bar?: Paint
  bend?: number
  arch?: number
  sharp?: number
  shaft?: boolean
  doubleBar?: boolean
}
const { sin, cos, PI } = Math
const mix = T.MathUtils.lerp
const blend = (a: Paint, b: Paint, x: number) => a.clone().lerp(b, x)

// More samples near the tip keep the trailing edge soft. Additional
// vertices on the dorsal surface form the fine ridge of the shaft.
const rows = [
  [0, 0.32, 0.71, 0.86, 1],
  [0, 0.27, 0.54, 0.73, 0.85, 0.94, 1],
  [0, 0.08, 0.23, 0.38, 0.48, 0.56, 0.67, 0.734, 0.79, 0.87, 0.94, 0.98, 1],
]
function profile(angles: number[], shaft = false) {
  return angles.map((a) => ({ side: cos(a), up: sin(a), raised: shaft && Math.abs(a - PI / 2) < 0.08 }))
}
const contours = [
  profile([0, PI / 2, PI, 1.5 * PI]),
  profile([0, 1.25, 1.91, PI, 4.4, 5.02]),
  profile([0, 0.8, 1.57, 2.34, PI, 3.98, 4.71, 5.48]),
]
const flightContours = [
  contours[0],
  profile([0, 1.15, 1.57, 1.99, PI, 4.4, 5.02], true),
  profile([0, 0.86, 1.411, 1.505, 1.61, 1.695, 2.38, PI, 4.0, 4.71, 5.42], true),
]

class Panel {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  constructor(
    private lite: boolean,
    private remote: boolean,
    private folded = false,
  ) {}

  feather({
    root,
    tip,
    width,
    depth,
    color,
    bar,
    bend = 0,
    arch = 0,
    sharp = 0.42,
    shaft = false,
    doubleBar = false,
  }: Feather) {
    const dx = tip[0] - root[0],
      dz = tip[2] - root[2]
    const len = Math.hypot(dx, dz)
    const detail = this.remote ? 0 : this.lite ? 1 : 2
    const sections = rows[detail]
    const contour = (shaft ? flightContours : contours)[detail]
    const n = contour.length
    let previous = this.positions.length / 3
    for (let i = 0; i < sections.length; i++) {
      const u = sections[i],
        curve = 4 * u * (1 - u)
      const cap = i === 0 || i === sections.length - 1
      const spread = Math.pow(curve, 0.29 + 0.18 * sharp) * (1 + sharp * (0.34 - u))
      const x = mix(root[0], tip[0], u) + (curve * bend * dz) / len
      const y = mix(root[1], tip[1], u) + curve * arch
      const z = mix(root[2], tip[2], u) - (curve * bend * dx) / len
      const stripe = bar && ((u >= 0.79 && u <= 0.87) || (doubleBar && u >= 0.48 && u <= 0.56))
      const start = this.positions.length / 3
      for (let j = 0; j < (cap ? 1 : n); j++) {
        const { side, up, raised } = contour[j]
        const w = width * spread * side * (1 - 0.085 * side)
        // The edges sweep back towards the root of the quill.
        const sweep = width * spread * (shaft ? 0.41 : 0.23) * Math.abs(side)
        const X = x + (w * dz - sweep * dx) / len,
          Z = z - (w * dx + sweep * dz) / len
        const Y = y + depth * spread * (up * (up < 0 ? 0.65 : 1) + (raised ? 0.145 : 0))
        if (this.folded) this.positions.push(Y, -X, Z)
        else this.positions.push(X, Y, Z)
        const tint = stripe && bar ? bar : color
        const f = (0.69 + 0.38 * u + 0.14 * curve) * (1 - 0.29 * side * side + 0.09 * up)
        const light = raised && u < 0.91 ? (this.lite ? 0.016 : 0.047) : 0
        this.colors.push(tint.r * f + light, tint.g * f + light * 0.83, tint.b * f + light * 0.61)
      }
      if (i) {
        for (let j = 0; j < n; j++) {
          const next = (j + 1) % n
          if (i === 1) this.indices.push(previous, start + next, start + j)
          else if (cap) this.indices.push(previous + j, previous + next, start)
          else
            this.indices.push(
              previous + j,
              previous + next,
              start + j,
              start + j,
              previous + next,
              start + next,
            )
        }
      }
      previous = start
    }
  }

  attach(parent: T.Group) {
    const geo = new T.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    const mat = this.lite
      ? new T.MeshLambertMaterial({ vertexColors: true })
      : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
    const mesh = new T.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = !this.lite
    parent.add(mesh)
  }
}

export function buildWing(
  k: number,
  joints: T.Group[],
  palette: string[],
  lite: boolean,
  remote: boolean,
) {
  const [back, dark, cream, gold, ink] = palette.map((c) => new T.Color(c))
  const swallow = k === 1,
    falcon = k === 2,
    owl = k === 3,
    hum = k === 4
  const length = [1, 1.26, 1.21, 0.97, 0.76][k]
  const point = [0.42, 0.87, 0.77, 0.13, 0.86][k]
  const accent = hum
    ? blend(back, cream, 0.32)
    : swallow
      ? blend(back, cream, 0.16)
      : blend(back, gold, 0.5)
  const bar = hum ? blend(back, cream, 0.44) : falcon ? blend(back, cream, 0.24) : cream
  const shadow = blend(dark, back, 0.39)
  const primary = blend(ink, dark, 0.51)
  const wrist = new Panel(lite, remote)
  const arm = new Panel(lite, remote)
  const hand = new Panel(lite, remote)
  const tucked = new Panel(lite, remote, true)

  // A rounded leading edge overlaps both ends of each hinge.
  arm.feather({
    root: [-0.2, 0.045, 0.095],
    tip: [0.81, 0.031, 0.015],
    width: 0.237,
    depth: 0.136,
    color: back,
    arch: 0.032,
    bend: 0.034,
  })
  wrist.feather({
    root: [-0.19, 0.041, 0.045],
    tip: [0.67, 0.01, 0.002],
    width: 0.2,
    depth: 0.11,
    color: back,
    arch: 0.012,
    bend: 0.036,
  })
  hand.feather({
    root: [-0.15, 0.025, 0.02],
    tip: [0.76 * length, -0.024, swallow ? 0.21 : 0.06],
    width: 0.14,
    depth: 0.065,
    color: shadow,
    bend: 0.041,
    sharp: point,
  })

  // Secondary feathers make the broad inner fan, topped by overlapping coverts.
  for (let row = 0; row < 2; row++) {
    const panel = row ? wrist : arm
    const n = remote ? 4 : row ? 5 : 6
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1),
        f = (row + u) / 2
      const x = u * (row ? 0.444 : 0.604)
      const end = (row ? 0.656 : 0.79) - 0.126 * u + 0.066 * sin(u * PI)
      const flare = row ? 0.095 + 0.08 * u : 0.164 * u
      const rootX = x - (row ? 0.042 : 0)
      const d = (owl ? 0.116 : 0.086) * sin(f * PI)
      panel.feather({
        root: [rootX, 0.003, 0.022],
        tip: [x + flare, -0.052 - 0.042 * f, end + d],
        width: remote ? 0.159 : 0.111,
        depth: 0.042,
        color: i % 2 ? dark : primary,
        bar: owl || falcon ? shadow : undefined,
        doubleBar: owl,
        bend: -0.025,
        arch: 0.024,
        sharp: point * 0.74,
        shaft: true,
      })
      panel.feather({
        root: [rootX, 0.044, -0.068],
        tip: [x + flare * 0.85, 0.034 - 0.041 * f, end * 0.687 + 0.02],
        width: remote ? 0.159 : 0.113,
        depth: 0.047,
        color: i % 2 ? back : blend(back, dark, 0.23),
        bar: swallow ? undefined : owl ? blend(gold, cream, 0.24) : hum ? accent : bar,
        doubleBar: falcon,
        bend: -0.03,
        arch: 0.045,
        sharp: point,
      })
      if (!remote)
        panel.feather({
          root: [rootX - 0.03, 0.148 - 0.083 * f, -0.12],
          tip: [x + flare * 0.74, 0.149 - 0.101 * f, end * 0.357],
          width: 0.116,
          depth: 0.053,
          color: blend(back, accent, 0.11 + 0.42 * f),
          bar: owl && i % 2 === 0 ? blend(gold, cream, 0.51) : undefined,
          bend: -0.02,
          arch: 0.043,
          sharp: 0.25,
        })
    }
  }

  // The outer fan tapers to a scythe on a swallow and opens into rounded
  // fingers on an owl. Preserve one clear furthest point for the wake.
  const count = remote ? 6 : owl ? 9 : 8
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1)
    const rake = swallow ? 0.34 : falcon ? 0.205 : hum ? 0.16 : 0
    const reach = owl ? 1 - 0.74 * u * u : 1 - 0.76 * Math.pow(u, 1.56 - 0.7 * point)
    const z = 0.045 + rake + u * (0.65 - rake) + (owl ? 0.105 : hum ? -0.08 : 0.025) * sin(u * PI)
    const x = length * reach
    hand.feather({
      root: [-0.118, -0.019 - 0.01 * u, 0.025 + 0.301 * u],
      tip: [x, -0.06 - 0.039 * u + 0.087 * (1 - u) ** 3, z],
      width: (remote ? 0.154 : 0.111) * (owl ? 1.12 : 1),
      depth: 0.044,
      color: i % 2 ? dark : primary,
      bar: owl || falcon ? blend(dark, cream, owl ? 0.33 : 0.14) : undefined,
      doubleBar: owl || falcon,
      bend: 0.07 * (1 - u),
      arch: 0.036,
      sharp: point,
      shaft: true,
    })
    if (!remote || i % 2 === 0)
      hand.feather({
        root: [-0.137, 0.018, 0.036 + 0.141 * u],
        tip: [x * 0.66, 0.011 - 0.04 * u, z * 0.75 + 0.014],
        width: remote ? 0.16 : 0.108,
        depth: 0.036,
        color: i % 2 ? shadow : back,
        bar: owl ? accent : swallow && i === 2 ? cream : hum ? accent : undefined,
        bend: 0.044 * (1 - u),
        arch: 0.037,
        sharp: point,
      })
  }
  if (!remote)
    wrist.feather({
      root: [0.034, 0.116, -0.097],
      tip: [0.59, 0.07, -0.044],
      width: 0.066,
      depth: 0.024,
      color: swallow ? gold : accent,
      bend: 0.019,
      sharp: 0.73,
    })

  // Closed primaries sweep past the flank, then two shorter scalloped
  // layers turn around the shoulder. The perimeter narrows towards the tail.
  const span = swallow ? 1.17 : hum ? 0.85 : falcon ? 1.09 : 1
  const width = owl ? 1.09 : hum ? 0.9 : 1
  tucked.feather({
    root: [-0.088, 0.021, -0.45],
    tip: [0.116, -0.024, 0.633 * span],
    width: 0.283 * width,
    depth: 0.191,
    color: back,
    sharp: 0.49,
    arch: 0.05,
  })
  const n = remote ? 4 : 6
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1),
      mid = sin(u * PI)
    const x = (u - 0.5) * width
    tucked.feather({
      root: [-0.023 + 0.42 * x, 0.074 + 0.047 * mid, -0.214],
      tip: [0.009 + 0.254 * u, -0.062 + 0.108 * u, (0.84 - 0.457 * u + 0.057 * mid) * span],
      width: remote ? 0.153 : 0.099,
      depth: 0.061,
      color: i % 2 ? dark : primary,
      bar: owl || falcon ? blend(cream, dark, owl ? 0.61 : 0.82) : undefined,
      doubleBar: owl,
      sharp: point,
      arch: 0.088 + 0.025 * mid,
      bend: 0.04 * x,
      shaft: true,
    })
    tucked.feather({
      root: [-0.067 + 0.379 * x, 0.049 + 0.042 * mid, -0.329],
      tip: [0.056 + 0.411 * x, 0.096 + 0.062 * mid, (0.393 - 0.264 * u + 0.046 * mid) * span],
      width: remote ? 0.134 : 0.093,
      depth: 0.061,
      color: i % 2 ? shadow : back,
      bar: swallow ? blend(back, cream, 0.2) : bar,
      doubleBar: falcon,
      arch: 0.085 + 0.032 * mid,
      sharp: point * 0.74,
      bend: 0.052 * x,
      shaft: true,
    })
    if (!remote)
      tucked.feather({
        root: [-0.077 + 0.23 * x, 0.079 + 0.041 * mid, -0.391 + 0.035 * u],
        tip: [0.01 + 0.459 * x, 0.156 + 0.096 * mid, 0.093 - 0.16 * u + 0.047 * mid],
        width: 0.099,
        depth: 0.061,
        color: blend(back, accent, 0.09 + 0.4 * u),
        bar: swallow ? undefined : owl ? blend(gold, cream, 0.46) : hum ? undefined : accent,
        sharp: 0.23,
        arch: 0.084,
        bend: 0.047 * x,
      })
  }
  ;[arm, wrist, hand, tucked].forEach((panel, index) => panel.attach(joints[index]))
}
