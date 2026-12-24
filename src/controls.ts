import { $, touch, icon } from './ui'
import { neutral, flight } from './game'
import { inspect } from './render'
import { unlock } from './sound'
export const input = neutral()
const keys = new Set<string>()
let active = false,
  drag = -1,
  stick = -1,
  swipe = -1,
  ax = 0,
  ay = 0,
  x = 0,
  y = 0
const clamp = (v: number, limit = 1) => Math.min(limit, Math.max(-limit, v))
export function activate(value: boolean, yaw = 0) {
  active = value
  keys.clear()
  ax = ay = 0
  drag = stick = swipe = -1
  $('stick').style.transform = ''
  Object.assign(input, neutral(), { yaw })
  if (!active && document.pointerLockElement) document.exitPointerLock()
}
export function lock() {
  if (touch || document.pointerLockElement) return
  try {
    $('sky')
      .requestPointerLock?.()
      ?.catch(() => {})
  } catch {}
}
export function controls(dt: number) {
  const key = (name: string) => +keys.has(name)
  input.side = clamp(ax + key('KeyD') - key('KeyA'))
  input.forward = clamp(ay + key('KeyW') - key('KeyS'))
  input.up = keys.has('Space')
  input.dive = keys.has('KeyC')
  input.yaw += (key('ArrowRight') - key('ArrowLeft')) * 2.7 * dt
  input.pitch = clamp(input.pitch + (key('ArrowUp') - key('ArrowDown')) * 1.65 * dt, flight.maxPitch)
}
export function consumed() {
  input.dash = false
  input.attack = false
}
function press(k: string) {
  if (!active) return
  keys.add(k)
  if (k.startsWith('Shift')) input.dash = true
  if (k === 'KeyF') input.attack = true
}
function joystick(e: PointerEvent) {
  const r = $('pad').getBoundingClientRect(),
    half = r.width * 0.5
  ax = clamp((e.clientX - r.left - half) / half)
  ay = clamp((r.top + half - e.clientY) / half)
  $('stick').style.transform = 'translate(' + ax * half * 0.57 + 'px,' + -ay * half * 0.57 + 'px)'
}
export function initControls(menu: () => void) {
  $('touch').hidden = !touch
  $('actions').innerHTML = [
    ['Space', 'ArrowUp', 'Подъём'],
    ['KeyC', 'ArrowDown', 'Пике'],
    ['ShiftLeft', 'Wind', 'Вылет'],
    ['KeyF', 'Swords', 'Действие'],
  ]
    .map(
      ([key, i, l]) =>
        '<button data-hold="' +
        key +
        '" aria-label="' +
        l +
        '">' +
        icon(i as 'Wind') +
        '<span></span></button>',
    )
    .join('')
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return
    if (e.code === 'Escape' && !e.repeat) {
      menu()
      return
    }
    if (!active) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (!e.repeat) press(e.code)
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  addEventListener('blur', () => {
    keys.clear()
    ax = ay = 0
    consumed()
  })
  addEventListener('pointerdown', (e) => {
    unlock()
    const el = e.target as HTMLElement,
      button = el.closest('button')
    if (active && button?.dataset.hold) {
      button.setPointerCapture(e.pointerId)
      press(button.dataset.hold)
      return
    }
    if (active && el.closest('#pad')) {
      stick = e.pointerId
      $('pad').setPointerCapture(stick)
      joystick(e)
      return
    }
    if (el !== $('sky')) return
    x = e.clientX
    y = e.clientY
    if (!active) {
      drag = e.pointerId
      el.setPointerCapture(drag)
      return
    }
    if (e.pointerType === 'touch') {
      swipe = e.pointerId
      el.setPointerCapture(swipe)
    } else if (e.button === 0) {
      lock()
      input.attack = true
    }
  })
  function release(e: PointerEvent) {
    const key = (e.target as HTMLElement)?.closest?.('button')?.dataset.hold
    if (key) keys.delete(key)
    if (e.pointerId === stick) {
      stick = -1
      ax = ay = 0
      $('stick').style.transform = ''
    }
    if (e.pointerId === swipe) swipe = -1
    if (e.pointerId === drag) drag = -1
  }
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  addEventListener('pointermove', (e) => {
    if (e.pointerId === stick) {
      joystick(e)
      return
    }
    const finger = e.pointerType === 'touch'
    if (finger && e.pointerId !== swipe && e.pointerId !== drag) return
    const dx = finger ? e.clientX - x : e.movementX,
      dy = finger ? e.clientY - y : e.movementY
    x = e.clientX
    y = e.clientY
    if (!active) {
      inspect(drag === e.pointerId ? dx : 0, (x / innerWidth) * 2 - 1)
      return
    }
    const speed = finger ? 0.008 : 0.0045
    input.yaw += clamp(dx, 240) * speed
    input.pitch = clamp(input.pitch - dy * speed * 0.76, flight.maxPitch)
  })
}
