import * as T from 'three'

// Coordinates on the plumage pattern are measured around the bird, from the
// centre of the breast (0) to the seam at the nape (±512). Height is linear.
// Mirroring the field marks keeps them continuous over the curved model.
type Brush = CanvasRenderingContext2D
const { cos, sin, PI } = Math
const canvases = new Map<string, HTMLCanvasElement>()
type Paint = string | CanvasGradient
function dye(a: string, b: string, amount: number) {
  return '#' + new T.Color(a).lerp(new T.Color(b), amount).getHexString()
}
function pattern(k: number, palette: string[], head: boolean, small: boolean) {
  const [back, dark, cream, gold, ink] = palette
  const key = [k, back, gold, head, small].join('/')
  const found = canvases.get(key)
  if (found) return found
  const canvas = document.createElement('canvas')
  canvas.width = small ? 384 : 1024
  canvas.height = canvas.width / 2
  const g: Brush = canvas.getContext('2d')!
  g.scale(canvas.width / 1024, canvas.height / 512)
  g.translate(512, 0)
  let seed = 812 + k
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function fade(start: number, end: number, ...colors: string[]) {
    const grad = g.createLinearGradient(0, start, 0, end)
    colors.forEach((v, i) => grad.addColorStop(i / (colors.length - 1), v))
    return grad
  }
  function shape(color: Paint, path: string) {
    g.fillStyle = color
    g.fill(new Path2D(path))
  }
  function mirrored(draw: () => void) {
    g.save()
    draw()
    g.scale(-1, 1)
    draw()
    g.restore()
  }
  function spot(x: number, y: number, w: number, h: number, a: number, paint: Paint) {
    g.fillStyle = paint
    g.beginPath()
    g.ellipse(x, y, w, h, a, 0, PI * 2)
    g.fill()
  }
  const feather = new Path2D('M0 -1Q1.5 .2 0 1.15Q-1.5 .2 0 -1')
  function drop(x: number, y: number, w: number, h: number, angle: number, c: Paint) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.scale(w, h)
    g.fillStyle = c
    g.fill(feather)
    g.restore()
  }
  // Short, nested rows of coverts with lighter feather edges.
  function bars(
    start: number,
    stop: number,
    dy: number,
    dx: number,
    c: string,
    power: number,
    limit: number,
  ) {
    const curve = new Path2D('M-1 0Q0 1.72 1 0Q0 1.13 -1 0')
    for (let j = 0; start + j * dy < stop; j++)
      for (let i = -1; i <= 1 + 1024 / dx; i++) {
        const x = (i + 0.5 * (j % 2)) * dx - 512
        if (Math.abs(x) < limit) continue
        const y = start + j * dy + 8 * sin(x * 0.034 + j * 0.13) + rand() * 6
        g.save()
        g.translate(x, y)
        g.scale(dx * 0.52, dy * (0.7 + rand() * 0.36))
        g.globalAlpha = power * (0.35 + 0.65 * rand())
        g.fillStyle = c
        g.fill(curve)
        g.restore()
      }
  }
  const owl = k === 3,
    hum = k === 4,
    falcon = k === 2,
    swallow = k === 1
  const top = hum ? dye(back, '#45ffc4', 0.36) : dye(back, '#ffecb3', 0.115)
  const throat = fade(182, 525, dye(cream, back, 0.18), cream, dye(cream, '#da7534', 0.25))
  const mask = fade(107, 305, dark, ink, dark)
  g.fillStyle = fade(0, 512, top, back, dark, ink)
  g.fillRect(-512, 0, 1024, 512)
  if (head) {
    bars(30, 402, 30, 38, cream, 0.19, 184)
    bars(56, 162, 28, 32, cream, 0.21, 0)
    if (owl) {
      // The cream facial disk is two adjoining lobes, shaded under the brows.
      mirrored(() => {
        shape(dark, 'M-1 77 C123 17 229 94 231 247 Q231 406 119 458 L-1 509Z')
        shape(
          fade(63, 430, '#e4ae72', cream, '#fadb9e', back),
          'M-1 126 C85 35 191 69 202 205 Q216 341 137 417 L133 397 Q112 445 70 461 L80 440 L-1 492Z',
        )
        for (let j = 0; j < 20; j++) {
          const a = j * 0.245 + 0.29
          spot(77 + 104 * cos(a), 243 + 154 * sin(a), 3, 18, 0.5 * PI + a, '#a9502030')
        }
        spot(78, 232, 71, 107, 0, '#e29a50')
        spot(78, 232, 65, 101, 0, '#873f29')
        shape('#fff2c5', 'M0 195 Q51 47 178 98 Q62 110 0 243Z')
        for (let i = 0; i < 6; i++) drop(28 + i * 25, 60 - 16 * cos(i), 7, 13, 0.4, '#ffeec7ac')
      })
    } else {
      mirrored(() => {
        shape(
          throat,
          'M-2 246 C60 217 121 235 220 266 Q241 307 260 316 L244 319 Q280 361 311 372 L291 375 Q362 446 508 495 L516 520 H-2Z',
        )
        if (falcon) {
          shape(
            mask,
            'M-2 165 Q93 70 215 174 Q296 178 342 202 Q280 240 203 248 Q147 255 170 412 Q128 391 105 310 Q48 253 -2 246Z',
          )
          shape(cream, 'M15 171 Q79 79 218 138 Q159 133 111 164 Q79 189 15 184Z')
          shape(dark, 'M125 291 Q175 246 221 247 Q161 293 186 357 Q148 347 125 291')
          for (let i = 0; i < 4; i++) spot(183 + i * 9, 294 + i * 15, 4, 9, -0.35, '#38283b86')
        } else {
          shape(
            mask,
            'M-2 207 Q29 171 78 151 Q140 134 184 185 Q242 217 354 183 Q334 202 310 216 L336 213 Q270 256 179 269 L201 279 Q162 279 119 266 Q54 301 -2 250Z',
          )
          if (swallow) {
            shape(
              fade(89, 206, '#ff8953', '#da3923'),
              'M-2 60 Q68 97 120 152 Q45 139 29 174 L31 161 Q13 172 -2 201Z',
            )
            shape('#ffcb75aa', 'M21 109 Q55 114 91 142 Q48 127 21 132Z')
            shape('#f9efce', 'M119 270 Q175 275 242 248 Q198 276 153 300Z')
          } else if (hum) {
            shape('#a6ffe4', 'M111 273 Q180 273 252 224 L188 271 L208 272 Q165 301 111 298Z')
            shape('#13808d', 'M12 116 Q100 56 196 173 Q98 100 12 158Z')
          } else {
            shape(cream, 'M30 154 Q89 74 226 173 L171 152 L182 164 Q96 119 48 158 Q29 171 30 154Z')
            shape(dark, 'M164 308 Q194 309 218 283 Q209 315 181 327 Q164 332 164 308')
          }
          if (!hum) {
            const blush = g.createRadialGradient(118, 313, 2, 118, 313, 57)
            blush.addColorStop(0, swallow ? '#ef6a3bdc' : '#f08d48c9')
            blush.addColorStop(1, '#ff903900')
            spot(118, 313, 58, 50, 0, blush)
            for (let i = 0; i < 3; i++) spot(102 + 13 * i, 309 + (i % 2) * 9, 3, 7, -0.38, '#fff5b1d0')
          }
        }
      })
      if (swallow || hum) {
        const color = hum ? '#eb2e72' : '#cc442e'
        mirrored(() => {
          shape(
            fade(318, 498, color, hum ? '#b61873' : '#ff7b32'),
            'M-1 291 C21 298 42 310 65 323 L61 335 L82 345 L75 350 Q124 438 169 518 L-1 518Z',
          )
        })
        bars(359, 478, 26, 26, cream, hum ? 0.4 : 0.19, 0)
      }
    }
  } else {
    bars(52, 407, 38, 49, cream, 0.335, 156)
    // Tapered saddle feathers remain visible from the chase camera.
    mirrored(() => {
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const x = 485 - i * 51 - 17 * (j % 2)
          const y = 55 + j * 43 - 9 * i
          const a = i * 0.12 - 0.3
          drop(x, y, 23, 31, a, dark + '69')
          drop(x, y - 7, 22, 27, a, back)
          drop(x, y - 4, 6, 17, a, cream + '51')
        }
    })
    mirrored(() => {
      shape(
        throat,
        'M-1 84 Q84 88 126 134 L120 123 Q143 170 160 188 L154 188 Q198 257 247 289 L235 288 Q299 375 358 391 L338 389 Q404 454 518 493 V518 H-1Z',
      )
      if (k === 0 || hum || swallow) {
        const patch = k === 0 ? ink : swallow ? '#e65327' : '#e62265'
        shape(
          fade(126, 339, patch, hum ? '#ac1256' : swallow ? '#fc8939' : dark),
          k === 0
            ? 'M-1 91 Q88 100 96 177 Q67 255 29 267 L35 254 Q19 271 -1 279Z'
            : 'M-1 86 Q99 91 114 118 Q109 215 84 251 L80 242 Q72 275 46 289 L48 277 Q20 310 -1 313Z',
        )
        if (hum) {
          for (let j = 0; j < 5; j++)
            for (let i = 0; i < 6 - j; i++)
              drop(i * 16 + 8, 177 + j * 21, 10, 14, 0.17, j % 2 ? '#ff87aeaf' : '#ffb8a769')
        }
      }
      if (falcon || owl) {
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 5; i++) {
            const x = 17 + i * 32 + (j % 2) * 12
            const y = 207 + j * 49 + 16 * cos(i * 0.77)
            if (owl) {
              drop(x, y, 10, 22, 0.24, '#c97740')
              drop(x, y - 6, 6, 12, 0.24, '#673627')
            } else {
              drop(x, y, 13 - j, 19 - j * 2, -0.34 - i * 0.1, dark)
              drop(x - 2, y - 5, 7, 9, -0.34 - i * 0.1, '#665456')
            }
          }
      }
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 5; i++)
          drop(149 + 37 * i + 9 * j, 292 + 32 * j + i * 15, 5, 12, -0.67, '#994d3024')
    })
    bars(313, 451, 29, 39, '#9b4c23', 0.12, 0)
  }
  // Fine directional down. This is painted once per coat, never per frame.
  if (!small) {
    for (let j = 0; j < 4300; j++) {
      const u = rand() * 1024 - 512,
        v = rand() * 512
      const a = (u < 0 ? -1 : 1) * (0.46 + 0.35 * cos(u * 0.008)) + 0.25 * (rand() - 0.5)
      spot(u, v, 0.34 + rand() * 0.54, rand() * 6 + 2, -a, j % 3 ? '#fff5ce23' : '#4323451c')
    }
  }
  if (canvases.size >= 20) canvases.delete(canvases.keys().next().value!)
  canvases.set(key, canvas)
  return canvas
}

// A continuous, slightly cheeked head and a pear-shaped breast replace the
// intersecting coloured lobes. Horizontal rings share smooth normals at the seam.
export function skin(
  parent: T.Group,
  k: number,
  palette: string[],
  head: boolean,
  lite: boolean,
  remote: boolean,
) {
  const nx = remote ? 14 : lite ? 24 : 56,
    ny = remote ? 11 : lite ? 16 : 36
  const coords: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const width = head ? [0.561, 0.534, 0.557, 0.593, 0.526][k] : 0.542
  const length = head ? [0.539, 0.563, 0.553, 0.512, 0.54][k] : 0.733
  for (let j = 0; j <= ny; j++) {
    const t = sin(PI * (j / ny - 0.5))
    const r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), head ? 2.16 : 2.1)), 0.493)
    const Y = head ? t * (t > 0 ? 0.547 : 0.458) : t * 0.557 - 0.012
    for (let i = 0; i <= nx; i++) {
      const a = 2 * PI * (i / nx - 0.5)
      const cheek = head ? 0.056 * Math.exp(-((t + 0.32) ** 2) / 0.059) * sin(a) ** 2 : 0
      const x = width * sin(a) * r * (1 - (head ? 0.028 : 0.096) * t + cheek)
      const z = (head ? 0.022 * t : 0.061 + 0.145 * t) - cos(a) * r * length
      coords.push(x, Y, z)
      uv.push(i / nx, (t + 1) / 2)
      if (j && i) {
        const n = j * (nx + 1) + i
        if (j < ny) indices.push(n - 1, n, n - nx - 1)
        if (j > 1) indices.push(n - 1, n - nx - 1, n - nx - 2)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const normal = geo.attributes.normal
  const v = new T.Vector3(),
    w = new T.Vector3()
  for (let j = 0; j <= ny; j++) {
    const s = (nx + 1) * j
    if (!j || j === ny) {
      for (let i = 0; i <= nx; i++) normal.setXYZ(s + i, 0, j ? 1 : -1, 0)
    } else {
      v.fromBufferAttribute(normal, s)
        .add(w.fromBufferAttribute(normal, s + nx))
        .normalize()
      normal.setXYZ(s, v.x, v.y, v.z)
      normal.setXYZ(s + nx, v.x, v.y, v.z)
    }
  }
  const map =
    typeof document === 'undefined' ? null : new T.CanvasTexture(pattern(k, palette, head, remote))
  if (map) map.colorSpace = T.SRGBColorSpace
  const settings = { map, color: map ? 0xffffff : palette[0] }
  const mat = lite
    ? new T.MeshLambertMaterial(settings)
    : new T.MeshStandardMaterial({ ...settings, roughness: 0.8 })
  const mesh = new T.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = !lite
  parent.add(mesh)
}
