import * as T from 'three'

const { sin, cos, PI } = Math
const irisMaps: HTMLCanvasElement[] = []
function iris(k: number) {
  if (typeof document === 'undefined') return null
  if (!irisMaps[k]) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 192
    const g = canvas.getContext('2d')!
    const [outside, inside] = [
      ['#6b3017', '#ffb04d'],
      ['#153653', '#5fcbff'],
      ['#a14b0c', '#ffda52'],
      ['#c4530c', '#ffd847'],
      ['#00424c', '#4ffccd'],
    ][k]
    function circle(x: number, y: number, r: number, color: CanvasGradient | string) {
      g.beginPath()
      g.arc(x, y, r, 0, PI * 2)
      g.fillStyle = color
      g.fill()
    }
    g.fillStyle = '#261423'
    g.fillRect(0, 0, 192, 192)
    const glass = g.createLinearGradient(0, 20, 0, 172)
    glass.addColorStop(0, '#1a1424')
    glass.addColorStop(0.52, outside)
    glass.addColorStop(1, inside)
    circle(96, 96, k === 3 ? 89 : 84, glass)
    for (let i = 0; i < 47; i++) {
      const a = (i / 47) * 2 * PI
      g.strokeStyle = i % 2 ? '#ffffff1c' : '#2d122429'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(96 + 60 * cos(a), 96 + 60 * sin(a))
      g.lineTo(96 + 81 * cos(a), 96 + 81 * sin(a))
      g.stroke()
    }
    circle(96, 87, [67, 64, 59, 61, 67][k], '#0c0a19')
    const shine = g.createLinearGradient(0, 11, 0, 104)
    shine.addColorStop(0, '#d7f0ff95')
    shine.addColorStop(1, '#655ba000')
    g.fillStyle = shine
    g.beginPath()
    g.ellipse(96, 66, 73, 53, 0, 0, 2 * PI)
    g.fill()
    circle(64, 54, 23, '#ffffff')
    circle(123, 112, 9, '#fffae8')
    circle(137, 133, 4, '#ffffecc0')
    irisMaps[k] = canvas
  }
  const map = new T.CanvasTexture(irisMaps[k])
  map.colorSpace = T.SRGBColorSpace
  return map
}
export function eyesFor(head: T.Group, k: number, remote: boolean) {
  const map = iris(k)
  const material = new T.MeshBasicMaterial({ map, color: map ? 0xffffff : 0x151023 })
  const size = [0.139, 0.132, 0.124, 0.179, 0.137][k]
  const eyes: T.Group[] = []
  const geo = new T.SphereGeometry(1, remote ? 10 : 24, remote ? 8 : 16)
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, 0.5 - position.getX(i) * 0.499, 0.5 + position.getY(i) * 0.499)
  for (const s of [-1, 1]) {
    const joint = new T.Group()
    const alpha = [0.49, 0.49, 0.5, 0.406, 0.51][k]
    joint.position.set(
      s * [0.561, 0.534, 0.557, 0.593, 0.526][k] * sin(alpha),
      k === 3 ? 0.017 : 0.042,
      -[0.539, 0.563, 0.553, 0.512, 0.54][k] * cos(alpha) - 0.004,
    )
    joint.rotation.y = -s * alpha
    const eye = new T.Mesh(geo, material)
    eye.scale.set(size, size * (k === 2 ? 1.03 : 1.106), k === 3 ? 0.081 : 0.069)
    joint.add(eye)
    head.add(joint)
    eyes.push(joint)
  }
  return eyes
}

// Cross-sections are measured from the face along -Z. The upper mandible
// rolls down into the hook on raptors. The lower edge follows the mouth line.
type Ring = [reach: number, base: number, width: number, top: number, bottom: number, tone: string]
export function billFor(head: T.Group, k: number, palette: string[], lite: boolean, remote: boolean) {
  const ink = palette[4]
  const hook = k === 2 || k === 3,
    needle = k === 4
  const base = k === 1 ? ink : k === 3 ? '#ffc03a' : '#ffb927'
  const bright = k === 1 ? '#354767' : needle ? '#334964' : '#ffdb54'
  const lower = k === 1 ? '#452038' : '#ec7624'
  const rows: Ring[] = needle
    ? [
        [0.476, -0.064, 0.053, 0.045, 0.03, ink],
        [0.564, -0.061, 0.042, 0.032, 0.024, ink],
        [0.79, -0.063, 0.028, 0.021, 0.018, '#28495e'],
        [1.05, -0.077, 0.018, 0.014, 0.011, ink],
        [1.32, -0.113, 0.002, 0.001, 0.001, '#112538'],
      ]
    : hook
      ? [
          [0.433, -0.11, 0.12, 0.105, 0.023, '#de7818'],
          [0.519, -0.105, 0.137, 0.134, 0.02, base],
          [0.602, -0.109, 0.112, 0.129, 0.018, bright],
          [0.666, -0.116, 0.096, 0.105, 0.014, k === 3 ? '#cc7135' : '#495065'],
          [0.72, -0.14, 0.074, 0.069, 0.018, ink],
          [0.742, -0.171, 0.051, 0.041, 0.016, ink],
          [0.74, -0.212, 0.027, 0.02, 0.012, ink],
          [0.722, -0.249, 0.002, 0.003, 0.003, ink],
        ]
      : [
          [0.46, -0.108, 0.125, 0.11, 0.02, base],
          [0.519, -0.102, 0.154, 0.118, 0.016, base],
          [0.598, -0.11, 0.133, 0.107, 0.015, bright],
          [0.701, -0.113, 0.074, 0.06, 0.012, base],
          [0.777, -0.117, 0.012, 0.014, 0.007, k === 1 ? '#2e1a31' : '#e17c1c'],
          [0.78, -0.117, 0.002, 0.002, 0.002, base],
        ]
  const pos: number[] = [],
    col: number[] = [],
    idx: number[] = []
  const count = remote ? 8 : lite ? 12 : 20
  function add(rings: Ring[]) {
    const start = pos.length / 3
    rings.forEach(([z, y, w, up, down, tone], i) => {
      const color = new T.Color(tone)
      for (let j = 0; j < count; j++) {
        const angle = (j / count) * 2 * PI
        const h = -sin(angle),
          side = cos(angle)
        const l = h > 0 ? 1 + 0.13 * h : 0.48
        pos.push(w * side, y + h * (h > 0 ? up : down), -z)
        col.push(color.r * l, color.g * l, color.b * l)
        if (!i) continue
        const a = start + i * count + j,
          b = start + i * count + ((j + 1) % count)
        idx.push(a - count, b - count, a, b - count, b, a)
      }
    })
  }
  add(rows)
  if (!needle) {
    add([
      [0.44, -0.145, 0.116, 0.05, 0.04, lower],
      [0.523, -0.134, 0.13, 0.014, 0.069, lower],
      [0.63, -0.137, 0.093, 0.009, 0.038, lower],
      [hook ? 0.697 : 0.748, -0.132, 0.012, 0.006, 0.008, lower],
    ])
    add([
      [0.468, -0.112, 0.116, 0.012, 0.011, ink],
      [0.546, -0.119, 0.137, 0.013, 0.014, ink],
      [0.643, -0.123, 0.103, 0.011, 0.013, ink],
      [hook ? 0.7 : 0.756, -0.125, 0.012, 0.004, 0.004, ink],
    ])
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(
    g,
    lite
      ? new T.MeshLambertMaterial({ vertexColors: true })
      : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.43 }),
  )
  if (k === 1) mesh.scale.set(0.85, 0.89, 0.92)
  if (k === 3) mesh.scale.set(0.85, 0.94, 0.947)
  mesh.castShadow = true
  head.add(mesh)
}
