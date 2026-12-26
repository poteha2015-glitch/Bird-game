import { allied, controlRadius, zoneTint } from './modes.js'
import * as T from 'three'
import { birds, places } from './birds.js'
import { altitude, size } from './island.js'
import { distance, center, clamp } from './world.js'
import { box, disc } from './terrain.js'
import { asset } from './asset.js'
const ink = '#0b1c31',
  vector = new T.Vector3()
const faces = []
function text(c, s, x, y, n, color = '#fff', align = 'center', weight = 700) {
  c.font = weight + ' ' + n + 'px Rubik,sans-serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  c.lineWidth = n * 0.24
  c.strokeStyle = '#04142dcc'
  c.lineJoin = 'round'
  c.strokeText(s, x, y)
  c.fillStyle = color
  c.fillText(s, x, y)
}

function drawMap(c, s, me, yaw, map, w, h, big, touch) {
  const n = big ? Math.min(w * 0.92, h * 0.87) : Math.min(touch ? 122 : 187, w * 0.225, h * 0.262)
  const x = big ? (w - n) / 2 : w - n - (touch ? 14 : 23),
    y = big ? (h - n) / 2 : touch ? 14 : 21
  const scale = n / size
  if (big) {
    c.fillStyle = '#061322b8'
    c.fillRect(0, 0, w, h)
  }
  c.save()
  c.translate(x, y)
  box(c, -2, -2, n + 4, n + 4, 15, '#14223a', '#eafaffbc', 2)
  c.clip()
  c.drawImage(map, 0, 0, n, n)
  c.fillStyle = '#00162826'
  c.fillRect(0, 0, n, n)
  c.beginPath()
  c.rect(0, 0, n, n)
  c.arc(n / 2, n / 2, s.ring * scale, 0, Math.PI * 2, true)
  c.fillStyle = '#9430a88c'
  c.fill('evenodd')
  disc(c, n / 2, n / 2, s.ring * scale, null, '#fffada', 2)
  c.save()
  if (s.mode === 'control') {
    const color = zoneTint(s, me)
    disc(c, n / 2, n / 2, controlRadius * scale, color + '66', color, 2)
  }
  c.translate(me.x * scale, me.y * scale)
  c.rotate(yaw)
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, n * 0.275, -0.67, 0.67)
  c.closePath()
  c.fillStyle = '#fff9ab68'
  c.fill()
  c.restore()
  if (big) {
    for (let i = 0; i < 4; i++)
      text(c, places[i], n * (i % 2 ? 0.74 : 0.25), n * (i > 1 ? 0.75 : 0.22), n * 0.04)
    text(c, 'Арена', n * 0.5, n * 0.5, n * 0.035, '#ffe97b')
  }
  for (const p of s.units)
    if (p.hp > 0 && p !== me)
      disc(
        c,
        p.x * scale,
        p.y * scale,
        n < 140 ? 2.45 : 3.4,
        allied(p, me) ? '#5deaff' : '#ff4244',
        '#172648',
        1.25,
      )
  c.translate(me.x * scale, me.y * scale)
  c.rotate(yaw)
  c.beginPath()
  c.moveTo(10, 0)
  c.lineTo(-6, -6)
  c.lineTo(-4, 0)
  c.lineTo(-6, 6)
  c.closePath()
  c.lineWidth = 2.8
  c.strokeStyle = ink
  c.stroke()
  c.fillStyle = '#ffed60'
  c.fill()
  c.restore()
  if (big) text(c, 'Коснись карты, чтобы закрыть', w * 0.5, Math.min(h - 11, y + n + 16), 14)
}
function compass(c, w, yaw, mobile) {
  const center = ((((yaw * 180) / Math.PI + 90) % 360) + 360) % 360
  const spread = mobile ? 1.77 : 3
  const label = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ']
  const x = w * 0.5,
    cy = mobile ? 28 : 40
  c.save()
  const g = c.createLinearGradient(0, 0, 0, 85)
  g.addColorStop(0, '#000e28a1')
  g.addColorStop(1, '#03132800')
  c.fillStyle = g
  c.fillRect(0, 0, w, 85)
  for (let i = Math.ceil((center - 65) / 5) * 5; i <= center + 65; i += 5) {
    const d = (i + 360) % 360,
      ox = (i - center) * spread
    c.globalAlpha = clamp((65 - Math.abs(i - center)) * 0.048, 0, 1)
    if (d % 45 === 0) text(c, label[d / 45], x + ox, cy - 3, 16, '#fff')
    else if (d % 15 === 0) text(c, d, x + ox, cy - 3, 11)
    c.fillStyle = 'white'
    c.fillRect(x + ox, cy + 9, 1.4, d % 15 === 0 ? 8 : 4)
  }
  c.globalAlpha = 1
  c.beginPath()
  c.moveTo(x, cy + 9)
  c.lineTo(x - 6, cy + 19)
  c.lineTo(x + 6, cy + 19)
  c.closePath()
  c.fillStyle = '#ffdd52'
  c.fill()
  c.restore()
}
function health(c, me, w, h, touch) {
  const b = birds[me.bird]
  if (!faces[me.bird]) {
    faces[me.bird] = new Image()
    faces[me.bird].src = asset('art/b' + me.bird + '.webp')
  }
  const compact = w < 650,
    scale = compact ? 0.64 : touch ? 0.75 : 1
  c.save()
  c.translate(touch ? 15 : 29, touch ? (compact ? 103 : 60) : h - 103)
  c.scale(scale, scale)
  box(c, 0, 9, 261, 64, 16, '#091830b6', '#cfffff52', 1.5)
  const img = faces[me.bird]
  disc(c, 34, 40, 36, '#10233a', '#f7da8d', 3)
  c.save()
  c.clip()
  if (img.complete && img.naturalWidth) c.drawImage(img, -9, 4, 91, 94)
  c.restore()
  text(c, b.name, 81, 29, 17, 'white', 'left', 900)
  text(c, Math.ceil(me.hp) + ' / ' + me.maxHp, 249, 29, 13, '#fff', 'right')
  box(c, 80, 43, 169, 16, 6, '#08132f')
  if (me.hp > 0)
    box(c, 82, 45, (165 * me.hp) / me.maxHp, 12, 4, me.hp < 0.3 * me.maxHp ? '#fc5b41' : '#56f296')
  if (me.level) text(c, '+' + me.level, 57, 65, 16, '#ffda51')
  if (!touch) text(c, b.attack, 80, 86, 13, '#fff8c5', 'left')
  c.restore()
}

export function overlay(canvas, camera, s, me, view, fx, map, touch, watching) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    pr = Math.min(1.7, devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) {
    canvas.width = Math.round(w * pr)
    canvas.height = Math.round(h * pr)
  }
  const c = canvas.getContext('2d')
  c.setTransform(pr, 0, 0, pr, 0, 0)
  c.clearRect(0, 0, w, h)
  const outside = distance(me, center) > s.ring
  const vignette = c.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, Math.hypot(w, h) * 0.51)
  vignette.addColorStop(0, '#0b172300')
  vignette.addColorStop(1, me.flash || outside ? '#ff1b1ade' : me.shield ? '#0edbfff2' : '#00133166')
  c.fillStyle = vignette
  c.fillRect(0, 0, w, h)
  const project = (x, y, z) => vector.set(x, y, z).project(camera)
  for (const p of s.units) {
    if (p === me || p.hp <= 0) continue
    const d = distance(me, p)
    if (d > 1190) continue
    const v = project(p.x, altitude(p) + 29, p.y),
      x = (1 + v.x) * w * 0.5,
      y = (1 - v.y) * h * 0.5
    if (v.z > 1 || x < 14 || x > w - 14 || y < 0 || y > h) {
      if (d < 480 && !allied(me, p)) {
        const a = Math.atan2(p.y - me.y, p.x - me.x) - view.yaw - Math.PI / 2
        c.save()
        c.translate(w / 2, h / 2)
        c.rotate(a)
        c.translate(Math.min(w, h) * 0.34, 0)
        c.beginPath()
        c.moveTo(6, 0)
        c.lineTo(-4, -7)
        c.lineTo(-4, 7)
        c.closePath()
        c.strokeStyle = '#690821'
        c.lineWidth = 3
        c.stroke()
        c.fillStyle = '#ff6953'
        c.fill()
        c.restore()
      }
      continue
    }
    const b = birds[p.bird],
      n = clamp(72 - d * 0.029, 39, 68) * (w < 600 ? 0.78 : 1)
    c.globalAlpha = clamp((1170 - d) / 370, 0, 1)
    if (d < 760 || p.mark)
      text(
        c,
        (allied(me, p) ? '◆ ' : '') + b.name + (p.bot ? '' : ' #' + (p.id + 1)),
        x,
        y - 18,
        w < 580 ? 11 : 13,
        allied(me, p) ? '#79efff' : '#fff',
      )
    box(c, x - n / 2, y - 9, n, 6, 3, '#151931')
    box(
      c,
      x - n / 2 + 1,
      y - 8,
      ((n - 2) * p.hp) / p.maxHp,
      4,
      2,
      p.shield ? '#fff29f' : allied(me, p) ? '#44dfff' : '#ff5362',
    )
    if (!watching && p.id === view.lock) {
      const lock = project(p.x, altitude(p), p.y)
      const radius = clamp((h * 18) / d, 13, 39)
      c.save()
      c.translate((1 + lock.x) * w * 0.5, (1 - lock.y) * h * 0.5)
      for (let j = 0; j < 4; j++) {
        c.rotate(Math.PI / 2)
        c.beginPath()
        c.arc(0, 0, radius, 0.37, 1.2)
        c.strokeStyle = '#302114'
        c.lineWidth = 4
        c.stroke()
        c.strokeStyle = '#ffe550'
        c.lineWidth = 2.3
        c.stroke()
      }
      c.restore()
    }
    c.globalAlpha = 1
  }
  for (const e of fx) {
    const v = project(e.x, e.h || heightAt(e), e.y)
    if (v.z > 1 || v.z < -1) continue
    const x = ((1 + v.x) * w) / 2,
      y = ((1 - v.y) * h) / 2
    const t = e.age / e.duration
    c.globalAlpha = Math.min(1, (1 - t) * 2)
    if (e.type === 'hit' || e.type === 'heal' || e.type === 'boost') {
      if (e.id !== me.id)
        text(
          c,
          (e.type === 'hit' ? '−' : '+') + e.value,
          x + 22,
          y - 45 - t * 41,
          20,
          e.type === 'hit' ? '#ffdf69' : '#5cff8e',
        )
    } else if (e.type !== 'miss') {
      const r = (e.type === 'cast' || e.type === 'out' ? 72 : 28) * Math.sqrt(t)
      for (let j = 0; j < 12; j++)
        disc(
          c,
          x + Math.cos(j * 2.4) * r,
          y + Math.sin(j * 2.4) * r + t * t * 22,
          (1 - t) * 4,
          j % 2 ? '#fff' : birds[e.value]?.tint || '#ffc038',
        )
    }
    c.globalAlpha = 1
  }
  if (!watching) {
    const x = (w * (1 + (view.offsetX || 0))) / 2,
      y = (h * (1 + (view.offsetY || 0))) / 2
    c.save()
    c.translate(x, y)
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      box(c, -1.3, 7, 2.6, 8, 1, 'white', '#12253cb3', 1)
    }
    disc(c, 0, 0, 2.5, 'white', '#12253cb3', 1)
    c.restore()
  }
  if (!s.score && (w > 1020 || (touch && w > 885))) compass(c, w, view.yaw, touch)
  health(c, me, w, h, touch)
  drawMap(c, s, me, view.yaw, map, w, h, view.map, touch)
}
function heightAt(e) {
  return altitude(e)
}
