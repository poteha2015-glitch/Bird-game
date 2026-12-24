import { mid, size, rng, arena, biome, center, distance } from './world.js'
export function disc(ctx, x, y, r, color, outline, width = 1, ry = r) {
  ctx.beginPath()
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2)
  if (color) {
    ctx.fillStyle = color
    ctx.fill()
  }
  if (outline) {
    ctx.strokeStyle = outline
    ctx.lineWidth = width
    ctx.stroke()
  }
}
export function box(ctx, x, y, w, h, r, fill, line, width = 2) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (line) {
    ctx.strokeStyle = line
    ctx.lineWidth = width
    ctx.stroke()
  }
}

const coast = (i) => Math.sin(i * 0.012) * 35 + Math.sin(i * 0.033) * 12 + Math.sin(i * 0.053) * 4
function region(ctx, k, pad, color) {
  ctx.save()
  ctx.translate(mid, mid)
  ctx.scale(k % 2 === 0 ? -1 : 1, k < 2 ? -1 : 1)
  ctx.beginPath()
  ctx.moveTo(-pad, -pad)
  for (let i = 0; i <= mid; i += 6) ctx.lineTo(i, coast(i) - pad)
  ctx.lineTo(mid, mid)
  for (let i = mid; i >= 0; i -= 6) ctx.lineTo(coast(i) - pad, i)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

export function plaza(ctx, random) {
  ctx.save()
  ctx.translate(mid, mid)
  disc(ctx, 0, 16, arena + 12, '#12295140')
  disc(ctx, 0, 8, arena + 5, '#485c79', '#394b65', 6)
  disc(ctx, 0, 0, arena, '#697c98', '#d0dfef', 6)
  ctx.save()
  disc(ctx, 0, 0, arena - 26)
  ctx.clip()
  for (let j = -7; j < 7; j++) {
    for (let i = -6; i < 6; i++) {
      const x = i * 99 + (j % 2) * 49.5,
        y = j * 71
      const light = Math.floor(72 + random() * 9)
      box(ctx, x + 1, y + 1, 96, 68, 7, '#8e9bb4')
      box(ctx, x + 1, y + 1, 96, 64, 7, `hsl(216, 32%, ${light}%)`, '#ffffff50', 2)
      for (let n = 0; n < 3; n++)
        disc(
          ctx,
          x + random() * 74 + 12,
          y + random() * 45 + 12,
          random() * 7,
          '#70809a24',
          null,
          0,
          random() * 3,
        )
    }
  }
  ctx.restore()
  for (let i = 0; i < 48; i++) {
    ctx.rotate(Math.PI / 24)
    ctx.beginPath()
    ctx.arc(0, 0, arena - 17, 0, 0.123)
    ctx.lineWidth = 27
    ctx.strokeStyle = i % 6 ? '#e1e9ed' : '#ffce60'
    ctx.stroke()
  }
  disc(ctx, 0, 0, arena - 38, null, '#7c8eaa', 4)
  disc(ctx, 0, 0, 171, '#7185a6ad', '#ebf4ff', 8)
  disc(ctx, 0, 0, 153, null, '#ffd776', 4)
  ctx.scale(1.13, 1.13)
  for (const sign of [-1, 1]) {
    ctx.scale(sign, 1)
    ctx.fillStyle = '#ffdc7f'
    ctx.strokeStyle = '#657598'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(6, 70)
    ctx.lineTo(32, -19)
    ctx.lineTo(115, -52)
    ctx.quadraticCurveTo(111, -12, 74, -5)
    ctx.lineTo(96, -6)
    ctx.quadraticCurveTo(87, 23, 54, 30)
    ctx.lineTo(71, 29)
    ctx.quadraticCurveTo(62, 51, 6, 70)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.scale(sign, 1)
  }
  ctx.rotate(Math.PI / 4)
  box(ctx, -56, -56, 46, 46, 6, '#fff5b4', '#657598', 4)
  ctx.restore()
}

// Bake terrain once, with a reduced texture footprint on phones.
let ground
export function landscape() {
  if (ground) return ground
  ground = document.createElement('canvas')
  const scale = innerWidth < 850 ? 0.52 : 0.79
  ground.width = ground.height = size * scale
  const c = ground.getContext('2d', { alpha: false })
  c.scale(scale, scale)
  const random = rng(600)
  const noise = () => random() * size
  c.fillStyle = '#9bd478'
  c.fillRect(0, 0, size, size)
  const bases = ['#9bd568', '#36c6e9', '#c9edff', '#ffcd7a']
  region(c, 3, 36, '#ffe19f')
  region(c, 3, 10, bases[3])
  region(c, 2, 34, '#eafcff')
  region(c, 2, 5, bases[2])
  region(c, 1, 55, '#ffe3aa')
  region(c, 1, 27, '#edffff')
  region(c, 1, 19, '#8cf1eb')
  region(c, 1, 0, bases[1])
  for (let i = 0; i < 2300; i++) {
    const x = noise(),
      y = noise(),
      k = biome(x, y)
    if (Math.min(Math.abs(x - mid), Math.abs(y - mid)) < 75) continue
    const radius = 30 + random() * 125
    const col = ['#48b94a', '#0278cf', '#4495ea', '#ed8348'][k]
    const g = c.createRadialGradient(x, y, 0, x, y, radius)
    g.addColorStop(0, random() > 0.5 ? col + '55' : '#ffffdf56')
    g.addColorStop(1, col + '00')
    disc(c, x, y, radius, g)
  }
  for (let i = 0; i < 6300; i++) {
    const x = noise(),
      y = noise(),
      k = biome(x, y),
      n = random()
    if (distance(center, { x, y }) < arena - 15 || Math.min(Math.abs(x - mid), Math.abs(y - mid)) < 45)
      continue
    c.save()
    c.translate(x, y)
    c.scale(0.55 + n, 0.55 + n)
    if (k === 0) {
      if (n > 0.94) {
        for (let l = 0; l < 5; l++) {
          c.rotate(Math.PI * 0.4)
          disc(c, 3, 0, 2.4, '#fff9de')
        }
        disc(c, 0, 0, 2.2, '#ffb91e')
      } else {
        c.fillStyle = n > 0.48 ? '#489f4899' : '#eafa8877'
        c.beginPath()
        c.moveTo(-5, 3)
        c.lineTo(-10, -5)
        c.lineTo(-3, -1)
        c.lineTo(0, -9)
        c.lineTo(2, -1)
        c.lineTo(8, -4)
        c.lineTo(4, 3)
        c.fill()
      }
    } else if (k === 1) {
      if (n > 0.65) {
        c.beginPath()
        c.moveTo(-15, 0)
        c.quadraticCurveTo(-8, 6, 0, 0)
        c.quadraticCurveTo(8, 6, 15, 0)
        c.lineWidth = 2.8
        c.strokeStyle = '#e3ffff6c'
        c.stroke()
      } else disc(c, 0, 0, 3, '#b5ffff60', '#ffffff66', 1.8)
    } else if (k === 2) {
      disc(c, 0, 0, random() * 10 + 3, '#82c7ef53', null, 0, 4)
      disc(c, 0, -2, random() * 7 + 3, '#f5fcff9c', null, 0, 3)
    } else if (n > 0.84) {
      c.beginPath()
      c.moveTo(-20, 5)
      c.quadraticCurveTo(-4, -6, 28, 2)
      c.lineWidth = 3
      c.strokeStyle = '#eaa05075'
      c.stroke()
    } else {
      disc(c, 0, 0, 4, '#e6a65091', null, 0, 2.6)
      disc(c, 5, 4, 2, '#ffebaa')
    }
    c.restore()
  }
  plaza(c, random)
  c.strokeStyle = '#09367790'
  c.lineWidth = 16
  c.strokeRect(0, 0, size, size)
  return ground
}
