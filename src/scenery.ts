import { Foliage } from './foliage'
import { valley } from './ridges'
import { atmosphere } from './atmosphere'
import { meadow as plantMeadow } from './meadow'
import { platform, gardenFrame } from './terrace'
import * as T from 'three'
import { worlds, type Layout, type House } from './world'

const pi = Math.PI
const { sin, cos } = Math
const up = new T.Vector3(0, 1, 0)
const wood = 0x874631,
  bark = 0x663425,
  brass = 0xf6a338
const cube = new T.BoxGeometry()
const bud = new T.OctahedronGeometry(1)
const nugget = new T.IcosahedronGeometry(1, 0)
const ball = new T.IcosahedronGeometry(1, 1)
const rods = new Map<number, T.CylinderGeometry>()
const palette = new Map<number, T.Color>()

// Merge all static detail into a few indexed vertex-colour meshes at scene creation.
// Unit shapes are reused across trees, architecture, distant terrain and props.
class Batch {
  simple = false
  pos: number[] = []
  col: number[] = []
  idx: number[] = []
  norm: number[] = []
  vec = new T.Vector3()
  quat = new T.Quaternion()
  euler = new T.Euler()
  add(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    rx = 0,
    ry = 0,
    rz = 0,
    q?: T.Quaternion,
  ) {
    const base = this.pos.length / 3,
      p = g.attributes.position!,
      n = g.attributes.normal!
    const rot = q ?? this.quat.setFromEuler(this.euler.set(rx, ry, rz, 'YXZ'))
    let tint = palette.get(c)
    if (!tint) {
      tint = new T.Color(c)
      palette.set(c, tint)
    }
    const a = this.vec
    for (let i = 0; i < p.count; i++) {
      a.set(p.getX(i) * w, p.getY(i) * h, p.getZ(i) * d).applyQuaternion(rot)
      this.pos.push(a.x + x, a.y + y, a.z + z)
      a.set(n.getX(i) / w, n.getY(i) / h, n.getZ(i) / d)
        .normalize()
        .applyQuaternion(rot)
      this.norm.push(a.x, a.y, a.z)
      this.col.push(tint.r, tint.g, tint.b)
      if (!g.index) this.idx.push(base + i)
    }
    if (g.index) for (let j = 0; j < g.index.count; j++) this.idx.push(g.index.getX(j) + base)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.add(cube, x, y, z, w, h, d, c, rx, ry, rz)
  }
  orb(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    detail = false,
    tilt = 0,
  ) {
    const shape = this.simple && Math.max(w, h, d) < 0.65 ? bud : detail ? ball : nugget
    this.add(shape, x, y, z, w, h, d, c, 0, x + y, tilt)
  }
  rod(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    r: number,
    c: number,
    sides = 7,
    taper = 1,
  ) {
    const open = this.simple && r < 0.2
    if (open) sides = 4
    const key = sides * 100 + taper + (open ? 10000 : 0)
    let shape = rods.get(key)
    if (!shape) {
      shape = new T.CylinderGeometry(taper, 1, 1, sides, 1, open)
      rods.set(key, shape)
    }
    this.vec.set(X - x, Y - y, Z - z)
    const len = this.vec.length()
    if (len < 0.0001) return
    this.quat.setFromUnitVectors(up, this.vec.divideScalar(len))
    this.add(shape, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, r, len, r, c, 0, 0, 0, this.quat)
  }
  cyl(x: number, y: number, z: number, r: number, end: number, c: number, sides = 12, taper = 1) {
    this.rod(x, y, z, x, end, z, r, c, sides, taper)
  }
  mesh(parent: T.Object3D, shadow = true, unlit = false) {
    const g = new T.BufferGeometry()
    for (const [name, values] of [
      ['position', this.pos],
      ['normal', this.norm],
      ['color', this.col],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(values, 3))
    g.setIndex(this.idx)
    const mat = unlit
      ? new T.MeshBasicMaterial({ vertexColors: true })
      : new T.MeshLambertMaterial({ vertexColors: true })
    const mesh = new T.Mesh(g, mat)
    mesh.castShadow = mesh.receiveShadow = shadow
    parent.add(mesh)
    return mesh
  }
}

// Gradient discs for lantern halos and contact shadows on the simplified renderer.
function radial(color: number, alpha: number, glow = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.48, glow ? '#ffffff3d' : '#ffffffae')
  g.addColorStop(1, '#ffffff00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const map = new T.CanvasTexture(c)
  return glow
    ? new T.SpriteMaterial({
        map,
        color,
        transparent: true,
        opacity: alpha,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    : new T.MeshBasicMaterial({ map, color, transparent: true, opacity: alpha, depthWrite: false })
}
type Motion = (time: number) => void
class Garden {
  main = new Batch()
  far = new Batch()
  lit = new Batch()
  canopy = new Batch()
  motions: Motion[] = []
  seed = 43703
  constructor(
    public scene: T.Scene,
    public simple: boolean,
    public preview: boolean,
  ) {
    this.main.simple = this.canopy.simple = this.lit.simple = simple
  }
  random = () => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  pick = (a: number[]) => a[Math.floor(this.random() * a.length)]!
  flush() {
    this.main.mesh(this.scene, !this.simple)
    // The camera is allowed to cross leaves. Cut away only close clusters,
    // keeping distant foliage opaque so that it still affords cover.
    if (this.canopy.idx.length) {
      const leaves = this.canopy.mesh(this.scene, !this.simple)
      leaves.material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
          #include <clipping_planes_fragment>
          if(vViewPosition.z<3.7){
            float dither=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
            if (vViewPosition.z<2.8+.9*dither) discard;
          }`,
        )
      }
    }
    if (this.far.idx.length) this.far.mesh(this.scene, false).renderOrder = 4
    if (this.lit.idx.length) this.lit.mesh(this.scene, false, true)
  }
  // The same mill and beacon appear in the lobby and on the river.
  tower(x: number, y: number, z: number, s: number, mill: boolean, yaw: number) {
    const group = new T.Group()
    group.position.set(x, y, z)
    group.scale.setScalar(s)
    group.rotation.y = yaw
    // Keep both landmarks inside the view when rotating a phone in the lobby.
    if (y < 0)
      this.motions.push(() => {
        const narrow = Math.max(0, Math.min(1, (1.3 - innerWidth / innerHeight) / 0.84))
        group.position.x = x * (1 - 0.48 * narrow)
        group.position.y = y + (mill ? 1.5 : 1.9) * narrow
        group.scale.setScalar(s * (1 - 0.25 * narrow))
      })
    this.scene.add(group)
    const b = new Batch(),
      red = mill ? 0xb23b21 : 0xf25031
    b.cyl(0, 0, 0, 4, 0.72, 0x897877)
    if (mill) {
      b.cyl(0, 0.68, 0, 3.8, 13, 0xffdb93, 16, 0.68)
      b.cyl(0, 5.6, 0, 3.63, 6, wood, 16)
      b.cyl(0, 11.8, 0, 3.02, 12.25, bark, 16)
      for (let j = -1; j < 3; j++) {
        const a = (j * pi) / 2
        b.box(3.47 * sin(a), 2.13, 3.47 * cos(a), 1.87, 3.42, 0.3, bark, 0, a)
        b.box(3.64 * sin(a), 2.08, 3.64 * cos(a), 1.46, 3.28, 0.13, wood, 0, a)
      }
      for (let j = 0; j < 8; j++) {
        const a = (j * pi) / 4
        b.cyl(3.88 * sin(a), 5.5, 3.88 * cos(a), 0.12, 6.93, wood)
        b.box(
          3.62 * sin(a + pi / 8),
          6.86,
          3.62 * cos(a + pi / 8),
          3.12,
          0.15,
          0.15,
          wood,
          0,
          a + pi / 8,
        )
      }
      b.cyl(0, 5.47, 0, 4.12, 5.75, bark, 16)
      for (let k = 0; k < 4; k++)
        b.cyl(0, 12 + k * 0.91, 0, 3.77 - 0.78 * k, 13 + k * 0.91, k % 2 ? 0xd3452d : red, 16, 0.65)
      b.cyl(0, 15.78, 0, 0.68, 17.4, bark, 8, 0.35)
      b.orb(0, 17.4, 0, 0.47, 0.47, 0.47, brass, true)
      const wind = new Batch()
      for (let i = 0; i < 4; i++) {
        const a = (i * pi) / 2
        wind.rod(0, 0, 0, 7.77 * sin(a), 7.77 * cos(a), 0, 0.19, bark)
        for (let j = 0; j < 6; j++) {
          const r = 2.64 + j * 0.88
          wind.box(
            r * sin(a) + 0.77 * cos(a),
            r * cos(a) - 0.77 * sin(a),
            -0.2,
            1.51,
            0.87,
            0.13,
            j === 5 ? 0xec5926 : 0xffe7a5,
            0,
            0,
            -a,
          )
          wind.box(
            (r + 0.41) * sin(a) + 0.77 * cos(a),
            (r + 0.41) * cos(a) - 0.77 * sin(a),
            -0.1,
            1.66,
            0.08,
            0.15,
            wood,
            0,
            0,
            -a,
          )
        }
        wind.rod(
          2.2 * sin(a) + 1.55 * cos(a),
          2.2 * cos(a) - 1.55 * sin(a),
          -0.2,
          7.5 * sin(a) + 1.55 * cos(a),
          7.5 * cos(a) - 1.55 * sin(a),
          -0.2,
          0.09,
          wood,
        )
      }
      wind.rod(0, 0, -1.7, 0, 0, 0.48, 0.75, wood, 12)
      wind.rod(0, 0, 0.48, 0, 0, 0.78, 0.56, brass, 12)
      // Hand-painted sun on the hub and one narrow turquoise band on each sail.
      wind.rod(0, 0, 0.78, 0, 0, 0.85, 0.43, 0x19555d, 12)
      wind.orb(0, 0, 0.87, 0.27, 0.27, 0.12, 0xffdb64, true)
      for (let j = 0; j < 4; j++) {
        const a = j * pi * 0.5
        wind.box(
          6.39 * sin(a) + 0.77 * cos(a),
          6.39 * cos(a) - 0.77 * sin(a),
          -0.11,
          1.51,
          0.24,
          0.055,
          0x2d8d89,
          0,
          0,
          -a,
        )
        wind.rod(
          0.71 * sin(a),
          0.71 * cos(a),
          0.12,
          2.38 * sin(a) + 1.4 * cos(a),
          2.38 * cos(a) - 1.4 * sin(a),
          -0.08,
          0.054,
          brass,
          5,
        )
        if (!this.simple) {
          for (let k = 0; k < 6; k++) {
            const r = 2.64 + k * 0.88
            wind.box(
              r * sin(a) + 0.77 * cos(a),
              r * cos(a) - 0.77 * sin(a),
              -0.081,
              0.087,
              0.85,
              0.08,
              0xebae63,
              0,
              0,
              -a,
            )
          }
        }
      }
      if (s === 1) {
        for (let i = 0; i < 16; i++) {
          const a = (i * pi) / 8,
            X = sin(a),
            Z = cos(a)
          b.rod(3.57 * X, 12.41, 3.57 * Z, 0.64 * X, 15.92, 0.64 * Z, 0.065, 0xe68c38, 5)
          b.box(3.2 * X, 11.67, 3.2 * Z, 0.32, 0.49, 1.14, bark, 0, a)
          if (i % 2 === 0) {
            b.rod(3.71 * X, 0.73, 3.71 * Z, 3.31 * X, 5.43, 3.31 * Z, 0.16, wood)
            b.rod(3.37 * X, 4.2, 3.37 * Z, 4.03 * X, 5.48, 4.03 * Z, 0.14, bark)
            b.box(3.92 * X, 6.26, 3.92 * Z, 1.59, 0.48, 0.41, wood, 0, a)
            for (let k = -2; k <= 2; k++) {
              b.orb(4 * X + 0.32 * k * Z, 6.55, 4 * Z - 0.32 * k * X, 0.27, 0.31, 0.25, 0x50952b)
              b.orb(
                4.14 * X + 0.32 * k * Z,
                6.69 + 0.07 * cos(k),
                4.14 * Z - 0.32 * k * X,
                0.18,
                0.17,
                0.18,
                k % 2 ? 0xf44128 : 0xffc247,
              )
            }
          } else {
            b.box(3.11 * X, 7.44, 3.11 * Z, 0.23, 4.9, 0.26, wood, 0, a)
          }
        }
        b.cyl(0, 12.13, 0, 3.77, 12.33, 0xf6a744, 16)
        b.cyl(0, 5.69, 0, 4.16, 5.83, 0xc48546, 16)
        b.cyl(0, 0.51, 0, 4.04, 0.83, 0xd18c55, 16)
        b.cyl(0, 10.48, 0, 2.96, 10.78, wood, 16)
      }
      const spin = wind.mesh(group, !this.simple)
      spin.position.set(0, 11.5, 4.45)
      this.motions.push((t) => (spin.rotation.z = 0.55 + t * 0.33 + 0.088 * sin(0.75 * t)))
    } else {
      for (let i = 0; i < 5; i++) {
        const r = 3.72 - 0.33 * i
        b.cyl(0, 0.72 + i * 2.7, 0, r, 3.42 + i * 2.7, i % 2 ? red : 0xfff0ce, 16, (r - 0.33) / r)
      }
      b.cyl(0, 13.43, 0, 3.13, 14.07, 0x314361)
      b.cyl(0, 14.03, 0, 2.08, 16.86, 0xffc458)
      for (let i = 0; i < 12; i++) {
        const a = (i * pi) / 6
        b.cyl(2.01 * sin(a), 14, 2.01 * cos(a), 0.15, 16.95, 0x344163)
        b.cyl(2.98 * sin(a), 14, 2.98 * cos(a), 0.08, 15.04, 0x344163)
        b.box(
          2.89 * sin(a + pi / 12),
          15,
          2.89 * cos(a + pi / 12),
          1.64,
          0.15,
          0.15,
          0x344163,
          0,
          a + pi / 12,
        )
      }
      b.cyl(0, 16.76, 0, 2.75, 19, red, 16, 0.08)
      b.cyl(0, 18.55, 0, 0.16, 20, 0x263e5a)
      b.orb(0, 20, 0, 0.43, 0.43, 0.43, brass, true)
      if (s === 1) {
        // A rotating Fresnel lamp and a matched set of brass portholes.
        const light = new Batch()
        for (const z of [-1, 1]) {
          light.rod(0, 0, 1.97 * z, 0, 0, 2.23 * z, 0.93, 0xff9d27, 12)
          light.rod(0, 0, 2.23 * z, 0, 0, 2.31 * z, 0.71, 0xfffac1, 12)
        }
        const lens = light.mesh(group, false, true)
        lens.position.y = 15.51
        if (!this.simple) {
          this.glow(lens, 0, 0, 2.36, 5.2)
          this.glow(lens, 0, 0, -2.36, 5.2)
        }
        this.motions.push((t) => {
          lens.rotation.y = t * 0.66
        })
        b.cyl(0, 13.33, 0, 3.2, 13.53, brass, 16)
        b.cyl(0, 16.79, 0, 2.78, 16.96, brass, 16)
        b.cyl(0, 0.57, 0, 4.03, 0.86, 0x405577, 16)
        for (let j = 0; j < 8; j++) {
          const a = (j * pi) / 4,
            X = sin(a),
            Z = cos(a)
          b.rod(3.02 * X, 5, 3.02 * Z, 3.41 * X, 5, 3.41 * Z, 0.57, 0x37314a, 10)
          b.rod(3.41 * X, 5, 3.41 * Z, 3.49 * X, 5, 3.49 * Z, 0.49, brass, 10)
          b.rod(3.49 * X, 5, 3.49 * Z, 3.57 * X, 5, 3.57 * Z, 0.35, 0x265679, 10)
          b.rod(2.22 * X, 12.19, 2.22 * Z, 3.04 * X, 13.45, 3.04 * Z, 0.12, 0x30364f, 6)
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * pi) / 4,
        r = mill ? 2.94 : 2.66
      b.box(r * sin(a), 8.65, r * cos(a), 1.23, 1.9, 0.26, wood, 0, a)
      b.box((r + 0.15) * sin(a), 8.65, (r + 0.15) * cos(a), 0.96, 1.55, 0.1, 0x274663, 0, a)
      b.box((r + 0.2) * sin(a), 8.65, (r + 0.2) * cos(a), 1, 0.13, 0.14, brass, 0, a)
      b.box((r + 0.2) * sin(a), 8.65, (r + 0.2) * cos(a), 0.11, 1.55, 0.14, brass, 0, a)
    }
    b.mesh(group, !this.simple)
  }
  backdrop(lobby: boolean, map: number) {
    if (!lobby && map === 0) return valley(this.scene, this.simple, this.preview)
    const b = this.far,
      r = this.random
    for (let i = 0; i < 52; i++) {
      const a = (i * pi) / 26
      if (map !== 2) {
        const dist = 73 + 27 * r(),
          h = r() * 20 + 11
        b.orb(
          dist * sin(a),
          lobby ? -27 : -6,
          dist * cos(a),
          22,
          h,
          21,
          this.pick([0x549799, 0x5ca7a1, 0x709aaf, 0x557fb3]),
        )
        b.orb(
          65 * sin(a),
          lobby ? -18 : -6,
          65 * cos(a),
          17,
          8 + r() * 10,
          17,
          this.pick([0x71a439, 0x3e9a62, 0x2d846a]),
        )
      }
      const x = 95 * sin(a),
        z = 95 * cos(a),
        y = lobby ? r() * 7 + 4 : map === 2 && i % 2 === 0 ? r() * 5 - 3 : r() * 24 + 11
      if (!lobby && i % 2 === 0)
        for (let k = 0; k < 5; k++) {
          this.lit.orb(
            x + 6 * (k - 2),
            y + r() * 2,
            z + 2 * r(),
            10,
            2 + r() * 6,
            9,
            lobby ? 0xffedc4 : 0xfffaeb,
          )
        }
    }
  }
  glow(parent: T.Object3D, x: number, y: number, z: number, size: number) {
    const glow = new T.Sprite(radial(0xff9827, 0.39, true) as T.SpriteMaterial)
    glow.scale.set(size, size, 1)
    glow.position.set(x, y, z)
    parent.add(glow)
  }
  lantern(x: number, y: number, z: number, s: number) {
    const lamp = new T.Group(),
      b = new Batch(),
      lit = new Batch()
    lamp.position.set(x, y, z)
    lamp.scale.setScalar(s)
    const sides = 12,
      edge = 0x5c2231
    b.cyl(0, -0.28, 0, 0.013, 0.22, edge, 6)
    b.cyl(0, -0.265, 0, 0.063, -0.183, brass)
    b.cyl(0, -0.34, 0, 0.275, -0.245, edge, sides, 0.28)
    b.cyl(0, -0.35, 0, 0.277, -0.329, brass, sides, 0.95)
    b.cyl(0, -0.855, 0, 0.118, -0.756, edge, sides, 2.1)
    b.cyl(0, -0.796, 0, 0.233, -0.768, brass, sides, 1.08)
    b.cyl(0, -0.913, 0, 0.039, -0.83, 0x97262b, 10)
    b.orb(0, -0.911, 0, 0.051, 0.056, 0.051, brass, true)
    b.cyl(0, -1.121, 0, 0.057, -0.945, 0xd6312a, 9, 0.51)
    for (let j = 0; j < 12; j++) {
      const u = j / 12,
        v = (j + 1) / 12
      const r = 0.203 + 0.061 * sin(pi * u),
        R = 0.203 + 0.061 * sin(pi * v)
      const palette = [0xff823a, 0xff9838, 0xffb03f, 0xffc258, 0xffd66a, 0xffe684]
      lit.cyl(0, -0.777 + u * 0.44, 0, r, -0.777 + v * 0.44, palette[Math.min(j, 11 - j)], sides, R / r)
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 3) * pi,
        x = sin(a),
        z = cos(a)
      for (const sign of [-1, 1]) {
        b.rod(0.226 * x, -0.557 + sign * 0.219, 0.226 * z, 0.28 * x, -0.557, 0.28 * z, 0.007, brass, 4)
        lit.rod(
          0.23 * x,
          -0.557 + sign * 0.215,
          0.23 * z,
          0.255 * x,
          -0.557 + sign * 0.12,
          0.255 * z,
          0.011,
          0xfff09d,
          4,
        )
      }
    }
    for (let j = -2; j <= 2; j++) {
      const a = (j * pi) / 7,
        x = sin(a) * 0.268,
        z = cos(a) * 0.268
      const size = j === 0 ? 0.049 : 0.024
      b.box(x, -0.55, z, size, 0.011 + size, 0.011, 0x902529, 0, a, 0.785)
    }
    lit.mesh(lamp, false, true)
    b.mesh(lamp, false)
    this.glow(lamp, 0, -0.55, 0.26, 1.42)
    this.motions.push((t) => {
      const narrow = Math.max(0, Math.min(1, (1.45 - innerWidth / innerHeight) / 0.99))
      lamp.position.x = x * (1 - 0.69 * narrow)
      lamp.position.y = y + narrow * 0.245
      lamp.scale.setScalar(s * (1 - 0.32 * narrow))
      lamp.visible = s > 1 || narrow < 0.42
      lamp.rotation.z = 0.095 * sin(t * 1.63 + x) + 0.036 * sin(t * 3 + x)
    })
    this.scene.add(lamp)
  }
  water() {
    // The channel is long and narrow. Keep fragments off the land and use a
    // distorted intersection with the bridge plane instead of a second camera.
    const water = new T.Mesh(
      new T.PlaneGeometry(25, 190),
      new T.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        vertexShader: `varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
        fragmentShader: `varying vec3 world;
        uniform float time;
        void main(){
          vec2 p=world.xz;
          float drift=sin(1.9*p.x+time)+.7*cos(.91*p.y-time*.72);
          float current=sin(p.y*3.3+drift+time*1.29)+.5*sin(2.4*p.x-time*.79);
          float ripple=sin(p.y*9.+drift*2.+current*.92+time*2.7)*cos(.83*p.x+p.y*.46-time);
          float shore=abs(p.x+1.8*sin(p.y*.067));
          float dist=length(world-cameraPosition);
          float nearWater=1.-smoothstep(13.,48.,dist);
          float sunlight=smoothstep(1.6,4.1,abs(p.y+.72+.15*drift));
          vec3 water=mix(vec3(.006,.22,.52),vec3(.037,.76,.58),smoothstep(.42,9.,shore+current*.2));
          water+=vec3(.013,.072,.062)*current;
          water*=mix(vec3(.33,.51,.69),vec3(1.),sunlight);
          vec3 viewDir=normalize(world-cameraPosition);
          vec3 refl=vec3(viewDir.x,-viewDir.y,viewDir.z);
          vec3 sky=mix(vec3(.58,.8,.93),vec3(.16,.66,.97),smoothstep(.02,.53,refl.y));
          float fresnel=clamp(.49-refl.y,.0,.38);
          float ray=-p.y/(refl.z+0.00001);
          if(ray>0. && ray<48.){
            vec2 wall=vec2(p.x,0.)+ray*refl.xy+vec2(.17*drift,.32*current+.16*ripple);
            float arch=2.+5.*sqrt(max(0.,1.-wall.x*wall.x/49.));
            if((abs(wall.x)>7. || wall.y>arch) && wall.y<8.9){
              sky=mix(vec3(.038,.077,.148),vec3(.27,.18,.13),smoothstep(1.,8.,wall.y));
              fresnel=.56;
            }
          }
          water=mix(water,sky,fresnel);
          float flash=smoothstep(.7,.95,ripple)*smoothstep(-.3,1.1,current);
          float foam=smoothstep(6.6,7.8,shore+current*.46+ripple*.33);
          float glow=pow(max(0.,dot(refl,normalize(vec3(.4,.36,-1.)))),28.);
          water+=nearWater*(vec3(.12,.19,.2)*smoothstep(.9,1.08,current+ripple*.24)
                 +vec3(.48,.62,.65)*flash+vec3(.45,.32,.11)*glow*(flash*4.+.39))*sunlight;
          water=mix(water,vec3(.75,1.,.92),foam*.72);
          gl_FragColor=vec4(mix(water,vec3(.65,.89,.94),smoothstep(54.,114.,dist)),1.);
          #include <colorspace_fragment>
        }`,
      }),
    )
    water.rotation.x = -pi / 2
    water.renderOrder = 2
    this.scene.add(water)
    this.motions.push((t) => (water.material.uniforms.time!.value = t))
  }
  bridge() {
    const b = this.main,
      stone = [0xc49b76, 0xab795d, 0xb5866a, 0xc89671],
      sand = 0xf1c583,
      teal = 0x226c72,
      bronze = 0x72371b
    // Ribbon pennants hang from the *outside* of the parapet. Their roots stay
    // pinned as a small travelling gust lifts the free tips of the fabric.
    const streamers = new Batch()
    for (const s of [-1, 1]) {
      b.box(s * 12, 4, 0, 10, 8, 5.6, 0x89726e)
      for (let j = 0; j < 5; j++) {
        const h = 7.6 - 1.3 * j
        b.box(s * (18 + j * 2), 1 + h * 0.5, 0, 2, h - 2, 5.6, this.pick(stone))
        for (const z of [-2.57, 2.57]) b.box(s * (18 + j * 2), h + 0.21, z, 2, 0.61, 0.58, sand)
      }
      for (let j = 0; j < 14; j++) {
        const x = (j + 0.5) / 2,
          y = 2 + 5 * Math.sqrt(1 - (x / 7) ** 2)
        b.box(s * x, (y + 8) * 0.5, 0, 0.5, 8 - y, 5.6, this.pick(stone))
      }
      for (const z of [-1, 1]) {
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 4 + (i % 2); j++) {
            const half = i % 2 && (j === 0 || j === 4)
            const x = 8.25 + 2.5 * j - (i % 2) * 1.25 + (half ? (j === 0 ? 0.625 : -0.625) : 0)
            b.box(s * x, 0.66 + 1.26 * i, z * 2.82, half ? 1.2 : 2.44, 1.18, 0.22, this.pick(stone))
          }
        // Keystones on both faces follow the opening used by the physics solver.
        for (let j = 0; j < 11; j++) {
          const a = ((j + 0.5) * pi) / 22
          b.box(
            s * 7.42 * sin(a),
            2 + 5.33 * cos(a),
            z * 2.87,
            0.99,
            0.96,
            0.54,
            j % 2 ? sand : 0xe7a962,
            0,
            0,
            -s * Math.atan2(5 * sin(a), 7 * cos(a)),
          )
          const angle = -s * Math.atan2(5 * sin(a), 7 * cos(a))
          b.box(s * 7.72 * sin(a), 2 + 5.67 * cos(a), z * 3.14, 1.05, 0.2, 0.16, teal, 0, 0, angle)
          b.box(s * 7.17 * sin(a), 2 + 5.05 * cos(a), z * 3.14, 1.01, 0.115, 0.16, bronze, 0, 0, angle)
          if (j % 2 === 0) {
            b.box(
              s * 7.45 * sin(a),
              2 + 5.33 * cos(a),
              z * 3.18,
              0.18,
              0.18,
              0.08,
              bronze,
              0,
              0,
              pi / 4 + angle,
            )
          }
        }
        b.box(s * 8.15, 3.8, z * 2.9, 1.32, 7.6, 1.06, 0x9c7d68)
        b.box(s * 8.15, 1, z * 2.92, 1.75, 2, 1.47, 0x755e55)
        b.box(s * 8.15, 2, z * 2.92, 1.84, 0.32, 1.51, sand)
        b.box(s * 8.15, 7.4, z * 2.92, 1.6, 0.47, 1.33, sand)
        for (let k = 0; k < 12; k++)
          b.box(s * (k + 0.5) * 1.415, 8.35, z * 2.53, 1.38, 0.83, 0.57, this.pick(stone))
        b.box(s * 8.5, 8.76, z * 2.52, 17, 0.21, 0.76, sand)
        b.box(s * 8.5, 7.8, z * 2.82, 17, 0.27, 0.54, sand)
        b.box(s * 8.15, 4.77, z * 3.44, 0.86, 4.84, 0.1, teal)
        b.box(s * 8.15, 3.23, z * 3.5, 0.47, 0.47, 0.11, brass, 0, 0, pi / 4)
        const lampX = s * 8.15
        b.box(lampX, 6.87, z * 3.76, 0.27, 0.21, 1.67, bronze)
        b.cyl(lampX, 6.02, z * 4.32, 0.053, 6.89, bronze, 5)
        b.cyl(lampX, 5.91, z * 4.32, 0.57, 6.33, teal, 6, 0.32)
        b.cyl(lampX, 5.81, z * 4.32, 0.62, 5.94, brass, 6)
        this.lit.cyl(lampX, 4.84, z * 4.32, 0.33, 5.82, 0xffd555, 6, 1.27)
        b.cyl(lampX, 4.71, z * 4.32, 0.46, 4.86, bronze, 6)
        for (let i = 0; i < 6; i++) {
          const a = (i * pi) / 3
          b.rod(
            lampX + 0.33 * sin(a),
            4.83,
            z * 4.32 + 0.33 * cos(a),
            lampX + 0.42 * sin(a),
            5.83,
            z * 4.32 + 0.42 * cos(a),
            0.038,
            bronze,
            4,
          )
        }
        b.orb(lampX, 4.59, z * 4.32, 0.15, 0.26, 0.15, brass)
        if (!this.simple) this.glow(this.scene, lampX, 5.33, z * 4.74, 3.42)
        for (let j = 0; j < 26; j++) {
          const x = s * (9.52 + this.random() * 7.1)
          const h = this.random() * (1.13 + sin(j * 0.85))
          b.add(
            bud,
            x,
            8.38 - h / 2,
            z * 3,
            0.54,
            0.6 + h / 2,
            0.43,
            this.pick([0x55872b, 0x266b3a, 0x358140]),
          )
          b.orb(x, 8.66, z * 3, 0.58, 0.54, 0.53, this.pick([0x8cbe2f, 0x599a35]))
          if (this.simple) {
            if (j % 2 === 0) b.add(bud, x, 8.05 - h, z * 3.17, 0.33, 0.73, 0.28, 0xbf85ff)
          } else {
            for (let k = 0; k < 4; k++)
              b.orb(
                x + 0.11 * sin(k * 2),
                8.09 - h - 0.26 * k,
                z * 3.35,
                0.29 - 0.053 * k,
                0.25,
                0.26 - 0.051 * k,
                [0x9b58e3, 0xba79ec, 0xd398ff, 0xf2bcff][k],
              )
          }
        }
        // Keep the entire rope above the opening of the arch.
        const wire = (t: number) => 8.61 - 0.8 * sin(t * pi)
        for (let j = 0; j < 10; j++) {
          const x = s * (1.09 + j * 0.676),
            y = wire(j / 10),
            d = s * 0.676
          b.rod(x, y, z * 3.4, x + d, wire((j + 1) / 10), z * 3.4, 0.041, bronze, 4)
          const tint = new T.Color([0xf8a912, 0xf25128, 0xffdc7c, 0x159e9c][j % 4])
          const n = streamers.pos.length / 3,
            endY = wire((j + 1) / 10)
          for (const [across, down] of [
            [0.06, 0],
            [0.94, 0],
            [0.28, 0.34],
            [0.72, 0.34],
            [0.5, 0.67],
          ]) {
            streamers.pos.push(x + d * across, y + (endY - y) * across - down, z * 3.42)
            streamers.norm.push(0, 0.15, z)
            streamers.col.push(tint.r, tint.g, tint.b)
          }
          streamers.idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n + 2, n + 4, n + 3)
        }
      }
    }
    b.box(0, 7.84, 0, 34, 0.34, 5.6, 0xb58a6a)
    b.box(0, 8.04, 0, 34, 0.05, 3.96, 0xdbae79)
    if (!this.preview) {
      for (let j = 0; j < 36; j++)
        for (let i = 0; i < 4; i++) {
          b.box(
            -16.55 + j * 0.928 + (i % 2) * 0.43,
            8.076,
            -1.51 + i * 0.996,
            0.86,
            0.041,
            0.94,
            this.pick([0xd9ab83, 0xd8a571, 0xdead7b, 0xefbc88]),
          )
        }
    }
    for (const s of [-1, 1]) {
      b.box(0, 7.94, 3 * s, 1.73, 1.95, 0.63, sand)
      for (const sign of [-1, 1])
        for (let i = 0; i < 3; i++) {
          b.box(
            sign * (1.38 - 0.12 * i),
            8.56 - 0.34 * i,
            s * 3.47,
            1.44 - 0.19 * i,
            0.31,
            0.16,
            bronze,
            0,
            0,
            sign * 0.15,
          )
          b.box(
            sign * (1.38 - 0.12 * i),
            8.61 - 0.34 * i,
            s * 3.54,
            1.45 - 0.19 * i,
            0.21,
            0.17,
            0xffcd6f,
            0,
            0,
            sign * 0.15,
          )
        }
      b.rod(0, 8, 3 * s, 0, 8, 3.52 * s, 1.05, bronze, 12)
      b.rod(0, 8, 3.51 * s, 0, 8, 3.59 * s, 0.96, brass, 12)
      b.rod(0, 8, 3.58 * s, 0, 8, 3.62 * s, 0.83, teal, 12)
      b.orb(0, 8, 3.64 * s, 0.35, 0.35, 0.17, 0xffbe13, true)
      for (let j = 0; j < 8; j++) {
        const a = (j * pi) / 4
        this.lit.box(0.56 * sin(a), 8 + 0.56 * cos(a), 3.7 * s, 0.11, 0.26, 0.061, 0xffe994, 0, 0, -a)
      }
    }
    const flags = streamers.mesh(this.scene, false)
    flags.material.side = T.DoubleSide
    const cloth = flags.geometry.attributes.position
    const fixed = cloth.array.slice()
    this.motions.push((t) => {
      for (let j = 0; j < cloth.count; j++) {
        const x = fixed[j * 3],
          y = fixed[j * 3 + 1],
          z = fixed[j * 3 + 2]
        const depth = j % 5 === 4 ? 0.67 : j % 5 > 1 ? 0.34 : 0
        cloth.setZ(j, z + Math.sign(z) * depth * (0.38 + 0.23 * sin(t * 4.34 + x * 1.78 + y * 3.8)))
      }
      cloth.needsUpdate = true
    })
  }
  orchard(w: Layout) {
    const b = this.main,
      r = this.random
    const spring = w === worlds[0]
    const leaves = spring && !this.preview ? new Foliage() : null
    for (const { x, y, z, size: a } of w.trees) {
      if (this.simple && !spring) {
        b.orb(x, y + 0.079, z, 2.13 * a, 0.019, 1.91 * a, 0x569b40)
        b.orb(x, y + 0.09, z, 1.31 * a, 0.021, 1.42 * a, 0x44813d)
      }
      b.rod(x, y, z, x, y + 5.32 * a, z, 0.58 * a, bark, 8, 0.56)
      b.rod(x, y + 3 * a, z, x + 2.17 * a, y + 4.21 * a, z, 0.29 * a, wood, 7, 0.62)
      b.rod(x, y + 2 * a, z, x - 1.92 * a, y + 4.8 * a, z + 0.8 * a, 0.35 * a, wood, 7, 0.48)
      for (let j = 0; j < 4; j++) {
        b.rod(
          x,
          y + 0.67,
          z,
          x + 1.42 * a * sin((j * pi) / 2),
          y + 0.025,
          z + 1.42 * a * cos((j * pi) / 2),
          0.34 * a,
          bark,
          7,
          0.16,
        )
      }
      const flowering = spring && (Math.abs(x) === 21 || Math.abs(x) === 29 || Math.abs(z) === 42)
      const c = flowering ? 0xff9f99 : this.pick([0x92be27, 0x72ac2a, 0x58ab38, 0x358844])
      if (spring) {
        // A forked branch, moss and a soft border of ground cover.
        b.rod(x, y + 2.7 * a, z, x + 0.71 * a, y + 4.92 * a, z + 1.93 * a, 0.28 * a, bark, 6, 0.47)
        b.rod(x, y + 3.46 * a, z, x - 0.81 * a, y + 5.7 * a, z - 1.6 * a, 0.22 * a, wood, 6, 0.33)
        for (let i = 0; i < (this.simple ? 4 : 9); i++) {
          const angle = 2.4 * i,
            rad = 0.59 + r() * 0.71
          const X = x + sin(angle) * rad * a,
            Z = z + cos(angle) * rad * a
          b.orb(X, 2.13, Z, 0.46 * a, 0.28 * a, 0.54 * a, this.pick([0x3a8635, 0x67982b, 0x538535]))
          if (!this.simple) b.orb(X + 0.13, 2.31, Z, 0.25, 0.19, 0.24, i % 4 ? 0x9bba36 : 0xffdd37)
        }
      }
      for (let j = 0; j < 6; j++) {
        const dx = j === 5 ? 0 : 2 * a * sin(j * pi * 0.4),
          dz = j === 5 ? 0 : 1.75 * a * cos(j * pi * 0.4)
        const h = y + (5.45 + r() + (j === 5 ? 1.57 : 0)) * a
        leaves?.add(x + dx, h, z + dz, a, c, flowering, this.simple)
        this.canopy.orb(
          x + dx,
          h,
          z + dz,
          2 * a,
          1.72 * a,
          1.97 * a,
          j % 2 ? c : flowering ? 0xffc7b1 : this.pick([0x4ca437, 0x7dba32, 0x4f962c]),
          !this.simple,
        )
        if (spring) {
          const tone = flowering ? 0xffd5bd : this.pick([0x9fd138, 0xb7d03c, 0x71b438])
          this.canopy.orb(x + dx * 1.35, h + 1.02 * a, z + dz * 1.41, 1.18 * a, 0.87 * a, 1.19 * a, tone)
          if (!this.simple) {
            for (let k = 0; k < 3; k++) {
              const phase = j * pi * 0.4 + 0.41 * (k - 1)
              const X = x + dx + 1.68 * a * sin(phase),
                Z = z + dz + 1.62 * a * cos(phase)
              this.canopy.add(
                bud,
                X,
                h + (0.69 + 0.26 * sin(k * 2)) * a,
                Z,
                0.55 * a,
                0.28 * a,
                0.51 * a,
                tone,
                0,
                phase,
                0.43 * sin(phase),
              )
            }
          }
        }
        if (j === 5 || this.preview) continue
        for (let k = 0; k < 3; k++) {
          const X = x + 1.58 * dx + (r() - 0.5) * a,
            Y = h - 1.23 * a + r() * 0.24,
            Z = z + 1.64 * dz + (r() - 0.5) * a
          this.canopy.orb(
            X,
            Y,
            Z,
            0.28 * a,
            0.3 * a,
            0.28 * a,
            flowering ? 0xf87384 : k === 1 ? 0xffab0a : 0xfe3c23,
          )
          if (!this.simple)
            this.canopy.orb(
              X + 0.13,
              Y + 0.25,
              Z,
              0.2,
              0.11,
              0.11,
              flowering ? 0xffd8d0 : 0x85c727,
              false,
              0.42,
            )
        }
      }
    }
    if (leaves) this.motions.push(leaves.finish(this.scene))
    if (spring && !this.preview) {
      const blossomTree = w.trees.filter(
        (tree) => Math.abs(tree.x) === 21 || Math.abs(tree.x) === 29 || Math.abs(tree.z) === 42,
      )
      const count = this.simple ? 26 : 86
      const petals = new T.InstancedMesh(bud, new T.MeshBasicMaterial({ color: 0xffdaca }), count)
      const pose = new T.Object3D()
      petals.frustumCulled = false
      this.scene.add(petals)
      this.motions.push((t) => {
        for (let i = 0; i < count; i++) {
          const tree = blossomTree[i % blossomTree.length]
          const p = (t * 0.18 + i * 0.618) % 1,
            a = i * 3.743
          const size = 0.13 * sin(p * pi)
          pose.position.set(
            tree.x + 3.4 * cos(a) + 2 * p + 0.65 * sin(4 * t + i),
            2.1 + (1 - p) * 6.8 * tree.size,
            tree.z + 3.5 * sin(a) + 0.42 * cos(2 * t + i),
          )
          pose.rotation.set(3.2 * t + a, a, 2.3 * t + i)
          pose.scale.set(size, size * 0.24, size * 0.66)
          pose.updateMatrix()
          petals.setMatrixAt(i, pose.matrix)
        }
        petals.instanceMatrix.needsUpdate = true
      })
    }
  }
  mill(w: Layout) {
    const b = this.main,
      r = this.random
    this.water()
    this.bridge()
    this.tower(24, 2, 32, 1, true, -2.62)
    this.tower(-24, 2, -32, 1, false, 0.33)
    const track = new Batch()
    const grasses = [0x688d42, 0x5c8638, 0x87aa54, 0x7a9944]
    const meadow = new Batch()
    // Grass clumps use two-sided triangles with a dark base and sunlit tip.
    // Vary the wind by world position so leaves sway together in patches.
    const tuft = (x: number, y: number, z: number, size: number) => {
      for (let j = 0; j < 5; j++) {
        const n = meadow.pos.length / 3,
          a = 2.4 * j
        const x0 = x + size * 0.24 * sin(a),
          z0 = z + size * 0.24 * cos(a)
        const dx = 0.079 * size * cos(a),
          dz = 0.079 * size * sin(a)
        meadow.pos.push(
          x0 - dx,
          y,
          z0 + dz,
          x0 + dx,
          y,
          z0 - dz,
          x0 + sin(a) * size * 0.31,
          y + size * (0.52 + 0.58 * r()),
          z0 + cos(a) * size * 0.31,
        )
        meadow.col.push(0.041, 0.11, 0.042, 0.043, 0.16, 0.027, 0.46, 0.61, 0.168)
        for (let i = 0; i < 3; i++) meadow.norm.push(0, 0.96, 0.28)
        meadow.idx.push(n, n + 1, n + 2)
      }
    }
    for (const { min, max } of w.land) {
      const x = (min.x + max.x) / 2,
        z = (min.z + max.z) / 2,
        s = Math.sign(x),
        edge = s > 0 ? min.x : max.x
      b.box(x, 0.01, z, max.x - min.x, 2.9, 12, 0xb47448)
      b.box(x, 1.654, z, max.x - min.x, 0.63, 12, 0x617f3a)
      b.box(edge, 0.28, z, 0.44, 0.49, 12, 0xf2bb6f)
      // Reeds and lotus flowers hug the shallows outside the racing line.
      if (!this.preview) {
        const py = z + r() * 3
        for (let j = 0; j < (this.simple ? 2 : 4); j++) {
          const X = edge - s * (1.21 + r() * 0.67),
            Z = py + j * 0.61
          b.orb(X, 0.053, Z, 0.49, 0.055, 0.38, j % 2 ? 0x77ae27 : 0x439939)
          if (j === 0 && Math.abs(z) > 6) {
            for (let k = 0; k < 6; k++) {
              const a = (k * pi) / 3
              b.orb(X + 0.164 * sin(a), 0.149, Z + 0.164 * cos(a), 0.117, 0.12, 0.143, 0xffbbd4)
            }
            this.lit.orb(X, 0.21, Z, 0.125, 0.11, 0.125, 0xffca33)
          }
        }
        for (let j = 0; j < (this.simple ? 3 : 6); j++) {
          const X = edge - s * (0.47 + r() * 0.69),
            Z = z - 5.22 + r() * 9.73
          tuft(X, 0.05, Z, 0.92 + r() * 0.65)
          tuft(edge + s * r() * 1.75, 2, Z, 0.36 + r() * 0.58)
          if (!this.simple && j % 2) {
            const tip = 1.09 + r() * 0.43
            b.cyl(X, 0, Z, 0.03, tip, 0x528334, 4)
            b.cyl(X, tip - 0.21, Z, 0.089, tip + 0.245, 0x9d5222, 5)
          }
        }
      }
      for (let j = 0; j < 7; j++) {
        b.orb(edge + s * 0.25, 1.66, z - 5.3 + j * 1.76, 0.81, 0.45, 1.44, this.pick(grasses))
        b.orb(
          edge - s * r() * 0.86,
          0.35,
          z - 5.9 + r() * 12,
          0.89,
          0.34 + r(),
          0.86,
          this.pick([0xd6945b, 0x856d69, 0xb4937a]),
        )
      }
      if (!this.preview)
        for (let j = 0; j < (this.simple ? 6 : 12); j++) {
          const px = edge + s * (0.34 + r() * 36),
            pz = z - 5.8 + r() * 11.6
          const path = Math.sign(pz) * (19.5 + 2 * cos(((Math.abs(pz) - 4) * 0.28) / 1.2))
          if (Math.abs(px - path) < 1.92 || Math.abs(pz) < 3) continue
          const petal = this.pick([0xffd456, 0xfff5dc, 0xffa65e, 0xffdf80])
          const bloom = 2.24 + r() * 0.22
          tuft(px, 2, pz, 0.41)
          b.cyl(px, 2, pz, 0.015, bloom, 0x5d7826, 4)
          b.add(bud, px, bloom, pz, 0.1, 0.076, 0.097, petal)
          if (!this.simple) {
            b.add(bud, px + 0.05, bloom - 0.03, pz - 0.061, 0.07, 0.069, 0.084, petal)
            b.add(bud, px - 0.07, bloom - 0.02, pz + 0.06, 0.08, 0.062, 0.07, petal)
          }
        }
    }
    if (!this.preview) {
      const field = meadow.mesh(this.scene, false, true)
      field.material.side = T.DoubleSide
      const clock = { value: 0 }
      field.material.onBeforeCompile = (shader) => {
        shader.uniforms.windTime = clock
        shader.vertexShader =
          'uniform float windTime;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
          transformed.x += color.g>.6 ? .126*sin(position.z*.96+position.x*.57+windTime*2.7) : .0;`,
          )
      }
      this.motions.push((t) => {
        clock.value = t
      })
    }
    for (const s of [-1, 1]) {
      // The trail and split-rail fences meet the distant forest.
      for (let j = 0; j < 35; j++) {
        const z = 4 + j * 1.2
        track.orb(
          s * (19.5 + 2 * cos(j * 0.28)),
          2.024,
          z * s,
          1.85,
          0.069,
          1.82,
          j % 3 ? 0xe0b661 : 0xf5c577,
        )
      }
      for (let i = 0; i < 8; i++) {
        b.cyl(s * (29 + i * 2), 2, s * 25, 0.151, 3.41, wood, 7)
        if (i !== 0)
          for (const y of [2.4, 3.14]) b.box(s * (28 + i * 2), y, s * 25, 2, 0.21, 0.15, 0xc98b57)
      }
    }
    const trail = track.mesh(this.scene, !this.simple)
    this.motions.push(plantMeadow(this.scene, w, this.simple, this.preview, trail.material))
  }
  nests(w: Layout) {
    const b = this.main,
      r = this.random
    const woods = [0x63301b, 0x743b1c, 0x965129, 0x984f27, 0xd3873b, 0xbd6e34]
    const segments = this.simple ? 12 : 20
    const twine = new T.TorusGeometry(1.34, 0.097, 5, segments)
    const halo = new T.TorusGeometry(0.92, 0.032, 5, segments)
    const down = new Batch()
    down.simple = this.simple
    w.nests.forEach(({ x, y, z }, i) => {
      const team = i < 2 ? 0xffab0b : 0x368cff
      b.cyl(x, y - 1.94, z, 0.94, y - 1.36, wood, 14, 1.96)
      b.cyl(x, y - 1.54, z, 1.53, y - 1.14, 0xe6a348, 14, 1.18)
      this.lit.cyl(x, y - 2.04, z, 0.83, y - 1.91, team, 14, 1.33)
      b.add(twine, x, y - 1.79, z, 1, 1, 1, team, pi / 2)
      b.add(twine, x, y - 1.93, z, 0.84, 0.84, 0.67, brass, pi / 2)
      this.lit.add(halo, x, y - 2.27, z, 1, 1, 1, team, pi / 2)
      b.orb(x, y - 1.11, z, 1.66, 0.25, 1.65, 0xffdb87, !this.simple)
      for (let j = 0; j < (this.simple ? 12 : 42); j++) {
        const a = j * 2.4,
          radius = 0.08 + Math.sqrt(r()) * 1.41
        b.box(
          x + radius * sin(a),
          y - 0.86 - 0.066 * radius + r() * 0.037,
          z + radius * cos(a),
          0.31 + r() * 0.28,
          0.033,
          0.062,
          this.pick([0xffcb65, 0xffe6a3, 0xe49e42]),
          0,
          a + 0.31,
        )
      }
      for (let j = 0; j < segments; j++) {
        const a = (2 * pi * j) / segments
        const point = (k: number, t: number) => {
          const rad = 1.27 + 0.169 * k + 0.095 * sin(t * 6 + k * pi)
          return [x + rad * sin(t), y - 1.77 + k * 0.154 + 0.09 * sin(t * 3 + k * 0.8), z + rad * cos(t)]
        }
        for (let k = 0; k <= 5; k++) {
          if (this.simple && k % 2 === 0) continue
          const p = point(k, a),
            q = point(k, a + (2 * pi) / segments)
          b.rod(p[0], p[1], p[2], q[0], q[1], q[2], k === 5 ? 0.141 : 0.121, this.pick(woods), 5, 0.92)
        }
        b.rod(
          x + 1.18 * sin(a),
          y - 1.88,
          z + 1.18 * cos(a),
          x + 2.2 * sin(a + 0.26),
          y - 0.91 + r() * 0.19,
          z + 2.2 * cos(a + 0.26),
          0.11,
          this.pick(woods),
          5,
          0.55,
        )
        b.orb(
          x + 1.57 * sin(a),
          y - 1.01,
          z + 1.57 * cos(a),
          0.38,
          0.21,
          0.38,
          this.pick([0xffc258, 0xffdb77, 0xeaab44]),
        )
        if (j % 2 === 0) {
          const X = sin(a),
            Z = cos(a)
          b.box(x + 1.79 * X, y - 1.49, z + 1.79 * Z, 0.28, 0.84, 0.13, team, 0.67, a)
          b.box(x + 1.87 * X, y - 1.34, z + 1.87 * Z, 0.31, 0.16, 0.22, 0xffe785, 0.67, a)
          b.add(
            nugget,
            x + 2.01 * X,
            y - 0.85,
            z + 2.01 * Z,
            0.16,
            0.14,
            0.53,
            j % 4 ? team : 0xffedba,
            -0.86,
            a,
          )
          b.add(
            nugget,
            x + 1.93 * X + 0.18 * Z,
            y - 0.89,
            z + 1.93 * Z - 0.18 * X,
            0.15,
            0.13,
            0.47,
            0xffe298,
            -0.72,
            a + 0.53,
          )
          if (!this.simple) {
            b.add(
              nugget,
              x + 1.67 * X,
              y - 0.94,
              z + 1.67 * Z,
              0.54,
              0.144,
              0.247,
              0xffedad,
              -0.23,
              a + 0.29,
            )
            down.add(
              bud,
              x + 1.25 * X,
              y - 2.24 - 0.31 * sin(3 * a),
              z + 1.25 * Z,
              0.071,
              0.156,
              0.071,
              team,
            )
          }
        }
      }
    })
    if (down.idx.length) {
      const motes = down.mesh(this.scene, false, true)
      this.motions.push((t) => {
        motes.position.y = 0.185 * sin(t * 2.82)
      })
    }
  }
  wind(w: Layout) {
    const count = this.simple ? 8 : 18

    const leaves = new T.InstancedMesh(nugget, new T.MeshBasicMaterial(), count * w.flows.length)
    const tmp = new T.Object3D()
    leaves.frustumCulled = false
    for (let i = 0; i < leaves.count; i++)
      leaves.setColorAt(i, new T.Color(this.pick([0xfaffc4, 0xffce33, 0xebfc40, 0xff8623])))
    this.scene.add(leaves)
    // Thin tapering curls turn with the actual current, occupying little of
    // the screen so an opponent in the updraft stays readable.
    const currents: T.Mesh[] = []
    if (w === worlds[0] && !this.simple) {
      const vertices: number[] = [],
        triangles: number[] = []
      for (let k = 0; k < 4; k++) {
        for (let i = 0; i < 36; i++) {
          const phase = i / 35,
            a = k * 2.22 + phase * pi * 1.43,
            rad = 1.72 + 0.43 * sin(a)
          const y = 1 + k * 3 + phase * 2.56
          const n = vertices.length / 3
          vertices.push(
            rad * cos(a),
            y,
            rad * sin(a),
            rad * cos(a),
            y + 0.128 * sin(pi * phase),
            rad * sin(a),
          )
          if (i !== 35) triangles.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
        }
      }
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geometry.setIndex(triangles)
      const material = new T.MeshBasicMaterial({
        color: 0xffffcd,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.43,
        depthWrite: false,
      })
      for (const flow of w.flows) {
        const current = new T.Mesh(geometry, material)
        current.position.copy(flow)
        current.scale.y = Math.min(1, (w.height - flow.y) / 14)
        currents.push(current)
        this.scene.add(current)
      }
    }
    this.motions.push((t) => {
      let j = 0
      for (const current of currents) {
        current.rotation.y = -t * 1.66
        current.scale.x = current.scale.z = 1 + 0.088 * sin(t * 2.06)
      }
      for (const f of w.flows) {
        const h = Math.min(w.height - f.y, 18)
        for (let i = 0; i < count; i++) {
          const a = t * 2.6 + i * 2.086,
            progress = (t * 0.226 + i / count) % 1,
            rad = 1.84 + 0.75 * sin(progress * pi * 2)
          tmp.position.set(f.x + rad * cos(a), f.y + progress * h, f.z + rad * sin(a))
          tmp.rotation.set(a * 0.87, -a, 0.4)
          const s = 0.07 + 0.14 * sin(progress * pi)
          tmp.scale.set(s * 0.48, s * 0.29, s * 1.6)
          tmp.updateMatrix()
          leaves.setMatrixAt(j++, tmp.matrix)
        }
      }
      leaves.instanceMatrix.needsUpdate = true
    })
  }
  cottage({ x, y, z, w, h, d, attic }: House) {
    const b = this.main,
      r = this.random,
      top = y + h,
      roofY = top + (attic ? 3 : 0)
    const wall = this.pick([0xffde9d, 0xffc782, 0x7ad4cf, 0xf3a06f, 0xffdebd])
    const roof = this.pick([0xce4b35, 0xed6b39, 0xc94a29, 0x207784, 0xcc443b])
    b.box(x, y + h / 2, z, w, h, d, wall)
    b.box(x, y + 0.32, z, w + 0.22, 0.64, d + 0.22, 0x996c58)
    b.box(x, top - 0.24, z, w + 0.3, 0.48, d + 0.3, wood)
    const tile = new T.CylinderGeometry(0.13, 0.14, 1, this.simple ? 3 : 5, 1, true, 0, Math.PI)
    tile.rotateY(-Math.PI / 2)
    tile.rotateX(-Math.PI / 2)
    tile.rotateY(Math.PI / 2)
    for (const s of [-1, 1]) {
      if (attic) b.box(x + s * w * 0.46, top + 1.5, z, w * 0.08, 3, d, wood)
      const depth = z + s * (d / 2 + 0.033)
      for (const u of [-1, 1]) {
        b.box(x + u * (w * 0.5 - 0.13), y + h * 0.5, depth, 0.26, h, 0.22, wood)
        for (let j = 0; j < Math.floor(h / 3); j++) {
          const X = x + u * w * 0.27,
            Y = top - 1.91 - 3 * j
          b.box(X, Y, depth, 1.46, 1.91, 0.17, bark)
          b.box(X, Y, depth + s * 0.1, 1.19, 1.63, 0.1, j % 2 ? 0xffc240 : 0x37465d)
          b.box(X, Y, depth + s * 0.16, 1.28, 0.13, 0.09, 0xffdfa6)
          b.box(X, Y, depth + s * 0.16, 0.13, 1.71, 0.09, 0xffdfa6)
          if (!this.simple || j === 0) b.box(X, Y - 1.07, depth, 1.8, 0.22, 0.93, wood)
          if (!this.simple && j % 2 === 0)
            for (let k = 0; k < 5; k++) {
              b.orb(
                X + (r() - 0.5) * 1.46,
                Y - 0.77,
                depth + s * 0.29,
                0.28,
                0.26,
                0.23,
                k % 3 ? 0x739331 : 0xe24536,
              )
            }
          b.box(x + s * (w / 2 + 0.1), Y, z + u * d * 0.24, 0.25, 1.9, 1.32, wood)
          b.box(x + s * (w / 2 + 0.2), Y, z + u * d * 0.24, 0.19, 1.64, 1.07, 0x304360)
        }
      }
      b.box(x, y + 1.4, depth, 1.81, 2.8, 0.19, bark)
      b.box(x, y + 1.34, depth + s * 0.12, 1.49, 2.68, 0.22, wood)
      b.orb(x + 0.46, y + 1.22, depth + s * 0.24, 0.13, 0.13, 0.13, brass)
      // Cantilevered eaves, brass attic roundels and carved knee braces.
      const shutter = roof === 0x207784 ? 0x16627a : 0x267d77
      for (const u of [-1, 1]) {
        const X = x + u * w * 0.27
        if (!this.preview) {
          for (const side of [-1, 1]) {
            b.box(X + side * 0.97, top - 1.91, depth + s * 0.1, 0.44, 1.88, 0.13, shutter)
            if (!this.simple)
              for (const dy of [-0.56, 0.56])
                b.box(X + side * 0.97, top - 1.91 + dy, depth + s * 0.19, 0.42, 0.09, 0.09, 0x44afa0)
          }
          b.box(x + u * (w * 0.5 + 0.32), top - 1.89, z + s * d * 0.24, 0.14, 0.15, 1.24, 0xffd697)
          b.box(x + u * (w * 0.5 + 0.32), top - 1.89, z + s * d * 0.24, 0.14, 1.78, 0.11, 0xffd697)
        }
        b.box(
          x + u * w * 0.25,
          roofY + 1.04,
          depth + s * 0.48,
          Math.hypot(w / 2, 2.35) + 1.08,
          0.32,
          0.23,
          bark,
          0,
          0,
          -u * Math.atan(4.7 / w),
        )
        if (attic) {
          b.box(x + u * w * 0.4, top + 2.42, depth, 0.23, 1.4, 0.28, bark, 0, 0, -u * 0.81)
          b.box(x + u * w * 0.466, top + 0.4, depth, 0.8, 0.28, 0.35, brass)
        }
      }
      b.box(x, roofY - 0.03, depth, w + 0.54, 0.31, 0.38, wood)
      b.box(x, roofY + 1.09, depth + s * 0.12, 0.25, 2.13, 0.19, wood)
      b.rod(
        x,
        roofY + 0.98,
        depth + s * 0.2,
        x,
        roofY + 0.98,
        depth + s * 0.38,
        0.67,
        bark,
        this.simple ? 8 : 12,
      )
      b.rod(
        x,
        roofY + 0.98,
        depth + s * 0.38,
        x,
        roofY + 0.98,
        depth + s * 0.41,
        0.52,
        brass,
        this.simple ? 8 : 12,
      )
      this.lit.rod(
        x,
        roofY + 0.98,
        depth + s * 0.41,
        x,
        roofY + 0.98,
        depth + s * 0.43,
        0.405,
        0xffeca3,
        12,
      )
      b.box(x, roofY + 0.98, depth + s * 0.45, 0.09, 0.87, 0.08, wood)
      b.box(x, roofY + 0.98, depth + s * 0.45, 0.87, 0.09, 0.08, wood)
      if (!this.preview) {
        const fabric = this.pick([0xca3644, 0x148b83, 0x4371a8])
        for (let i = -2; i <= 2; i++) {
          const tint = i % 2 ? 0xffead0 : fabric
          b.box(x + i * 0.53, y + 3.12, depth + s * 0.61, 0.53, 0.105, 1.52, tint, s * 0.36)
          b.box(x + i * 0.53, y + 2.74, depth + s * 1.3, 0.53, 0.25, 0.12, tint)
        }
      }
      const pitch = Math.atan(4.7 / w)
      b.box(
        x + s * w * 0.25,
        roofY + 1.13,
        z,
        Math.hypot(w * 0.5, 2.35) + 1,
        0.39,
        d + 1,
        roof,
        0,
        0,
        -s * pitch,
      )
      // Ridge-to-eave pan tiles. Each rib is a single semicylinder.
      const rows = this.preview ? 6 : this.simple ? 10 : 17
      const length = Math.hypot(w / 2, 2.35) + 0.97
      const tileShade = roof === 0x207784 ? 0x3394a0 : 0xea6840
      for (let j = 0; j < rows; j++) {
        const Z = z + ((j - (rows - 1) / 2) * (d + 0.85)) / rows
        b.add(
          tile,
          x + s * w * 0.25,
          roofY + 1.34,
          Z,
          length,
          1,
          1,
          j % 3 ? tileShade : roof,
          0,
          0,
          -s * pitch,
        )
      }
      for (let i = 0; i < 5; i++) {
        b.box(
          x + s * w * (i + 0.58) * 0.1,
          roofY + 2.59 - (i + 0.58) * 0.47,
          z,
          0.11,
          0.08,
          d + 0.98,
          roof === 0x207784 ? 0x26596c : 0x9d3329,
          0,
          0,
          -s * pitch,
        )
      }
      for (let i = 0; i < 5; i++) {
        b.box(x, roofY + 0.23 + i * 0.45, depth, w * (0.8 - i * 0.19), 0.49, 0.18, wall)
      }
    }
    b.rod(x, roofY + 2.48, z - d * 0.5 - 0.67, x, roofY + 2.48, z + d * 0.5 + 0.67, 0.29, roof, 9)
  }
  city(w: Layout) {
    const b = this.main,
      r = this.random
    b.box(0, 0, 0, 115, 2, 115, 0xd39872)
    for (let i = -5; i <= 5; i++) {
      b.box(10 * i, 1.016, 0, 5, 0.026, 115, 0xb8856d)
      b.box(0, 1.032, 10 * i, 115, 0.026, 5, 0xb8856d)
    }
    for (let i = 0; i < (this.simple ? 100 : 200); i++) {
      b.box(
        90 * r() - 45,
        1.049,
        90 * r() - 45,
        1.8,
        0.019,
        1.3,
        this.pick([0xbd816a, 0xd89672, 0xd9a97b]),
      )
    }
    // A brass compass inlay marks the centre of the tiled piazza.
    for (const [radius, col] of [
      [8.9, 0x563e43],
      [8.6, 0xffcb70],
      [8.28, 0x375667],
      [6.4, 0xf7b752],
      [6.22, 0x417588],
    ]) {
      const high = 1.1 - radius * 0.004
      b.cyl(0, 1.05, 0, radius, high, col, 48)
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * pi) / 16
      b.box(7.31 * sin(a), 1.105, 7.31 * cos(a), 0.28, 0.03, i % 4 ? 0.64 : 1.55, 0xfed987, 0, a)
      if (i % 4 === 0) {
        b.add(
          bud,
          2.88 * sin(a),
          1.125,
          2.88 * cos(a),
          1.4,
          0.035,
          i % 8 ? 2 : 3.1,
          i % 8 ? 0xffbe53 : 0xffe6a3,
          0,
          a,
        )
      }
    }
    b.cyl(0, 1.12, 0, 1.49, 1.158, 0xffc957, 24)
    const fabric = new Batch()
    for (const { min, max } of w.chimneys) {
      if (max.x - min.x > 1) continue
      const x = (min.x + max.x) / 2,
        z = (min.z + max.z) / 2
      b.box(x, (min.y + max.y) / 2, z, 0.95, max.y - min.y, 0.95, 0x964732)
      b.box(x, max.y - 0.6, z, 1.08, 0.14, 1.08, 0xffb871)
      for (let j = 0; j < 3; j++)
        b.box(x + (j % 2 ? 0.15 : -0.22), max.y - 1 - j * 0.5, z, 0.43, 0.21, 1, 0xc96a49)
      b.box(x, max.y - 0.13, z, 1.27, 0.33, 1.27, 0xd87246)
      b.box(x, max.y + 0.04, z, 0.77, 0.03, 0.77, 0x582e26)
    }
    for (const s of [-1, 1]) {
      const x = 24 * s,
        roof = s > 0 ? 0x296f81 : 0xb1402a
      b.box(x, 9, 0, 6, 16, 6, 0xffd697)
      // Astrolabe dials face all four streets. The pivot of each hand
      // sits at the clock axle, so the minute and hour hands can turn independently.
      const slate = 0x203b5a,
        gold = 0xffcb64
      for (let i = 0; i < 4; i++) {
        const yaw = (i * pi) / 2,
          dx = sin(yaw),
          dz = cos(yaw)
        const X = x + 3.1 * dx,
          Z = 3.1 * dz
        const dial = (a: number, h: number, r: number, c: number) => {
          b.rod(X + dx * a, 15, Z + dz * a, X + dx * h, 15, Z + dz * h, r, c, this.simple ? 20 : 32)
        }
        b.box(X, 7.5, Z, 5.69, 10.3, 0.14, 0xf5c080, 0, yaw)
        b.box(X, 15, Z, 5.49, 5.33, 0.16, slate, 0, yaw)
        for (const u of [-1, 1]) {
          b.box(X + dz * u * 2.88, 9, Z - dx * u * 2.88, 0.45, 16, 0.47, 0x893e36, 0, yaw)
          for (const h of [3.65, 8.5, 10.56]) {
            const a = X + 1.43 * dz * u,
              f = Z - 1.43 * dx * u
            b.box(a, h, f, 1.1, h < 5 ? 3.5 : 1.81, 0.32, slate, 0, yaw)
            b.box(
              a + dx * 0.17,
              h,
              f + dz * 0.17,
              0.7,
              h < 5 ? 3 : 1.35,
              0.2,
              h > 9 ? 0xffb647 : 0x276383,
              0,
              yaw,
            )
            b.box(a + dx * 0.28, h, f + dz * 0.28, 0.1, h < 5 ? 3 : 1.35, 0.08, gold, 0, yaw)
          }
          b.box(X + 2.18 * u * dz, 18.22, Z - 2.18 * u * dx, 0.41, 1.7, 0.42, brass, 0, yaw)
          for (const j of [1, -1])
            b.add(
              bud,
              X + 2.14 * u * dz + dx * 0.12,
              15 + j * 2.04,
              Z - 2.14 * u * dx + dz * 0.12,
              0.25,
              0.49,
              0.18,
              gold,
              0,
              yaw,
            )
        }
        dial(0.06, 0.17, 2.56, bark)
        dial(0.17, 0.23, 2.45, brass)
        dial(0.23, 0.27, 2.34, gold)
        dial(0.27, 0.3, 2.17, slate)
        dial(0.3, 0.31, 1.66, brass)
        dial(0.31, 0.325, 1.6, 0x30798e)
        for (let j = 0; j < 24; j++) {
          const a = (j * pi) / 12
          this.lit.box(
            X + dx * 0.33 + dz * 1.91 * sin(a),
            15 + 1.91 * cos(a),
            Z + dz * 0.33 - dx * 1.91 * sin(a),
            j % 2 ? 0.06 : 0.16,
            j % 2 ? 0.13 : 0.37,
            0.045,
            j % 2 ? 0xffcb5e : 0xfff0a6,
            0,
            yaw,
            -a,
          )
          if (j % 2 === 0)
            b.add(
              bud,
              X + dx * 0.34 + dz * 0.98 * sin(a),
              15 + 0.98 * cos(a),
              Z + dz * 0.34 - dx * 0.98 * sin(a),
              0.19,
              0.47,
              0.06,
              j % 4 ? 0x469fa9 : brass,
              0,
              yaw,
              -a,
            )
        }
        dial(0.33, 0.4, 0.7, 0xf89f26)
        dial(0.4, 0.42, 0.51, 0xffe98a)
        const face = new T.Group()
        face.position.set(X + dx * 0.46, 15, Z + dz * 0.46)
        face.rotation.y = yaw
        this.scene.add(face)
        for (let j = 0; j < 2; j++) {
          const hand = new Batch(),
            length = j ? 1.67 : 1.18
          hand.box(0, length * 0.4, j * 0.09, 0.14, length * 1.2, 0.09, 0xfff6d2)
          hand.add(bud, 0, length * 0.87, j * 0.09, 0.18, 0.38, 0.085, gold)
          if (j === 1) hand.orb(0, 0, 0.2, 0.17, 0.17, 0.14, 0xc3452e)
          const moving = hand.mesh(face, false, true)
          this.motions.push((t) => {
            moving.rotation.z = (j ? -1.03 : 0.92) - (t * pi) / (j ? 30 : 360)
          })
        }
      }
      for (const y of [1.32, 6.53, 12, 17.69, 19.18]) {
        b.box(x, y, 0, 6.88, 0.52, 6.88, 0x733738)
        b.box(x, y + 0.21, 0, 7, 0.13, 7, gold)
      }
      b.box(x, 18.33, 0, 5.47, 1.35, 5.47, 0x29465a)
      for (let j = 0; j < 5; j++) {
        const radius = [4.82, 3.54, 2.73, 2, 1.34, 0.4]
        const y = 19.45 + j * 1.02
        b.cyl(x, y, 0, radius[j], y + 1.12, roof, 8, radius[j + 1] / radius[j])
        b.cyl(x, y - 0.07, 0, radius[j] + 0.06, y + 0.06, j % 2 ? 0xffbc53 : gold, 8)
      }
      for (const a of [-1, 1])
        for (const d of [-1, 1]) {
          const u = x + 2.94 * a,
            v = 2.94 * d
          b.cyl(u, 19.31, v, 0.59, 20.15, 0xffd697, 8)
          b.cyl(u, 20.11, v, 0.76, 21.96, roof, 8, 0.06)
          b.orb(u, 21.98, v, 0.21, 0.23, 0.21, gold)
        }
      b.cyl(x, 24.45, 0, 0.15, 26.36, wood)
      b.orb(x, 24.69, 0, 0.59, 0.63, 0.59, brass, true)
      b.orb(x, 26.37, 0, 0.29, 0.29, 0.29, gold, true)
      fabric.box(x + 1.13, 25.69, 0, 2.35, 0.9, 0.09, s > 0 ? 0x22b4bb : 0xf24f31)
      fabric.box(x + 0.7, 25.69, 0.01, 0.43, 0.43, 0.12, gold, 0, 0, pi / 4)
      const cap = new T.CylinderGeometry(0.24, 1, 1, 4, 1, false, Math.PI / 4)
      for (let j = -5; j <= 5; j++) {
        const h = 7 + r() * 13
        for (const v of [0, 1]) {
          const u = v === 0 ? j * 10 : 54 * s,
            z = v === 1 ? j * 10 : 54 * s
          this.far.box(u, h * 0.5, z, 8.52, h, 8.59, this.pick([0xe5a561, 0xbb7e56, 0xfacb92, 0xcd793c]))
          this.far.add(cap, u, h + 1.79, z, 6.53, 3.58, 6.53, this.pick([0xb43e2d, 0xc45c31, 0x348482]))
          this.far.box(u, h - 0.14, z, 9.21, 0.38, 9.21, 0x7d423a)
          if (!this.simple) this.far.box(u + 1.6, h + 1.95, z + 1, 0.92, 3.94, 0.97, 0xcd623f)
          for (const h1 of this.simple ? [0.38, 0.79] : [0.27, 0.63, 0.89])
            for (const offset of [-2, 0, 2]) {
              this.far.box(
                v === 0 ? u + offset : u - v * s * 4.3,
                h * h1,
                v === 1 ? z + offset : z - s * 4.3,
                v === 0 ? 1.37 : 0.24,
                1.53,
                v === 1 ? 1.37 : 0.24,
                0x513640,
              )
            }
        }
      }
      for (let j = -2; j <= 2; j++) {
        const u = j * 23,
          v = s * 68,
          h = 20 + 6 * sin(3 * u + s)
        this.far.cyl(u, 1, v, 5.6, h, 0xf9b57d, 10, 0.91)
        this.far.cyl(u, h - 0.4, v, 5.64, h + 1, 0xe6884c, 10)
        this.far.orb(u, h + 1, v, 5.34, 6.23, 5.34, j % 2 ? 0x227596 : 0xb33e36, true)
        this.far.cyl(u, h + 5, v, 0.6, h + 9, brass, 8, 0.28)
        this.far.orb(u, h + 9, v, 0.85, 0.85, 0.85, 0xffcf56)
      }
      for (const [X, Z, H, X2, Z2, H2] of [
        [-13, 17, 9, -29, 19, 14],
        [0, 26, 5, 15, 17, 10],
        [28, 34, 12, 38, 24, 7],
        [30, 11, 8, 15, 17, 10],
        [-29, 19, 14, -29, 34, 9],
      ]) {
        const curve = (a: number) => [
          s * (X + (X2 - X) * a),
          H + (H2 - H) * a - 2 * sin(a * pi),
          s * (Z + (Z2 - Z) * a),
        ]
        for (let i = 0; i < 12; i++) {
          const p = curve(i / 12),
            q = curve((i + 1) / 12)
          b.rod(p[0], p[1], p[2], q[0], q[1], q[2], 0.042, bark, 5)
          if (i >= 4 && i < 9)
            fabric.box(
              p[0],
              p[1] - 0.59,
              p[2],
              1.02,
              1.22,
              0.095,
              this.pick([0xffdb64, 0xfcf1b3, 0xe73926, 0x427ec2]),
              0.11,
              -Math.atan2(Z2 - Z, X2 - X),
              r() * 0.22 - 0.11,
            )
        }
      }
    }
    // All washing and pennants share one waving vertex shader.
    const cloth = fabric.mesh(this.scene, false)
    const clock = { value: 0 }
    cloth.material.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = clock
      shader.vertexShader =
        'uniform float windTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        float wave=sin(windTime*2.7+position.x*.9+position.y*1.7+position.z);
        transformed.z+=.24*wave;
        transformed.y+=.078*wave;`,
        )
    }
    this.motions.push((t) => {
      clock.value = t
    })
  }
  islands(w: Layout) {
    const b = this.main,
      r = this.random,
      stone = [0x5e5c81, 0x7373a0, 0x847195, 0x8e709a, 0x51567a]
    const gold = 0xefaa46,
      ivory = 0xffe6a3,
      slate = 0x354472
    const steps = this.simple ? 6 : 11
    const falls = new Batch(),
      mist = new Batch()
    const crystal = (X: number, Y: number, Z: number, height: number, tint: number) => {
      const R = Math.abs(height) * 0.17
      b.cyl(X, Y, Z, R, Y + height * 0.68, tint, 6, 0.86)
      b.cyl(X, Y + height * 0.68, Z, R * 0.86, Y + height, 0xacebfe, 6, 0.02)
    }
    for (const { min, max } of w.land) {
      const size = max.x - min.x,
        x = min.x + size / 2,
        y = max.y,
        z = min.z + size / 2
      b.box(x, (y - 2) / 2, z, size, y + 1.24, size, this.pick(stone))
      // Strata taper into the clouds, with blue crystal outcrops and hanging vines.
      const pillars = this.simple ? 12 : 20
      for (let j = 0; j < pillars; j++) {
        const a = (2 * j * pi) / pillars
        const reach = (size * 0.465) / Math.max(Math.abs(sin(a)), Math.abs(cos(a)))
        const X = x + reach * sin(a),
          Z = z + reach * cos(a)
        const edge = y * 0.43 + r() * 1.7
        b.cyl(X, edge, Z, size * 0.122, -3 - r() * 4, this.pick(stone), 5, 0.18)
        if (j % 3 === 0) {
          crystal(X + 1.06 * sin(a), y - 2, Z + 1.06 * cos(a), -2 - r() * 2, 0x449fe1)
        }
      }
      b.box(x, y - 0.23, z, size + 0.14, 0.46, size + 0.14, 0x36b88b)
      for (const s of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const L = x + s * size * 0.48,
            D = z + s * size * 0.48,
            u = size * (j / 6 - 0.4)
          for (const [X, Z] of [
            [L, z + u],
            [x + u, D],
          ]) {
            b.orb(X, y - 4.3, Z, 1.34, 4 + r() * 0.9, 1.38, this.pick(stone))
            b.orb(X, y - 0.27, Z, 1.54, 0.59, 1.45, this.pick([0x38b888, 0x5bdeb0, 0x3fc4a2]))
          }
        }
      }
      for (let j = 0; j < (this.simple ? 10 : 21); j++) {
        const a = r() * pi * 2
        const reach = (size * 0.5 + 0.97) / Math.max(Math.abs(sin(a)), Math.abs(cos(a)))
        const X = x + reach * sin(a),
          Z = z + reach * cos(a)
        const length = 1.2 + 3.1 * r()
        b.rod(X, y - 0.28, Z, X, y - length, Z, 0.19, 0x088775, 5, 0.26)
        for (let i = 0; i < 5; i++) {
          const u = i * 0.2
          b.orb(
            X + 0.21 * sin(a + 4 * i),
            y - 0.44 - u * length,
            Z + 0.17 * cos(a + 4 * i),
            0.31,
            0.45,
            0.28,
            i === 4 ? 0xfd94d1 : i % 2 ? 0x32d4a9 : 0x079777,
            false,
            0.46 * sin(i * 3),
          )
        }
      }
      for (let j = 0; j < (this.simple ? 12 : 25); j++) {
        const X = x + (r() - 0.5) * size,
          Z = z + (r() - 0.5) * size
        b.orb(X, y + 0.132, Z, 0.34, 0.45, 0.28, 0x51d5a5)
        b.orb(X, y + 0.43, Z, 0.21, 0.23, 0.22, this.pick([0xff81a4, 0xffe297]))
      }
      if (size < 12) continue
      const s = Math.sign(z)
      b.cyl(x, y - 0.04, z - s * 1.6, 2.7, y + 0.13, 0x10bacc, 18)
      this.lit.cyl(x, y + 0.13, z - s * 1.6, 2.36, y + 0.14, 0x47e9f2, 18)
      for (let j = 0; j < 15; j++) {
        const a = j * 0.34 - 0.85
        const X = x + 2.67 * sin(a),
          Z = z - s * 1.6 + s * 2.67 * cos(a)
        b.orb(X, y + 0.14, Z, 0.61, 0.27 + r() * 0.4, 0.66, this.pick(stone))
        if (j % 4 === 0) crystal(X, y + 0.18, Z, 1.1 + r() * 0.88, 0x32cec1)
      }
      b.box(x, y + 0.058, z - size * 0.31 * s, 3.8, 0.14, size * 0.46, 0x32d8ee)
      for (let j = 0; j < 12; j++) {
        const X = x + 0.32 * (j - 5.5),
          Z = z - s * (size * 0.5 + 1.26 + r() * 0.27)
        const lip = y - 0.28 + r() * 0.38
        const arc = (a: number) => Z + s * (1.97 - 2.85 * (1 - Math.exp(-7 * a)))
        const top = (a: number) => lip - (lip + 2.3) * a * a
        const color = this.pick([0x21c8ee, 0x28ddf5, 0x51e9ff, 0x25cfed])
        for (let k = 0; k < steps; k++) {
          const a = k / steps,
            c = (k + 1) / steps
          falls.rod(X, top(a), arc(a), X, top(c), arc(c), 0.29, color, this.simple ? 4 : 6)
        }
        this.lit.orb(X, lip + 0.12, Z + 0.71 * s, 0.56, 0.31, 0.81, 0xa3faff)
        for (let k = 0; k < 2; k++) {
          const radius = 0.49 + r() * 0.81
          mist.orb(
            X + r(),
            0.3 + r() * 1.67,
            Z - s * 1.15,
            radius,
            radius * 0.81,
            radius,
            0xf5ffff,
            !this.simple,
          )
        }
        for (let k = 0; k < (this.simple ? 2 : 5); k++) {
          const rad = 0.029 + r() * 0.095
          mist.orb(X + 2 * r() - 1, 1 + 3 * r(), Z - s * (1 + r() * 1.8), rad, rad, rad, 0xe2fbff)
        }
      }
    }
    const cascade = falls.mesh(this.scene, false, true)
    const timer = { value: 0 }
    cascade.material.onBeforeCompile = (shader) => {
      shader.uniforms.seconds = timer
      shader.vertexShader =
        'varying vec3 stream;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        stream=position;`,
        )
      shader.fragmentShader =
        'varying vec3 stream;uniform float seconds;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        float lane=floor(stream.x*9.);
        float speed=6.2+2.*sin(lane);
        float layer=sin(stream.y*1.2+lane*64.+seconds*speed);
        float streak=smoothstep(.86,1.,layer);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,1.,1.),.86*streak+.12*sin(4.*stream.x));
        diffuseColor.rgb=mix(vec3(.84,.99,1.),diffuseColor.rgb,smoothstep(.1,6.,stream.y));`,
        )
    }
    const spray = mist.mesh(this.scene, false, true)
    this.motions.push((t) => {
      timer.value = t
      spray.position.set(0.13 * sin(1.63 * t), 0.25 * sin(2.2 * t), 0.26 * cos(t))
    })
    for (const { min, max } of w.spans) {
      const x = (min.x + max.x) * 0.5,
        z = (min.z + max.z) * 0.5
      const s = Math.sign(z),
        k = (x * s + 9) * 0.5
      const y = (a: number) => 10.22 + a * 0.6 - 3 * sin((a * pi) / 10)
      const a = y(k - 0.5),
        b2 = y(k + 0.5),
        tilt = Math.atan((b2 - a) * 0.5) * s
      for (const i of [-0.5, 0.5]) {
        b.box(
          x + i,
          max.y - 0.16 + Math.tan(tilt) * i,
          z,
          0.91 / Math.cos(tilt),
          0.31,
          3.21,
          this.pick([wood, 0xb57442, 0xba8b51]),
          0,
          0,
          tilt,
        )
      }
      for (const side of [-1, 1]) {
        b.rod(x - s, a + 1, z + side * 1.48, x + s, b2 + 1, z + side * 1.48, 0.085, 0xc28944)
        const post = z + side * 1.48
        b.cyl(x, max.y - 0.25, post, 0.12, max.y + 1.21, bark)
        b.cyl(x, max.y + 0.82, post, 0.17, max.y + 1.045, gold)
        if (k % 3 === 0) {
          this.lit.orb(x, max.y + 1.34, post, 0.28, 0.37, 0.28, 0xffdb7d)
          b.cyl(x, max.y + 1.62, post, 0.31, max.y + 1.79, slate, 6, 0.1)
          b.rod(x, max.y - 0.16, post, x, max.y - 1.11, post, 0.07, gold)
          this.lit.add(bud, x, max.y - 1.21, post, 0.19, 0.37, 0.19, 0x70ffff)
        }
      }
    }
    for (const { x, y, z } of w.rings) {
      for (let i = 0; i < 24; i++) {
        const a = (i * pi) / 12,
          X = x + 5.52 * sin(a),
          Y = y + 5.52 * cos(a)
        b.box(X, Y, z, 1.49, 1.43, 1.48, i % 3 ? slate : 0x58648e, 0, 0, -a)
        this.lit.box(x + 4.83 * sin(a), y + 4.83 * cos(a), z, 1.28, 0.19, 1.54, 0x61fcff, 0, 0, -a)
        b.box(x + 6.21 * sin(a), y + 6.21 * cos(a), z, 1.66, 0.19, 1.58, gold, 0, 0, -a)
        for (const s of [-1, 1]) {
          const Z = z + s * 0.78
          b.box(x + 5.01 * sin(a), y + 5.01 * cos(a), Z, 1.36, 0.16, 0.13, ivory, 0, 0, -a)
          b.box(x + 6.03 * sin(a), y + 6.03 * cos(a), Z, 1.57, 0.14, 0.12, gold, 0, 0, -a)
          if (i % 3 === 0) {
            b.box(X, Y, Z, 1.08, 1.09, 0.27, gold, 0, 0, pi / 4 - a)
            b.box(X, Y, Z + s * 0.11, 0.87, 0.87, 0.22, slate, 0, 0, pi / 4 - a)
            this.lit.add(bud, X, Y, Z + s * 0.24, 0.39, 0.56, 0.23, 0x5dffff, 0, 0, -a)
          } else {
            this.lit.add(bud, X, Y, Z, 0.13, 0.31, 0.09, 0xffe48a, 0, 0, -a)
            for (const h of [-1, 1])
              b.box(X + h * 0.35 * cos(a), Y - h * 0.35 * sin(a), Z, 0.078, 0.43, 0.09, gold, 0, 0, -a)
          }
        }
      }
    }
    // Remote sanctuaries establish depth without adding obstacles to the playable area.
    for (let i = 0; i < 10; i++) {
      const a = (i * pi) / 5,
        radius = 70 + 9 * sin(i),
        x = radius * sin(a),
        z = radius * cos(a),
        y = 8 + 17 * r()
      const far = this.far
      far.cyl(x, y, z, 8, y - 18, this.pick(stone), 9, 0.12)
      far.cyl(x, y, z, 8.48, y + 1.5, 0x31c9ad, 9, 0.95)
      if (i % 3 === 1) {
        // Smaller forest islets interrupt the distant colonnades.
        for (const j of [-1, 0, 1]) {
          const X = x + j * 3.1,
            h = y + (j === 0 ? 8 : 5.7)
          far.cyl(X, y + 1, z, 0.61, h, bark, 6, 0.49)
          far.orb(X, h, z, 3.4, 4.2, 3.34, j === 0 ? 0x4ea18c : 0x35b898, true)
        }
        far.cyl(x, y, z - 8, 1.32, -7, 0x42c8ee, 7, 0.81)
        continue
      }
      far.cyl(x, y + 1.5, z, 5.6, y + 2, ivory, 9)
      for (let j = 0; j < 8; j++) {
        const X = x + 4 * sin((j * pi) / 4),
          Z = z + 4 * cos((j * pi) / 4)
        far.cyl(X, y + 2, Z, 0.46, y + 8.6, 0xffe5b3, 7, 0.8)
        far.cyl(X, y + 8.15, Z, 0.61, y + 8.6, gold, 7)
      }
      far.cyl(x, y + 8.6, z, 5.7, y + 9.4, ivory, 8)
      far.cyl(x, y + 9.4, z, 6.37, y + 12.4, 0x345688, 8, 0.35)
      far.cyl(x, y + 12.4, z, 2.3, y + 15.2, gold, 8, 0.03)
      this.lit.add(bud, x, y + 15.6, z, 0.6, 0.96, 0.6, 0x9fffff)
      if (i % 2 === 0) far.cyl(x, y, z - 8, 1.32, -7, 0x42c8ee, 7, 0.81)
    }
    const clouds = new Batch()
    for (let i = 0; i < 42; i++) {
      const a = (i * pi) / 21,
        R = 47 + 19 * sin(i * 2.31)
      const X = R * sin(a),
        Z = R * cos(a)
      clouds.orb(X, 1.48, Z, 6, 2.3, 4, 0xfffaff, !this.simple)
      clouds.orb(X + 3.1, 0.37, Z + 1, 6, 2.3, 5, 0xecf5ff)
      clouds.orb(X - 2.51, 0.45, Z - 0.2, 5, 2.9, 5, 0xfffefe)
    }
    const drift = clouds.mesh(this.scene, false, true)
    this.motions.push((t) => {
      drift.position.x = 2.3 * sin(t * 0.17)
      drift.position.z = 1.2 * cos(t * 0.18)
    })
    for (let i = 0; i < 105; i++) {
      const x = r() * 170 - 85,
        z = r() * 170 - 85
      this.lit.orb(x, -4 + r(), z, 17, 4.3, 17, this.pick([0xe8ecff, 0xfff5f6, 0xfffaff]))
      if (Math.hypot(x, z) > 82) {
        const Y = 4 + r() * 26
        this.far.orb(x, Y, z, 5, 5 + r() * 6, 5, this.pick(stone))
        this.far.orb(x, Y + 5, z, 4.6, 2.1, 4.6, 0x33b38e)
      }
    }
  }
  terrace() {
    const b = this.main,
      r = this.random
    const base = 0x9b5631
    platform(this.scene, this.simple)
    this.motions.push(gardenFrame(this.scene, this.simple))
    b.box(0, -0.14, 0.6, 10, 0.06, 5.4, bark)
    const shade = new T.Mesh(
      new T.PlaneGeometry(2.4, 1.47),
      radial(0x180d27, 0.78) as T.MeshBasicMaterial,
    )
    shade.rotation.x = -pi / 2
    shade.position.set(0.03, 0.021, 0.06)
    this.scene.add(shade)
    for (const s of [-1, 1]) {
      // Ancient knotted tree with two lower boughs for the other players.
      b.rod(6 * s, -4, -1, 4.76 * s, 2.4, -1.37, 1.55, bark, 10, 0.71)
      // Ridges and little shelf fungi on the trunks framing wider views.
      for (let j = 0; j < 8; j++) {
        const a = 1.38 + j * 0.257
        const u = Math.cos(a),
          v = Math.sin(a)
        b.rod(
          s * (5.36 + 1.35 * u),
          -0.7,
          -1.19 + 1.35 * v,
          s * (4.76 + 1.09 * u),
          2.4,
          -1.37 + 1.09 * v,
          0.057 + 0.034 * (j % 3),
          [0x5d3026, 0x83402a, 0x643227][j % 3],
          6,
          0.6,
        )
      }
      for (let j = 0; j < 5; j++) {
        const x = s * (4.15 + 0.245 * sin(j * 2.7)),
          z = -0.8 + 0.28 * cos(j * 2.7),
          y = 0.31 + j * 0.29
        b.orb(x, y, z, 0.27, 0.078, 0.23, 0xffd294, true)
        b.orb(x, y + 0.045, z, 0.26, 0.106, 0.23, 0xd4662b, true)
      }
      b.rod(5.1 * s, -0.2, -1.4, 4.54 * s, -0.42, -6.1, 0.65, wood, 9, 0.5)
      b.rod(4.54 * s, -0.42, -6.1, 3.39 * s, -0.05, -5, 0.31, base, 9, 0.6)
      b.rod(5 * s, 1.55, -1.47, 3 * s, 2.63, -1.4, 0.51, bark, 10, 0.7)
      b.rod(3 * s, 2.63, -1.4, 0.44 * s, 2.95, -1.1, 0.32, wood, 8, 0.48)
      b.rod(4.28 * s, 2.15, -1.47, 2.97 * s, 2.2, -0.92, 0.17, wood, 8, 0.48)
      this.lantern(s * 2.93, 2.22, -0.99, s > 0 ? 1.04 : 1.14)
      this.lantern(1.75 * s, 2.38, -1.02, 0.63)
      for (let i = 0; i < 22; i++) {
        const a = i / 22,
          d = 4.34 - a * 3.86,
          y = 2.2 + 1.1 * a
        b.orb(
          s * d,
          y,
          -2.3 - r(),
          0.49 + r() * 0.5,
          0.35 + r() * 0.54,
          1.3,
          this.pick([0x145646, 0x237357, 0x568b34, 0x154533]),
          true,
        )
        for (let j = 0; j < 3; j++) {
          b.orb(
            s * (d + r() - 0.5),
            y - r() * 0.75,
            -1.1 - 0.6 * r(),
            0.05 + r() * 0.058,
            0.14 + 0.12 * r(),
            0.066,
            this.pick([0x52a048, 0x79ab3f, 0xc3bb40, 0xffc146]),
            false,
            (r() - 0.5) * 2.1,
          )
        }
      }
      for (let i = 0; i < 3; i++) {
        const x = s * (2.08 + i * 1.18),
          z = -1.87 + i * 0.09
        b.cyl(x, 0, z, 0.136, 0.72, wood, 10, 0.89)
        b.cyl(x, 0.72, z, 0.135, 0.755, 0xecad61, 10)
        for (let k = 0; k < 4; k++)
          b.cyl(x, 0.48 + 0.04 * k, z, 0.143, 0.515 + 0.04 * k, k % 2 ? 0xa06c42 : 0xe8934a)
        if (i > 0)
          for (let k = 0; k < 9; k++) {
            b.rod(
              x - (s * k * 1.18) / 9,
              0.56 - 0.18 * sin((k * pi) / 9),
              z - k * 0.01,
              x - (s * (k + 1) * 1.18) / 9,
              0.56 - 0.18 * sin(((k + 1) * pi) / 9),
              z - (k + 1) * 0.01,
              0.03,
              0xffbc66,
            )
          }
      }
      for (let i = 0; i < (this.simple ? 54 : 80); i++) {
        const x = s * (2.23 + r() * 2),
          z = -1.98 + r() * 2.9
        b.orb(
          x,
          0.03 + r() * 0.1,
          z,
          0.105,
          0.15 + r() * 0.24,
          0.065,
          this.pick([0x317745, 0x6da331, 0x9db92f]),
          false,
          1.4 * (r() - 0.5),
        )
        if (i % 4 === 0) {
          const y = 0.18 + 0.33 * r(),
            p = this.pick([0xffcf46, 0xff6934, 0xffefb5])
          b.cyl(x, 0, z, 0.011, y, 0x47692d, 5)
          for (let k = 0; k < 6; k++)
            b.orb(
              x + 0.071 * sin((k * pi) / 3),
              y + 0.071 * cos((k * pi) / 3),
              z,
              0.041,
              0.067,
              0.042,
              p,
              false,
              (-k * pi) / 3,
            )
          b.orb(x, y, z + 0.03, 0.043, 0.043, 0.043, brass, true)
        }
      }
      for (let i = 0; i < 27; i++) {
        b.orb(
          (1.54 + r() * 1.5) * s,
          0.012 + r() * 0.032,
          r() * 3.32 - 1.66,
          0.054 + r() * 0.026,
          0.013,
          0.126,
          this.pick([0xd56919, 0xdfab2d, 0xfaa42a, 0xd35821, 0x98b430]),
        )
      }
    }
    // A sprig behind each corner of the rug for narrow views.
    const sprigs = new Batch()
    for (const side of [-1, 1]) {
      for (let j = 0; j < 24; j++) {
        const a = j * 2.402,
          x = side * (1.17 + 0.28 * sin(a)),
          z = -1.24 + 0.35 * cos(a)
        const height = 0.14 + 0.075 * cos(1.7 * a)
        sprigs.orb(
          x,
          0.05,
          z,
          0.061,
          height,
          0.07,
          [0x548837, 0x2d814d, 0xabc02e][j % 3],
          true,
          0.8 * sin(1.3 * a),
        )
        if (j % 4) continue
        const y = 0.27 + 0.095 * sin(j)
        sprigs.cyl(x, 0.08, z, 0.01, y, 0x668432, 5)
        for (let k = 0; k < 6; k++) {
          const angle = (pi * k) / 3
          sprigs.orb(
            x + 0.047 * sin(angle),
            y + 0.047 * cos(angle),
            z,
            0.035,
            0.059,
            0.028,
            [0xffc635, 0xff6452, 0xfff0d7][j % 3],
            true,
            -angle,
          )
        }
        sprigs.orb(x, y, z + 0.03, 0.037, 0.037, 0.026, brass, true)
      }
    }
    const corners = sprigs.mesh(this.scene, false)
    this.motions.push(() => {
      const aspect = innerWidth / innerHeight
      corners.visible = aspect < 1.53
      corners.scale.x = Math.max(0.9, Math.min(1.72, aspect * 1.98))
    })
    // Wood-lined river valley below the tree.
    this.tower(-9.65, -4.65, -23, 0.447, true, 0.32)
    this.tower(12.05, -5.7, -30, 0.429, false, -0.1)
    this.far.box(0, -5.72, -43, 105, 0.7, 78, 0x42c8cf)
    for (let i = 0; i < (this.simple ? 52 : 100); i++) {
      const z = 8 + r() * 54,
        s = i % 2 === 0 ? 1 : -1,
        x = s * (4.67 + 2.35 * sin(0.24 * z) + r() * 23)
      this.far.orb(
        x,
        -6.45,
        -z,
        4 + r(),
        3.4 + r() * 1.7,
        5.6,
        this.pick([0x579e38, 0x8db734, 0x277c56, 0x33964a]),
      )
      for (let k = 0; k < 3; k++) {
        this.far.orb(
          x + r(),
          -3.52 + r() * 1.48,
          -z + r() * 2,
          1.47,
          1.6,
          1.61,
          this.pick([0x168276, 0x57974d, 0xeb8d3e, 0x72a957]),
        )
      }
    }
    // Tapered evergreen ridges give the valley depth behind the mill.
    for (let i = 0; i < 136; i++) {
      const side = i % 2 ? 1 : -1
      const x = side * (r() * 31 + 1.9),
        z = -(12 + r() * 51)
      const tall = 2 + r() * 2.5,
        base = -3.85 - r() * 1.25
      for (let j = 0; j < 3; j++) {
        this.far.cyl(
          x,
          base + tall * 0.252 * j,
          z,
          tall * (0.29 - 0.048 * j),
          base + tall * (0.51 + j * 0.266),
          [0x104f56, 0x1d685b, 0x348b69][j],
          6,
          0.028,
        )
      }
    }
    const clouds = new Batch()
    for (let j = 0; j < 12; j++) {
      const x = (r() - 0.5) * 80,
        y = r() * 5.4 + 1.6,
        z = -64 - r() * 12
      if (x > 9 && x < 26) continue
      for (let k = 0; k < 4; k++)
        clouds.orb(
          x + k * 2.7,
          y + 0.36 * r(),
          z - r() * 3,
          2 + 1.86 * r(),
          0.15 + 0.45 * r(),
          0.8,
          0xffdeb1,
          true,
        )
    }
    const cloudLayer = clouds.mesh(this.scene, false, true)
    this.motions.push((t) => (cloudLayer.position.x = sin(t * 0.084) * 3))
  }
}

export function scenery(
  scene: T.Scene,
  map: number,
  lobby: boolean,
  mobile: boolean,
  nests = true,
  preview = false,
): Motion {
  const sky = atmosphere(scene, lobby, map, mobile || preview)
  const garden = new Garden(scene, mobile || preview, preview)
  garden.backdrop(lobby, map)
  if (lobby) garden.terrace()
  else {
    const world = worlds[map]!
    if (map === 0) garden.mill(world)
    if (map === 1) garden.city(world)
    if (map === 2) garden.islands(world)
    garden.orchard(world)
    for (const house of world.houses) garden.cottage(house)
    if (nests) garden.nests(world)
    if (!preview) garden.wind(world)
  }
  garden.flush()
  const ticks = [...garden.motions, sky]
  return (t) => {
    for (const tick of ticks) tick(t)
  }
}
