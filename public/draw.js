import { allied, controlRadius, zoneTint } from './modes.js'
import { birds, colors } from './birds.js'
import { mid, size, distance, center, rocks, clamp } from './world.js'
import { landscape, disc, box } from './terrain.js'

import { asset } from './asset.js'
const load = (src) => {
  const img = new Image()
  img.src = asset(src)
  return img
}
const avatars = birds.map((b) => load('art/b' + b.id + '.webp'))
const objects = Array.from({ length: 9 }, (_, i) => load('art/p' + i + '.webp'))
const colorOf = (i) => colors[birds[i].palette]
const ink = '#152445'
function text(c, txt, x, y, h, color = '#fff', stroke = ink) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '900 ' + h + 'px Rubik, sans-serif'
  c.lineJoin = 'round'
  c.strokeStyle = stroke
  c.lineWidth = Math.max(3, h * 0.2)
  c.strokeText(txt, x, y + 1)
  c.fillStyle = color
  c.fillText(txt, x, y)
}

function drawProp(c, r, units) {
  const tree = [0, 1, 2, 6].includes(r.type)
  const w = r.r * (tree ? 3.6 : 2.6),
    h = w * (tree ? 1.12 : 0.9)
  c.save()
  if (r.type === 6) {
    disc(c, r.x, r.y + 4, r.r * 1.52, '#ffe49e', '#bcffff88', 6, r.r * 0.9)
  }
  disc(c, r.x + 6, r.y + 6, w * 0.44, '#153f603d', null, 0, r.r * 0.82)
  const img = objects[r.type]
  if (units.some((u) => u.y < r.y && u.y > r.y - h && Math.abs(u.x - r.x) < w * 0.5)) c.globalAlpha = 0.23
  if (img) c.drawImage(img, r.x - w * 0.5, r.y - h + r.r * 0.66, w, h)
  else {
    c.translate(r.x, r.y)
    c.scale(r.r, r.r)
    if (r.type === 11) {
      for (let i = 0; i < 5; i++) {
        const d = 1.08 - i * 0.18
        box(c, -d, -d - i * 0.12, 2 * d, 1.63 * d, 0.08, i === 4 ? '#ffe6af' : '#e9b172', '#a35328', 0.065)
      }
    } else {
      const light = r.type === 9
      for (let i = 0; i < 6; i++) {
        const d = 1 - i * 0.085
        disc(c, 0, -i * 0.25, d, i % 2 === 1 && light ? '#d44e3d' : '#ebdebd', '#5b4639', 0.045, 0.56 * d)
      }
      disc(c, 0, -1.55, 0.59, light ? '#ce4c31' : '#425d7d', '#482e34', 0.065, 0.42)
      disc(c, 0, -1.63, 0.19, '#ffec92')
    }
  }
  c.restore()
}
function drawBird(c, p, me, tm, watching) {
  const b = birds[p.bird],
    mine = p.id === me.id
  const label = mine && !watching ? 'ТЫ' : b.name + (p.bot ? '' : ' #' + (p.id + 1))
  const sz = p.tiny ? 43 : mine ? 84 : 77
  const bob = Math.cos(tm * 4 + p.id * 2) * 2.1
  const color = mine ? '#40ff6d' : allied(me, p) ? '#50dcff' : '#ff5164'
  c.save()
  c.translate(p.x, p.y)
  disc(c, 0, 20, sz * 0.42, '#122b484b', null, 0, sz * 0.17)
  disc(c, 0, 15, sz * 0.48, mine ? '#00ff6830' : '#ff382625', mine ? '#e1ffed' : '#ffe3bd', 3, sz * 0.28)
  disc(c, 0, 15, sz * 0.45, null, color, 4, sz * 0.25)
  if (p.root || p.slow || p.stun || p.mark || p.life || p.haste || p.rapid) {
    const tone = p.root
      ? '#32ac56'
      : p.slow
        ? '#00dfff'
        : p.mark
          ? '#ff3e53'
          : p.life
            ? '#ff8b16'
            : '#ffe112'
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + tm * 3
      disc(c, Math.cos(a) * sz * 0.57, Math.sin(a) * sz * 0.48 - 15, 4, tone, 'white', 1)
    }
  }
  c.save()
  c.translate(0, -14 + bob)
  if (Math.cos(p.angle) < 0 !== (p.bird === 2)) c.scale(-1, 1)
  c.rotate(0.035 * Math.sin(tm * 5 + p.id))
  c.drawImage(avatars[p.bird], -sz * 0.5, -sz * 0.5, sz, sz)
  c.restore()
  if (p.flash > 0) disc(c, 0, -12, sz * 0.43, '#ffb3a452', '#ff544995', 3)
  if (p.shield > 0) {
    const r = sz * 0.66
    const g = c.createRadialGradient(0, -11, r * 0.52, 0, -11, r)
    g.addColorStop(0, '#52dfff12')
    g.addColorStop(1, '#86ffffb0')
    disc(c, 0, -11, r, g, '#f1ffff', 3)
    c.beginPath()
    c.arc(0, -11, r - 7, 3.7, 4.6)
    c.stroke()
  }
  const ty = -sz * 0.5 - 29
  box(c, -41, ty, 82, 12, 5, '#302643', '#14192d', 2.8)
  const w = 78 * clamp(p.hp / p.maxHp, 0, 1)
  if (w > 1) {
    box(c, -39, ty + 2, w, 8, 3, color)
    box(c, -39, ty + 2, w, 3, 2, '#ffffff60')
  }
  text(c, label, 0, ty - 13, 17, mine ? '#d9ff84' : '#fff')
  if (p.level) text(c, '+' + p.level, -55, ty + 6, 15, '#ffea44')
  if (mine) {
    text(c, String(Math.ceil(p.hp)), 0, ty + 6, 13)
    c.translate(0, -8)
    c.rotate(p.angle)
    if (Math.sin(p.angle) < -0.68) c.translate(42, 0)
    c.beginPath()
    c.moveTo(52, -10)
    c.lineTo(69, 0)
    c.lineTo(52, 10)
    c.closePath()
    c.strokeStyle = '#186249'
    c.lineWidth = 5
    c.stroke()
    c.fillStyle = '#abff42'
    c.fill()
  }
  c.restore()
}
function drawItem(c, item, tm) {
  c.save()
  c.translate(item.x, item.y)
  disc(c, 0, 12, 18, '#20414746', null, 0, 6)
  c.translate(0, Math.sin(tm * 4 + item.x) * 3 - 4)
  if (item.heal) {
    box(c, -18, -16, 36, 33, 8, '#09895d', '#095067', 3)
    box(c, -17, -17, 34, 29, 8, '#29e978', '#b9ff9f', 2)
    box(c, -4, -12, 8, 20, 2, 'white')
    box(c, -10, -6, 20, 8, 2, 'white')
  } else {
    disc(c, 0, 1, 17, '#ff9b04', '#b3681c', 3)
    disc(c, 0, -2, 16, '#ffcc11', '#fff481', 2)
    c.beginPath()
    for (const [x, y] of [
      [2, -14],
      [-9, 0],
      [-2, 0],
      [-4, 11],
      [10, -5],
      [2, -5],
      [5, -14],
    ])
      c.lineTo(x, y)
    c.closePath()
    c.fillStyle = '#fffcec'
    c.strokeStyle = '#eb8e00'
    c.lineWidth = 3
    c.stroke()
    c.fill()
  }
  c.restore()
}
function drawField(c, f, time) {
  const tint = colorOf(f.kind)
  const r = f.kind === 9 ? 28 : f.r
  c.save()
  c.translate(f.x, f.y)
  disc(c, 0, 0, r, tint + '55', tint, 5)
  c.setLineDash([12, 10])
  disc(c, 0, 0, r - 4, null, '#fff8', 3)
  if (f.kind === 9) disc(c, 0, 0, 11, '#fc2641', 'white', 2)
  if (f.kind === 28) disc(c, 0, 0, r * (1 - f.ttl), '#ffff8844', '#feff95', 4)
  for (let i = 0; i < 15; i++) {
    const a = 2.4 * i + time * 2,
      d = ((i * 0.123 + time * 0.6) % 1) * r
    disc(c, Math.cos(a) * d, Math.sin(a) * d, 3, '#ffffffa6')
  }
  c.restore()
}
function bullet(c, q, s) {
  const tint = colorOf(s.units[q.owner].bird)
  const r = q.style === 'basic' ? 9 : 13
  c.save()
  c.translate(q.x, q.y)
  c.rotate(q.a)
  const trail = c.createLinearGradient(-55, 0, 0, 0)
  trail.addColorStop(0, tint + '00')
  trail.addColorStop(1, tint)
  c.fillStyle = trail
  c.beginPath()
  c.moveTo(-60, 0)
  c.lineTo(0, -r)
  c.lineTo(0, r)
  c.fill()
  disc(c, 0, 0, r + 2, tint, ink + 'aa', 2)
  disc(c, 0, 0, r * 0.62, '#fffddf')
  if (q.style === 'mail') text(c, '✉', 0, 0, 17)
  c.restore()
}
function particles(c, e) {
  const life = e.age / e.duration
  c.save()
  c.translate(e.x, e.y)
  c.globalAlpha = clamp(1.7 - life * 1.7, 0, 1)
  if (['hit', 'heal', 'boost'].includes(e.type)) {
    text(
      c,
      (e.type === 'hit' ? '−' : '+') + e.value,
      24,
      -65 - 57 * life,
      24,
      e.type === 'hit' ? '#ffefac' : e.type === 'heal' ? '#55ff77' : '#ffe22d',
    )
  } else if (e.type === 'miss') {
    text(c, 'Нет цели', 0, -110 - 32 * life, 19)
  } else {
    const col = colorOf(e.value)
    if (e.from) {
      c.strokeStyle = col
      c.lineWidth = 10 * (1 - life)
      c.beginPath()
      c.moveTo(e.from.x - e.x, e.from.y - e.y)
      c.lineTo(0, 0)
      c.stroke()
      c.strokeStyle = 'white'
      c.lineWidth = 3 * (1 - life)
      c.stroke()
    }
    const d = (e.type === 'cast' ? 170 : e.type === 'out' ? 98 : 42) * Math.sqrt(life)
    disc(c, 0, 0, d, null, col, 6 * (1 - life))
    for (let j = 0; j < 10; j++) {
      const a = j * 2.39
      disc(c, Math.cos(a) * d * 1.1, Math.sin(a) * d, 8 * (1 - life), j % 2 ? '#ffffdd' : col)
    }
  }
  c.restore()
}
function map(c, s, me, width, height, touch) {
  const w = Math.min(touch ? 122 : 164, width * 0.233, height * 0.237)
  const margin = touch ? 15 : 24,
    x = width - w - margin
  c.save()
  c.translate(x, margin)
  box(c, 0, 3, w, w, 15, '#122642', '#102445', 6)
  box(c, 0, 0, w, w, 15, '#318ccd', '#112a4a', 6)
  c.clip()
  c.scale(w / size, w / size)
  c.drawImage(landscape(), 0, 0, size, size)
  c.fillStyle = '#0a1a443d'
  c.fillRect(0, 0, size, size)
  disc(c, mid, mid, s.ring, null, '#ffffff', 48)
  if (s.mode === 'control') disc(c, mid, mid, controlRadius, zoneTint(s, me) + '44', zoneTint(s, me), 40)
  const unit = size / w
  for (const p of s.units)
    if (p.hp > 0 && me !== p)
      disc(c, p.x, p.y, unit * 2.65, allied(me, p) ? '#48deff' : '#fe5352', '#731842', unit)
  disc(c, me.x, me.y, unit * 4.8, '#65ff38', '#102959', unit * 2.5)
  disc(c, me.x, me.y, unit * 5.7, null, '#fff', unit * 1.33)
  c.restore()
}
export function render(canvas, world, me, cam, fx, tm, aim, touch, watching) {
  const c = canvas.getContext('2d', { alpha: false })
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    ratio = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  const scale = clamp(Math.min(width / 1220, height / 810), 0.64, 1.45)
  const zoom = width < height ? Math.max(0.5, Math.min(width / 675, height / 970)) : scale
  const w = width / zoom,
    h = height / zoom
  const left = cam.x - w / 2,
    top = cam.y - h / 2
  const visible = (p, pad = 180) =>
    p.x > left - pad && p.x < left + w + pad && p.y > top - pad && p.y < top + h + pad
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.fillStyle = '#244e7a'
  c.fillRect(0, 0, width, height)
  c.save()
  c.scale(zoom, zoom)
  c.translate(-left, -top)
  c.drawImage(landscape(), 0, 0, size, size)
  if (world.mode === 'control')
    disc(c, mid, mid, controlRadius, zoneTint(world, me) + '44', zoneTint(world, me), 9)
  const units = world.units.filter((p) => p.hp > 0 && visible(p))
  for (const f of world.fields) if (visible(f, 230)) drawField(c, f, tm)
  for (const i of world.items) if (visible(i)) drawItem(c, i, tm)
  c.save()
  c.beginPath()
  c.rect(0, 0, size, size)
  c.arc(mid, mid, world.ring, 0, Math.PI * 2, true)
  c.fillStyle = '#db235977'
  c.fill('evenodd')
  disc(c, mid, mid, world.ring, null, '#ff4151', 10)
  c.setLineDash([24, 12])
  disc(c, mid, mid, world.ring, null, '#fff7ce', 4)
  c.restore()
  if (aim !== null && !watching) {
    c.save()
    c.translate(me.x, me.y)
    c.rotate(aim)
    c.fillStyle = '#fff5'
    c.fillRect(20, -10, 550, 20)
    c.setLineDash([12, 10])
    c.strokeStyle = 'white'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(45, 0)
    c.lineTo(570, 0)
    c.stroke()
    c.restore()
  }
  for (const r of [...rocks.filter((p) => visible(p, 245)), ...units].sort((a, b) => a.y - b.y)) {
    if (r.r) drawProp(c, r, units)
    else drawBird(c, r, me, tm, watching)
  }
  for (const q of world.shots) if (!(q.delay > 0) && visible(q, 80)) bullet(c, q, world)
  for (const e of fx) if (visible(e, 270)) particles(c, e)
  c.restore()
  if (distance(me, center) > world.ring) {
    c.save()
    c.translate(width / 2, height / 2)
    c.rotate(Math.atan2(mid - me.y, mid - me.x))
    c.translate(Math.min(width, height) * 0.24, 0)
    c.beginPath()
    c.moveTo(-12, -19)
    c.lineTo(10, 0)
    c.lineTo(-12, 19)
    c.lineWidth = 8
    c.strokeStyle = '#fff492'
    c.stroke()
    c.restore()
  }
  map(c, world, me, width, height, touch)
}
