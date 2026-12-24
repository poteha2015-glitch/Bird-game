import { birds, places } from './birds.js'
import { icon } from './icons.js'
import { start, step, tick, biome, distance, arena, center, clamp } from './world.js'
import { render } from './draw.js'

let audio
export function beep(hz) {
  try {
    audio ||= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      now = audio.currentTime
    const length = hz > 300 ? 0.15 : 0.1
    osc.type = hz > 300 ? 'sine' : 'triangle'
    osc.frequency.value = hz
    osc.frequency.exponentialRampToValueAtTime(hz > 300 ? hz * 1.35 : hz * 0.37, now + length)
    gain.gain.setValueAtTime(0.055, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    osc.connect(gain)
    gain.connect(audio.destination)
    osc.start(now)
    osc.stop(now + length)
  } catch {
    /* Audio may be disabled by the browser. */
  }
}

const $ = (q) => document.querySelector(q)
const canvas = $('#field'),
  stick = $('#stick'),
  fire = $('#fire'),
  power = $('#super'),
  pause = $('#pause')
const announcement = $('#announcement'),
  zone = $('#zone')
pause.innerHTML = icon('pause')
fire.innerHTML = icon('target')
$('#alive').innerHTML = icon('people') + ' <b></b>'
$('#kills').innerHTML = icon('skull') + ' <b></b>'
const alive = $('#alive b'),
  kills = $('#kills b')
let dispose
export function stopBattle() {
  dispose?.()
  dispose = null
}

function controls(input, signal, pauseGame) {
  const down = new Set()
  let moveID = null,
    shootID = null,
    clickID = null
  function listen(el, name, fn) {
    el.addEventListener(name, fn, { signal })
  }
  function reset() {
    down.clear()
    moveID = shootID = clickID = null
    stick.firstChild.style.transform = ''
    fire.classList.remove('firing')
    Object.assign(input, { x: 0, y: 0, ax: 0, ay: 0, power: false, shoot: false, tap: false, tx: 0, ty: 0 })
  }
  function keyboard() {
    if (moveID === null) {
      input.x = +(down.has('KeyD') || down.has('ArrowRight')) - +(down.has('KeyA') || down.has('ArrowLeft'))
      input.y = +(down.has('KeyS') || down.has('ArrowDown')) - +(down.has('KeyW') || down.has('ArrowUp'))
    }
    input.shoot = down.has('Space') || shootID !== null || clickID !== null
    if (down.has('Space')) input.ax = input.ay = 0
  }
  listen(window, 'keydown', (e) => {
    if ($('dialog').open) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    if (e.code === 'Escape' && !e.repeat) {
      pauseGame()
      return
    }
    if ((e.code === 'KeyE' || e.code === 'ShiftLeft') && !e.repeat) input.power = true
    down.add(e.code)
    keyboard()
    if (e.code === 'Space' && !e.repeat) queueShot()
  })
  listen(window, 'keyup', (e) => {
    down.delete(e.code)
    keyboard()
  })
  listen(window, 'blur', reset)
  listen(window, 'contextmenu', (e) => e.preventDefault())
  listen(pause, 'click', pauseGame)
  listen(power, 'pointerdown', (e) => {
    e.preventDefault()
    input.power = true
  })
  function dir(el, e) {
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    const n = Math.hypot(x, y)
    return { x: x / Math.max(1, n), y: y / Math.max(1, n), r: r.width / 2, d: n }
  }
  function queueShot() {
    input.tap = true
    input.tx = input.ax
    input.ty = input.ay
  }
  function move(e) {
    if (moveID === e.pointerId) {
      const { x, y, r, d } = dir(stick, e),
        f = Math.min(1, d / (0.59 * r))
      input.x = x * f
      input.y = y * f
      stick.firstChild.style.transform = `translate(${input.x * r * 0.61}px,${input.y * r * 0.61}px)`
    } else if (shootID === e.pointerId) {
      const { x, y, r, d } = dir(fire, e)
      input.ax = d < r * 0.57 ? 0 : x
      input.ay = d < r * 0.57 ? 0 : y
    } else if (e.pointerId === clickID) {
      const { x, y } = dir(canvas, e)
      input.ax = x
      input.ay = y
    }
  }
  listen(stick, 'pointerdown', (e) => {
    if (moveID !== null) return
    moveID = e.pointerId
    stick.setPointerCapture(moveID)
    move(e)
  })
  listen(fire, 'pointerdown', (e) => {
    if (shootID !== null) return
    e.preventDefault()
    shootID = e.pointerId
    fire.setPointerCapture(shootID)
    fire.classList.add('firing')
    move(e)
    keyboard()
    queueShot()
  })
  listen(canvas, 'pointerdown', (e) => {
    if (e.button === 2) {
      input.power = true
      return
    }
    if (clickID !== null) return
    clickID = e.pointerId
    canvas.setPointerCapture(clickID)
    move(e)
    keyboard()
    queueShot()
  })
  listen(window, 'pointermove', move)
  function release(e) {
    if (moveID === e.pointerId) {
      moveID = null
      stick.firstChild.style.transform = ''
    }
    if (shootID === e.pointerId || clickID === e.pointerId) {
      if (shootID === e.pointerId) shootID = null
      if (clickID === e.pointerId) clickID = null
      input.ax = input.ay = 0
      fire.classList.remove('firing')
    }
    keyboard()
  }
  listen(window, 'pointerup', release)
  listen(window, 'pointercancel', release)
  reset()
  return reset
}

export function runBattle({ selected, place, net, id, sound, onPause, onEnd }) {
  stopBattle()
  const abort = new AbortController(),
    input = {},
    cam = { x: 0, y: 0 }
  const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 780
  $('#battle').classList.toggle('touch', touch)
  const local = net ? null : start([{ bird: selected, place }])
  let state = local,
    fx = [],
    watching = false,
    reported = false,
    paused = false,
    menuOpen = false
  let frameID,
    elapsed = 0,
    last = performance.now(),
    nextSend = 0,
    lastCount = 4,
    following = -1
  let displayed = null,
    receivedAt,
    previous,
    missUntil = 0
  power.innerHTML = icon(birds[selected].icon) + '<b></b>'
  power.title = birds[selected].power
  const cooldown = power.querySelector('b')
  let lastFire = -1
  function effects(list) {
    for (const e of list) {
      fx.push({
        ...e,
        duration:
          e.type === 'hit' || e.type === 'heal' || e.type === 'boost'
            ? 0.76
            : e.type === 'spark'
              ? 0.21
              : 0.44,
        age: 0,
      })
      if (e.id !== id) continue
      if (e.type === 'cast') sound(810)
      if (e.type === 'hit') sound(115)
      if (e.type === 'miss') missUntil = performance.now() + 850
      if (e.type === 'boost' || e.type === 'heal') sound(980)
    }
  }
  if (net)
    net.update = (w) => {
      previous = displayed
      state = w
      receivedAt = performance.now()
      effects(w.fx)
    }
  function pauseGame() {
    if (menuOpen || (reported && !watching) || state?.end) return
    reset()
    menuOpen = true
    if (!net) paused = true
    onPause(() => {
      menuOpen = false
      paused = false
      last = performance.now()
    })
  }
  const reset = controls(input, abort.signal, pauseGame)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden && !net) pauseGame()
    },
    { signal: abort.signal },
  )
  function updateHUD(me, now) {
    const count = Math.ceil(-state.time)
    const remaining = state.units.filter((u) => u.hp > 0).length
    alive.textContent = remaining
    kills.textContent = me.kills
    const d = distance(me, center)
    zone.textContent = d < arena ? 'Арена' : places[biome(me.x, me.y)]
    const outside = d > state.ring
    zone.classList.toggle('danger', outside)
    const alert = outside
      ? 'Вернись в круг!'
      : now < missUntil
        ? 'Нет цели рядом'
        : watching
          ? 'Наблюдение'
          : me.stun > 0
            ? 'Оглушение'
            : me.root > 0
              ? 'В ловушке'
              : ''
    const msg = count > 0 ? String(count) : state.time < 0.72 ? 'В бой!' : alert
    if (count !== lastCount && count >= 0) {
      sound(count > 0 ? 400 : 900)
      lastCount = count
    }
    if (announcement.textContent !== msg) announcement.textContent = msg
    announcement.className = count >= 0 ? 'big' : outside ? 'danger' : ''
    $('#hud').classList.toggle('intro', touch && state.time < 2.5)
    power.classList.toggle('charging', me.cd > 0)
    cooldown.textContent = me.cd > 0 ? Math.ceil(me.cd) : ''
    if (!watching && me.hp > 0 && (input.shoot || input.tap) && now - lastFire > 290 && state.time >= 0) {
      sound(255)
      lastFire = now
    }
    $('#attacks').hidden = stick.hidden = watching
  }
  function finish(me, winner, spectate) {
    menuOpen = false
    paused = !net
    reset()
    onEnd(me, winner, spectate)
  }
  function loop(now) {
    const dt = clamp((now - last) * 0.001, 0, 0.1)
    last = now
    frameID = requestAnimationFrame(loop)
    if (paused) return
    if (net && now >= nextSend) {
      net.send({ type: 'input', ...input })
      input.power = false
      input.tap = false
      nextSend = now + 40
    }
    if (!state) return
    if (!net) {
      elapsed += dt
      while (elapsed >= tick) {
        step(local, [input])
        elapsed -= tick
      }
      effects(state.fx)
      state.fx.length = 0
    }
    const player = state.units[id]
    if (!reported && (state.end || player.hp <= 0)) {
      reported = true
      finish(
        player,
        state.units[state.winner],
        state.end
          ? null
          : () => {
              watching = true
              paused = false
              if (state.end) {
                watching = false
                finish(player, state.units[state.winner], null)
              }
            },
      )
    } else if (watching && state.end) {
      watching = false
      finish(player, state.units[state.winner], null)
    }
    if (net && previous) {
      const f = clamp((now - receivedAt) / 65, 0, 1)
      displayed = {
        ...state,
        units: state.units.map((u, i) => ({
          ...u,
          x: u.x * f + previous.units[i].x * (1 - f),
          y: u.y * f + previous.units[i].y * (1 - f),
        })),
      }
    } else displayed = state
    let me = displayed.units[id]
    if (watching) {
      if (!(displayed.units[following]?.hp > 0)) following = displayed.units.find((u) => u.hp > 0)?.id ?? id
      me = displayed.units[following]
    }
    cam.x = me.x
    cam.y = me.y
    updateHUD(me, now)
    fx = fx.filter((e) => (e.age += dt) < e.duration)
    const aim = input.ax || input.ay ? Math.atan2(input.ay, input.ax) : null
    render(canvas, displayed, me, cam, fx, now / 1000, aim, touch, watching)
    if (state.end) cancelAnimationFrame(frameID)
  }
  frameID = requestAnimationFrame(loop)
  dispose = () => {
    abort.abort()
    cancelAnimationFrame(frameID)
    if (net) net.update = null
  }
}
