import * as T from 'three'
const pi = Math.PI,
  { cos, sin } = Math
function rnd(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function texture(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.scale(size / 1024, size / 1024)
  draw(g)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function floor(ctx: CanvasRenderingContext2D) {
  const rand = rnd(2537)
  ctx.fillStyle = '#4a2231'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let j = 0; j < 20; j++) {
    const x = j * 51.2
    ctx.save()
    ctx.translate(x, 0)
    const knots = Array.from({ length: 5 }, () => [8 + 34 * rand(), rand() * 1024, 3 + rand() * 3])
    const hue = 19 + rand() * 6
    const wood = ctx.createLinearGradient(0, 0, 51, 0)
    wood.addColorStop(0, '#712d29')
    wood.addColorStop(0.025, '#ffc079')
    wood.addColorStop(0.055, 'hsl(' + hue + ',56%,54%)')
    wood.addColorStop(0.64, 'hsl(' + hue + ',57%,' + (43 + rand() * 10) + '%)')
    wood.addColorStop(0.98, '#8e422e')
    wood.addColorStop(1, '#482325')
    ctx.fillStyle = wood
    ctx.fillRect(0, 0, 50.7, 1024)
    ctx.clip(new Path2D('M2,0H50V1024H2Z'))
    for (let i = 0; i < 78; i++) {
      const x = rand() * 50,
        y0 = rand() * 1170 - 150
      const phase = rand() * 4
      const n = rand() * 30 + 10
      ctx.beginPath()
      for (let k = 0; k < n; k++) {
        const y = y0 + k * 6
        let off = sin(y * 0.039 + phase) * 1.5 + sin(y * 0.078 + phase) * 0.34
        for (const [u, v, r] of knots)
          off += Math.sign(x - u) * r * Math.exp(-((x - u) ** 2 / 56 + (y - v) ** 2 / 720))
        ctx.lineTo(x + off, y)
      }
      ctx.strokeStyle = i % 4 ? '#6a29263b' : '#ffe6a95c'
      ctx.lineWidth = rand() * 1 + 0.3
      ctx.stroke()
    }
    for (const [u, v, r] of knots) {
      ctx.beginPath()
      ctx.ellipse(u, v, r * 0.53, r * 2.35, 0.014, 0, 2 * pi)
      ctx.fillStyle = '#7126316b'
      ctx.fill()
      ctx.strokeStyle = '#ffae7255'
      ctx.stroke()
    }
    ctx.restore()
  }
  // Dappled light along the edges of the platform.
  const falloff = ctx.createRadialGradient(512, 598, 74, 512, 598, 440)
  falloff.addColorStop(0, '#ffe7a52b')
  falloff.addColorStop(0.45, '#86351b19')
  falloff.addColorStop(1, '#200f32a5')
  ctx.fillStyle = falloff
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 140; i++) {
    const x = rand() * 1024,
      y = rand() * 1024
    const dot = ctx.createRadialGradient(x, y, 0, x, y, 10 + rand() * 30)
    dot.addColorStop(0, '#ffb85b45')
    dot.addColorStop(1, '#ffcb8800')
    ctx.fillStyle = dot
    ctx.fillRect(x - 48, y - 48, 96, 96)
  }
}

// Hand-woven rosette with a braided border and radial gold inlays.
function weave(g: CanvasRenderingContext2D) {
  g.translate(512, 512)
  function arc(r: number, color: string, w = 1) {
    g.beginPath()
    g.arc(0, 0, r, 0, 2 * pi)
    g.lineWidth = w
    g.strokeStyle = color
    g.stroke()
  }
  function repeat(n: number, f: (i: number) => void) {
    g.save()
    for (let i = 0; i < n; ++i) {
      f(i)
      g.rotate((pi * 2) / n)
    }
    g.restore()
  }
  repeat(120, (i) => {
    g.fillStyle = i % 2 ? '#f4af4c' : '#f9d086'
    g.beginPath()
    g.roundRect(-6, 449, 12, 43 + 6 * sin(i * 1.77), 6)
    g.fill()
  })
  arc(233, '#192b47', 464)
  arc(443, '#aa4e3a', 30)
  arc(440, '#f9c77a', 13)
  arc(418, '#f9b251', 5)
  arc(371, '#237a7b', 74)
  arc(339, '#78d2b8', 6)
  arc(323, '#f5bb60', 6)
  arc(152, '#296574', 303)
  arc(210, '#27777d', 48)
  repeat(36, (i) => {
    g.fillStyle = i % 2 ? '#e49545' : '#ffe3a2'
    g.fill(new Path2D('M0 341L26 375 0 409 -26 375Z'))
    g.fillStyle = '#276575'
    g.fill(new Path2D('M0 357L12 375 0 394 -12 375Z'))
    g.fillStyle = '#fff1bc'
    g.fillRect(-3, 370, 7, 10)
  })
  repeat(16, () => {
    g.fillStyle = '#194b62'
    g.fill(new Path2D('M0 304Q-79 248 0 136Q79 248 0 304'))
    g.fillStyle = '#57a99a'
    g.fill(new Path2D('M0 287Q-47 242 0 184Q47 242 0 287'))
    g.fillStyle = '#ffcf79'
    g.fill(new Path2D('M0 267L10 236 0 209 -10 236Z'))
  })
  for (let i = 0; i < 460; i += 3) arc(i, i % 2 ? '#ffeea214' : '#0d153025', 1)
  arc(460, '#562e34', 9)
  arc(455, '#ffe5af', 4)
}
export function platform(scene: T.Scene, lite: boolean) {
  const plane = (
    w: number,
    h: number,
    y: number,
    z: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
    cut = false,
  ) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshLambertMaterial({
        map: texture(lite ? 768 : 1536, draw),
        alphaTest: cut ? 0.5 : 0,
      }),
    )
    mesh.receiveShadow = true
    mesh.rotation.x = -pi / 2
    mesh.position.set(0, y, z)
    scene.add(mesh)
  }
  plane(9.8, 5.4, 0, 0.6, floor)
  plane(2.86, 2.86, 0.008, 0, weave, true)
}

// A small two-tone folded blade drawn with a raised ridge, reused for vines,
// the terrace ferns and loose petals. The entire garden bends in one draw.
export function gardenFrame(scene: T.Scene, simple: boolean) {
  const r = rnd(4007)
  const P: number[] = [],
    C: number[] = [],
    W: number[] = []
  const color = new T.Color()
  function leaf(
    x: number,
    y: number,
    z: number,
    length: number,
    width: number,
    ang: number,
    shade: number,
    sway: number,
  ) {
    color.setHex(shade)
    const dx = sin(ang),
      dy = cos(ang)
    function point(u: number, v: number, h: number, tone: number) {
      P.push(x + length * u * dx + width * v * dy, y + length * u * dy - width * v * dx, z + width * h)
      C.push(color.r * tone, color.g * tone, color.b * tone)
      W.push(sway + u * 0.026)
    }
    for (const s of [-1, 1]) {
      const f = s === 1 ? 0.83 : 1.04
      point(0, 0, 0, 0.62 * f)
      point(0.44, s, 0.29, 0.82 * f)
      point(0.52, 0, 0.71, 1.08 * f)
      point(0.44, s, 0.29, 0.82 * f)
      point(0.52, 0, 0.71, 1.08 * f)
      point(1, 0, 0.28, 1.42 * f)
    }
  }
  const colors = [0x338c62, 0x68a848, 0x40784d, 0xacc648, 0x23705c, 0x82bd58]
  for (const sign of [-1, 1]) {
    for (let j = 0; j < (simple ? 34 : 62); j++) {
      const x = 0.46 + r() * 3.54
      const y = 2.65 - 0.186 * x + sin(5 * x) * 0.067 + r() * 0.13
      const z = -0.82 - r() * 0.6
      const L = 0.24 + r() * 0.35
      leaf(x * sign, y, z, L, L * 0.29, pi + (r() - 0.5) * 2.1, colors[j % 6], 0.048)
    }
    for (const start of [1.32, 2.38, 3.2]) {
      const h = start > 3 ? 1.12 : 0.45
      for (let j = 0; j < 10; j++) {
        const u = j / 10
        const x = sign * (start + 0.073 * sin(6 * u + start))
        const y = 2.381 - start * 0.112 - h * u
        leaf(x, y, -1.23, 0.29 - 0.151 * u, 0.06, pi + (-1) ** j * 0.89, colors[j % 5], 0.045)
      }
    }
    for (let j = 0; j < (simple ? 54 : 100); j++) {
      const x = sign * (1.88 + r() * 1.64),
        y = -0.035,
        z = r() * 2.9 - 1.6
      const L = 0.075 + r() * 0.4
      leaf(x, y, z, L, 0.048 + r() * 0.048, (r() - 0.5) * 2.3, colors[j % 5], 0.013)
    }
    for (let j = 0; j < 18; j++) {
      const x = sign * (1.99 + r() * 1.05),
        y = 0.09 + r() * 0.23,
        z = 0.4 + r() * 0.92
      const c = [0xff555a, 0xff8167, 0xf64f74, 0xffb69b, 0xffc653][j % 5]
      for (let k = 0; k < 6; k++) leaf(x, y, z, 0.076, 0.031, (k * pi) / 3, c, 0.012)
      leaf(x, y, z + 0.03, 0.031, 0.023, 0, 0xffde55, 0.012)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(C, 3))
  geo.setAttribute('sway', new T.Float32BufferAttribute(W, 1))
  const time = { value: 0 }
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = time
    shader.vertexShader =
      'uniform float seconds; attribute float sway;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   vec3 transformed = vec3(position);
   transformed.x+=sway*sin(1.43*seconds+position.x*2.+position.z);
   transformed.y+=sway*.51*sin(2.14*seconds+position.x*1.6-position.z);
   `,
      )
  }
  const green = new T.Mesh(geo, mat)
  scene.add(green)
  // Warm, softly glowing points in front of the leafy frame.
  const pollenTex = texture(64, (g) => {
    const glow = g.createRadialGradient(512, 512, 0, 512, 512, 512)
    glow.addColorStop(0, '#ffffe4')
    glow.addColorStop(0.15, '#fff78b')
    glow.addColorStop(0.19, '#ffb94e80')
    glow.addColorStop(0.56, '#ff932512')
    glow.addColorStop(1, '#ff692000')
    g.fillStyle = glow
    g.fillRect(0, 0, 1024, 1024)
  })
  const lights = Array.from({ length: simple ? 14 : 38 }, () => ({
    x: (r() > 0.5 ? 1 : -1) * (0.78 + r() * 2.45),
    y: 0.18 + 2.6 * r(),
    z: -1.7 + r() * 2.7,
    k: r() * 6.28,
  }))
  const buf = new T.Float32BufferAttribute(new Float32Array(lights.length * 3), 3)
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position', buf),
    new T.PointsMaterial({
      map: pollenTex,
      size: 0.32,
      transparent: true,
      opacity: 0.91,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  dust.frustumCulled = false
  scene.add(dust)
  return (t: number) => {
    time.value = t
    lights.forEach(({ x, y, z, k }, i) =>
      buf.setXYZ(
        i,
        x + 0.14 * cos(0.69 * t + k),
        y + 0.135 * sin(t * 0.7 - k * 3.1),
        z + 0.23 * sin(0.86 * t + k),
      ),
    )
    buf.needsUpdate = true
  }
}
