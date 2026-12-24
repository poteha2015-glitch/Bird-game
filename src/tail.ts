import * as T from 'three'

// Join cross sections into one smooth, vertex-painted surface per movable
// joint. Sections progress from root to tip and wrap clockwise around the axis.
class Surface {
  points: number[] = []
  colors: number[] = []
  faces: number[] = []
  vertex(x: number, y: number, z: number, c: T.Color, light = 1) {
    this.points.push(x, y, z)
    this.colors.push(c.r * light, c.g * light, c.b * light)
  }
  stitch(n: number) {
    const start = this.points.length / 3 - 2 * n
    for (let i = 0; i < n; i++) {
      const a = start + i,
        b = start + ((i + 1) % n)
      this.faces.push(a, a + n, b, b, a + n, b + n)
    }
  }
  finish(parent: T.Group, lite: boolean) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    const m = lite
      ? new T.MeshLambertMaterial({ vertexColors: true })
      : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
    const part = new T.Mesh(g, m)
    part.castShadow = true
    part.receiveShadow = !lite
    parent.add(part)
  }
}

// Length at centre through outer streamer, vane half-width and tip shape.
// Short, broad owl rectrices contrast with the pointed fork of the swallow.
const fans = [
  { lengths: [1.07, 1.04, 0.98, 0.91], width: 0.126, round: 0.42 },
  { lengths: [0.52, 0.62, 0.91, 1.47], width: 0.103, round: 0.82 },
  { lengths: [1.23, 1.21, 1.17, 1.1], width: 0.116, round: 0.46 },
  { lengths: [0.9, 0.89, 0.86, 0.81], width: 0.15, round: 0.32 },
  { lengths: [0.53, 0.59, 0.65, 0.76], width: 0.089, round: 0.57 },
]
const full = [
  0, 0.18, 0.35, 0.46, 0.48, 0.54, 0.56, 0.67, 0.69, 0.76, 0.78, 0.85, 0.87, 0.93, 0.966, 0.99, 1,
]
const reduced = [0, 0.2, 0.44, 0.49, 0.59, 0.7, 0.76, 0.84, 0.88, 0.95, 1]
const distant = [0, 0.38, 0.72, 0.84, 0.94, 1]

export function buildTail(
  k: number,
  fan: T.Group,
  palette: string[],
  lite: boolean,
  remote: boolean,
): T.Group[] {
  const [back, dark, cream, gold, ink] = palette.map((c) => new T.Color(c))
  const { lengths, width, round } = fans[k]
  const rows = remote ? distant : lite ? reduced : full
  // Two raised ridges around a fine rachis, tapering into the vane.
  const cross = remote
    ? [-1, 0, 1, 0]
    : lite
      ? [-1, -0.58, -0.095, 0, 0.095, 0.58, 1, 0]
      : [-1, -0.7, -0.29, -0.055, 0, 0.055, 0.29, 0.7, 1, 0.62, 0, -0.62]
  const edge = cross.indexOf(1)
  return Array.from({ length: 7 }, (_, n) => {
    const joint = new T.Group()
    fan.add(joint)
    const s = n - 3,
      h = Math.abs(s)
    const feather = new Surface()
    const base = back.clone().lerp(dark, 0.23 + h * 0.16)
    const band =
      k === 4
        ? back.clone().lerp(cream, 0.34)
        : k === 1
          ? cream
          : back.clone().lerp(cream, k === 3 ? 0.48 : 0.31)
    for (const t of rows) {
      const section = base.clone().lerp(ink, 0.14 + t * 0.5)
      const barred = (k === 2 || k === 3) && ((t >= 0.48 && t <= 0.54) || (t >= 0.69 && t <= 0.76))
      if (barred && k === 2) section.lerp(band, 0.69)
      if (k === 1 && h >= 2 && t >= 0.69 && t <= 0.76) section.lerp(cream, 0.94)
      if (k === 4 && t >= 0.48 && t <= 0.76) section.lerp(back, 0.86)
      if (t >= 0.87 && k !== 1) section.lerp(band, k === 2 ? 0.94 : 0.65)
      if (t >= 0.965 && k !== 1) section.lerp(k === 4 ? cream : gold, k === 3 ? 0.43 : 0.34)
      const profile = Math.max(0.012, Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 3)), round))
      const half = width * profile * (k === 1 && h === 3 ? 1 - 0.44 * t : 1)
      const arc = Math.sin(t * Math.PI)
      const spineY = 0.045 * arc - 0.048 * t - 0.029 * h
      for (let j = 0; j < cross.length; j++) {
        const u = cross[j],
          d = Math.abs(u),
          top = j <= edge
        const x = s * (0.033 + 0.056 * t * lengths[h]) + u * half
        const y =
          spineY + profile * (top ? 0.027 * (1 - d * d) + (d === 0 ? 0.009 : 0) : -0.021 * (1 - d * d))
        const z = lengths[h] * t - arc * d * (k === 3 ? 0.076 : 0.036)
        const color = section.clone()
        // Paired buff flecks on the owl, separated across the central shaft.
        if (barred && k === 3) color.lerp(band, d === 0 ? 0.02 : d === 1 ? 0.12 : 0.64)
        if (top && d === 0 && !remote) color.lerp(k === 4 ? cream : band, 0.43 * (1 - t))
        feather.vertex(
          x,
          y,
          z,
          color,
          (top ? 1 : 0.73) * (1 - 0.32 * d) * (0.67 + 0.41 * arc + 0.23 * t),
        )
      }
      if (t > 0) feather.stitch(cross.length)
    }
    feather.finish(joint, lite)
    return joint
  })
}

// Rings follow a curved toe from the warm pad to its dark hooked claw.
type Section = [number, number, number, number, number, T.Color]
function tube(surface: Surface, sections: Section[], sides: number, vertical: boolean) {
  for (const [index, [x, y, z, rx, ry, c]] of sections.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides
      const u = Math.cos(a),
        v = Math.sin(a)
      if (vertical) surface.vertex(x + rx * u, y, z - ry * v, c, 0.95 + 0.11 * v)
      else surface.vertex(x + rx * u, y + ry * v, z, c, 0.89 + 0.2 * v)
    }
    if (index) surface.stitch(sides)
  }
}
export function buildFeet(
  k: number,
  legs: T.Group[],
  palette: string[],
  lite: boolean,
  remote: boolean,
): void {
  const [, dark, cream, , ink] = palette.map((c) => new T.Color(c))
  const raptor = k === 2 || k === 3
  const pad = new T.Color(raptor ? '#ffa72f' : k === 4 ? '#d47549' : '#fa9130')
  const joint = pad.clone().lerp(dark, 0.42),
    light = pad.clone().lerp(cream, 0.29)
  const claw = ink.clone().lerp(dark, 0.3)
  const n = remote ? 5 : lite ? 8 : 12
  const size = raptor ? 1.12 : k === 4 ? 0.84 : 1
  for (const [index, leg] of legs.entries()) {
    const s = index === 0 ? -1 : 1
    const foot = new Surface()
    // Taper the feathered thigh into a scaled ankle and flared foot pad.
    tube(
      foot,
      [
        [0, 0.084, 0.013, 0.024, 0.024, cream],
        [0, 0.015, 0.013, 0.129, 0.143, cream],
        [0, -0.077, 0.014, 0.122, 0.129, cream],
        [0, -0.136, 0.012, 0.084, 0.089, cream.clone().lerp(dark, 0.22)],
        [0, -0.153, 0.008, 0.055, 0.06, joint],
        [0, -0.18, 0.002, 0.049, 0.051, pad],
        [0, -0.23, -0.012, 0.045, 0.045, light],
        [0, -0.264, -0.027, 0.081 * size, 0.07, pad],
        [0, -0.309, -0.029, 0.073 * size, 0.062, pad],
        [0, -0.324, -0.029, 0.004, 0.004, joint],
      ],
      n,
      true,
    )
    // Three splayed front toes and the rear gripping digit. A negative
    // radius reverses winding on the backward-facing toe.
    for (const digit of [-1, 0, 1, 2]) {
      const rear = digit === 2
      const spread = rear ? s * 0.024 : digit * (0.127 + 0.009 * s * digit) * size
      const reach = (rear ? 0.177 : digit === 0 ? -0.293 : -0.244) * size
      const radius = (rear ? -1 : 1) * 0.042 * size
      const rows: Section[] = []
      function row(t: number, y: number, r: number, h: number, color: T.Color) {
        rows.push([spread * t, y, -0.021 + reach * t, radius * r, h, color])
      }
      row(0.025, -0.278, 0.76, 0.027, joint)
      row(0.26, -0.279, 1, 0.043, pad)
      if (!remote) row(0.47, -0.287, 0.84, 0.04, light)
      if (!lite) row(0.53, -0.29, 0.83, 0.037, joint)
      row(0.64, -0.285, 0.91, 0.043, pad)
      row(raptor ? 0.74 : 0.8, -0.277, 0.8, 0.034, light)
      row(raptor ? 0.78 : 0.85, -0.273, raptor ? 0.68 : 0.53, 0.026, claw)
      if (!remote) row(0.91, -0.28, 0.49, 0.018, dark)
      row(1, -0.325, 0.034, 0.002, claw)
      tube(foot, rows, n, false)
    }
    foot.finish(leg, lite)
  }
}
