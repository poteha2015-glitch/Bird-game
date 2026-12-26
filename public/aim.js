import { allied } from './modes.js'
import { birds } from './birds.js'
import { altitude, ground, coverHeight } from './island.js'
import { center, clamp, rocks } from './world.js'

export const fieldOfView = (aspect) => (aspect < 1 ? 84 : 70)

// The fire button is a trigger. Thumb travel is measured from the press, not
// the centre of the icon. Deliberate drags offset the reticle, never the camera.
export function triggerOffset(dx, dy, radius) {
  const n = Math.hypot(dx, dy),
    dead = Math.max(16, radius * 0.48)
  if (n <= dead) return [0, 0]
  const offset = clamp((n - dead) / Math.max(1, radius * 1.65), 0, 1) / n
  return [dx * offset, dy * offset]
}

export function clearPath(p, dx, dy, dz, cover = rocks) {
  const h = altitude(p),
    d2 = dx * dx + dy * dy
  if (!d2) return true
  const steps = Math.ceil(Math.sqrt(d2) / 13)
  for (let i = 1; i < steps; i++) {
    const u = i / steps
    if (ground(p.x + u * dx, p.y + u * dy) >= h + u * dz) return false
  }
  for (const rock of cover) {
    const x = rock.x - p.x,
      y = rock.y - p.y
    const u = clamp((x * dx + y * dy) / d2, 0, 1)
    if ((x - u * dx) ** 2 + (y - u * dy) ** 2 >= rock.r ** 2) continue
    if (h + u * dz < ground(rock.x, rock.y) + coverHeight(rock)) return false
  }
  return true
}

function autoTarget(view, state, p, c, s, vertical, aspect) {
  const bird = birds[p.bird],
    h = altitude(p)
  const sin = Math.sin(view.pitch),
    cos = Math.cos(view.pitch)
  const options = []
  for (const enemy of state.units) {
    if (enemy.id === p.id || allied(p, enemy) || enemy.hp <= 0 || enemy.shield > 0) continue
    const dx = enemy.x - p.x,
      dy = enemy.y - p.y,
      dz = altitude(enemy) - h
    const distance = Math.hypot(dx, dy, dz)
    if (distance > bird.range || distance < 1) continue
    // Reject targets behind the camera and outside the current viewport.
    const ahead = c * dx + s * dy,
      depth = ahead * cos + dz * sin
    if (depth <= 0 || depth < 0.78 * distance) continue
    const x = (c * dy - s * dx) / (depth * vertical * aspect)
    const y = (dz * cos - ahead * sin) / (depth * vertical)
    if (Math.abs(x) > 0.94 || Math.abs(y) > 0.92) continue
    const sticky = enemy.id === view.lock
    const score = Math.hypot(x, y) + (0.26 * distance) / bird.range - (sticky ? 0.23 : 0)
    options.push({ enemy, score, dx, dy, dz, distance })
  }
  for (const { enemy, dx, dy, dz, distance } of options.sort((a, b) => a.score - b.score)) {
    if (!clearPath(p, dx, dy, dz)) continue
    // Short, bounded lead avoids over-correcting for erratic movements.
    const vx = enemy.vx || 0,
      vy = enemy.vy || 0
    const time = distance / bird.velocity
    const lead = Math.min(0.78, Math.hypot(dx + vx * time, dy + vy * time, dz) / bird.velocity) * 0.94
    let x = dx + vx * lead,
      y = dy + vy * lead
    let z = dz + ground(p.x + x, p.y + y) - ground(enemy.x, enemy.y)
    if (Math.hypot(x, y, z) > bird.range || !clearPath(p, x, y, z)) {
      x = dx
      y = dy
      z = dz
    }
    return { id: enemy.id, yaw: Math.atan2(y, x), pitch: Math.atan2(z, Math.hypot(x, y)) }
  }
}

// View direction, world movement and shot direction are independent.
export function flightInput(view, buttons, state, id, dt, aspect = 16 / 9) {
  if (!view.active) return buttons
  const p = state?.units[id]
  if (!view.ready && p) {
    view.yaw = Math.atan2(center.y - p.y, center.x - p.x)
    view.ready = true
  }
  const elapsed = Math.min(dt, 0.065)
  view.yaw += (view.turn || 0) * 2.65 * elapsed
  view.pitch = clamp(view.pitch + (view.look || 0) * 1.5 * elapsed, -1.22, 1.08)
  const c = Math.cos(view.yaw),
    s = Math.sin(view.yaw)
  const vertical = Math.tan((fieldOfView(aspect) * Math.PI) / 360)
  const manual = !!(buttons.ax || buttons.ay)
  const assist = view.auto || (buttons.tap && buttons.autoTap)
  const target = assist && !manual && p?.hp > 0 ? autoTarget(view, state, p, c, s, vertical, aspect) : null
  view.lock = target?.id ?? null
  view.offsetX = manual ? buttons.ax * 0.68 : 0
  view.offsetY = manual ? buttons.ay * 0.68 : 0
  let yaw = target?.yaw ?? view.yaw,
    pitch = target?.pitch ?? view.pitch
  if (manual) {
    const right = view.offsetX * vertical * aspect,
      up = -view.offsetY * vertical
    const forward = Math.cos(pitch) - up * Math.sin(pitch)
    yaw += Math.atan2(right, forward)
    pitch = Math.atan2(Math.sin(pitch) + up * Math.cos(pitch), Math.hypot(forward, right))
  }
  const ax = Math.cos(yaw),
    ay = Math.sin(yaw)
  return {
    ...buttons,
    ax,
    ay,
    tx: ax,
    ty: ay,
    pitch: clamp(pitch, -1.22, 1.22),
    high: view.high,
    walk: view.walk,
    x: -buttons.y * c - buttons.x * s,
    y: buttons.x * c - buttons.y * s,
  }
}
