import { modes, controlRadius } from './modes.js'
import { birds, places } from './birds.js'
import { icon } from './icons.js'
import { start, step, tick, biome, distance, arena, center, clamp } from './world.js'
import { render } from './draw.js'
import { prepareFlight } from './flight.js'
import { flightInput, triggerOffset } from './aim.js'
import { height } from './island.js'
import { ceiling, flightLevel, heightControl } from './altitude.js'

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

const mobility = $('#mobility')
const up = $('#ascend'),
  downArrow = $('#descend')
const gauge = $('#heightGauge'),
  heightLabel = $('#heightLabel'),
  heightValue = $('#heightValue'),
  heightFill = $('#heightFill')

function controls(input, signal, pauseGame, view, altitude) {
  function press(id, sign) {
    if (mobility.hidden || view.map || $('dialog').open) return
    altitude.press(id, sign, performance.now())
  }
  for (const [button, sign] of [
    [up, 1],
    [downArrow, -1],
  ]) {
    listen(button, 'pointerdown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      press(e.pointerId, sign)
    })
    // Keyboard and accessibility activation can fire click without pointerdown.
    listen(button, 'click', (e) => {
      if (e.detail !== 0) return
      press(button, sign)
      altitude.release(button)
    })
  }
  const toggleMap = () => {
    reset()
    view.map = !view.map
    $('#mapButton').classList.toggle('open', view.map)
  }
  $('#mapButton').classList.remove('open')
  listen($('#mapButton'), 'click', toggleMap)
  const down = new Set()
  let triggerX = 0,
    triggerY = 0,
    triggerRadius = 40
  let moveID = null,
    shootID = null,
    clickID = null
  function listen(el, name, fn) {
    el.addEventListener(name, fn, { signal })
  }
  function reset() {
    down.clear()
    altitude.stop()
    view.turn = 0
    view.look = 0
    view.drag = false
    view.auto = false
    view.lock = null
    view.offsetX = view.offsetY = 0
    input.autoTap = false
    moveID = shootID = clickID = null
    stick.firstChild.style.transform = ''
    fire.classList.remove('firing')
    Object.assign(input, { x: 0, y: 0, ax: 0, ay: 0, power: false, shoot: false, tap: false, tx: 0, ty: 0 })
  }
  function keyboard() {
    if (view.active) {
      view.turn = +down.has('ArrowRight') - +down.has('ArrowLeft')
      view.look = +down.has('ArrowUp') - +down.has('ArrowDown')
    }
    if (moveID === null) {
      input.x =
        +(down.has('KeyD') || (!view.active && down.has('ArrowRight'))) -
        +(down.has('KeyA') || (!view.active && down.has('ArrowLeft')))
      input.y =
        +(down.has('KeyS') || (!view.active && down.has('ArrowDown'))) -
        +(down.has('KeyW') || (!view.active && down.has('ArrowUp')))
    }
    input.shoot = down.has('Space') || shootID !== null || (clickID !== null && !view.drag)
    view.auto = down.has('Space') || shootID !== null
    if (down.has('Space')) input.ax = input.ay = 0
  }
  listen(window, 'keydown', (e) => {
    if ($('dialog').open) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    if (e.code === 'KeyF' || e.code === 'KeyG') {
      e.preventDefault()
      if (!e.repeat) press(e.code, e.code === 'KeyF' ? 1 : -1)
      return
    }
    if (e.code === 'KeyM' && !e.repeat && view.active) toggleMap()
    if (e.code === 'Escape' && view.map) {
      toggleMap()
      return
    }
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
    altitude.release(e.code)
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
    input.autoTap = view.auto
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
      if (view.active) {
        const [x, y] = triggerOffset(e.clientX - triggerX, e.clientY - triggerY, triggerRadius)
        input.ax = x
        input.ay = y
        return
      }
      const { x, y, r, d } = dir(fire, e)
      input.ax = d < r * 0.57 ? 0 : x
      input.ay = d < r * 0.57 ? 0 : y
    } else if (e.pointerId === clickID) {
      if (view.active) {
        // Small incidental contact while the thumb is resting on the screen.
        if (view.drag && !view.panning) {
          if (Math.hypot(e.clientX - view.prevX, e.clientY - view.prevY) < 7) return
          view.panning = true
        }
        view.yaw += (e.clientX - view.prevX) * 0.006
        view.pitch = clamp(view.pitch - (e.clientY - view.prevY) * 0.004, -1.2, 1.08)
        view.prevX = e.clientX
        view.prevY = e.clientY
        return
      }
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
    triggerX = e.clientX
    triggerY = e.clientY
    triggerRadius = fire.getBoundingClientRect().width / 2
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
    view.panning = false
    view.drag = view.active && e.pointerType !== 'mouse'
    view.prevX = e.clientX
    view.prevY = e.clientY
    clickID = e.pointerId
    canvas.setPointerCapture(clickID)
    move(e)
    keyboard()
    if (!view.drag) queueShot()
  })
  listen(window, 'pointermove', move)
  function release(e) {
    altitude.release(e.pointerId)
    if (moveID === e.pointerId) {
      moveID = null
      stick.firstChild.style.transform = ''
    }
    if (shootID === e.pointerId) {
      shootID = null
      input.ax = input.ay = 0
      fire.classList.remove('firing')
    }
    if (clickID === e.pointerId) {
      clickID = null
      view.drag = false
      if (shootID === null) input.ax = input.ay = 0
    }
    keyboard()
  }
  listen(window, 'pointerup', release)
  listen(window, 'pointercancel', release)
  listen(window, 'lostpointercapture', release)
  reset()
  return reset
}

export function runBattle({
  selected,
  place,
  powerLevel,
  net,
  id,
  sound,
  onPause,
  onEnd,
  mode = 'royale',
}) {
  stopBattle()
  const engine = prepareFlight()
  const view = { active: !!engine, yaw: 0, pitch: -0.201, map: false }
  $('#scene').hidden = !engine
  $('#mapButton').hidden = !engine
  $('#battle').classList.toggle('flight', !!engine)
  $('.keys').textContent = 'WASD · Движение   F ↑   G ↓   Пробел · Атака   E · Сила'
  mobility.hidden = false
  const abort = new AbortController(),
    input = {},
    cam = { x: 0, y: 0 }
  const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 780
  $('#battle').classList.toggle('touch', touch)
  const local = net ? null : start([{ bird: selected, place, powerLevel }], Math.random, mode)
  const rules = modes[mode]
  const team = !!rules.goal
  $('#hud').classList.toggle('team', team)
  $('#teamScore').hidden = !team
  let knockedOut = false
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
  const altitude = heightControl(input)
  const reset = controls(input, abort.signal, pauseGame, view, altitude)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        if (net) reset()
        else pauseGame()
      }
    },
    { signal: abort.signal },
  )
  function updateHUD(me, now) {
    const count = Math.ceil(-state.time)
    const remaining = state.units.filter((u) => u.hp > 0).length
    alive.textContent = team ? state.units.filter((u) => u.hp > 0 && u.team === me.team).length : remaining
    kills.textContent = me.kills
    const d = distance(me, center)
    zone.textContent = d < arena ? 'Арена' : places[biome(me.x, me.y)]
    const outside = d > state.ring
    zone.classList.toggle('danger', outside)
    if (team) {
      $('#teamScore').hidden = !!view.map
      const seconds = Math.ceil(Math.max(0, rules.duration - Math.max(state.time, 0)))
      $('#ours').textContent = state.score[me.team]
      $('#theirs').textContent = state.score[1 - me.team]
      $('#clock').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      const control =
        state.control === -1 ? 'Круг свободен' : state.control === me.team ? 'Наш круг' : 'Круг врага'
      const status = state.control === -1 && state.occupants[0] > 0 ? 'Спорный круг' : control
      $('#objective').textContent =
        mode === 'flocks' ? 'Битва стай · до ' + rules.goal : status + ' · до ' + rules.goal + ' с'
    }
    const level = flightLevel(me)
    const shown = Math.round(level)
    const label =
      shown === 0 ? (me.swimming ? 'Плыву' : 'Земля') : shown === 1 && !canLand(me) ? 'Над водой' : 'Высота'
    if (heightLabel.textContent !== label) heightLabel.textContent = label
    if (heightValue.textContent !== String(shown)) {
      heightValue.textContent = shown
      gauge.setAttribute('aria-valuenow', shown)
    }
    heightFill.style.transform = 'scaleX(' + level / ceiling + ')'
    up.classList.toggle('held', altitude.direction > 0)
    downArrow.classList.toggle('held', altitude.direction < 0)
    const alert =
      me.hp <= 0 && team
        ? 'Возвращение через ' + Math.ceil(me.respawn) + ' с'
        : outside
          ? 'Вернись в круг!'
          : now < missUntil
            ? 'Нет цели рядом'
            : watching
              ? 'Наблюдение'
              : me.stun > 0
                ? 'Оглушение'
                : me.root > 0
                  ? 'В ловушке'
                  : me.swimming
                    ? 'Плавание'
                    : mode === 'control' && d <= controlRadius
                      ? 'В круге'
                      : ''
    const msg = count > 0 ? String(count) : state.time < 0.72 ? 'В бой!' : alert
    if (count !== lastCount && count >= 0) {
      sound(count > 0 ? 400 : 900)
      lastCount = count
    }
    if (announcement.textContent !== msg) announcement.textContent = msg
    announcement.className = count >= 0 ? 'big' : outside ? 'danger' : me.hp <= 0 && team ? 'respawn' : ''
    $('#hud').classList.toggle('intro', touch && state.time < 2.5)
    power.classList.toggle('charging', me.cd > 0)
    cooldown.textContent = me.cd > 0 ? Math.ceil(me.cd) : ''
    if (
      !watching &&
      me.hp > 0 &&
      (input.shoot || input.tap) &&
      now - lastFire > birds[me.bird].interval * 1000 - 15 &&
      state.time >= 0
    ) {
      sound(255)
      lastFire = now
    }
    mobility.hidden = $('#attacks').hidden = stick.hidden = watching || (team && me.hp <= 0)
  }
  function finish(me, winner, spectate) {
    menuOpen = false
    paused = !net
    reset()
    onEnd(me, winner, spectate, state)
  }
  function canLand(p) {
    return birds[p.bird].kind === 'water' || height(p.x, p.y) >= 0
  }
  function loop(now) {
    const dt = clamp((now - last) * 0.001, 0, 0.32)
    last = now
    frameID = requestAnimationFrame(loop)
    if (paused) return
    const pilot = state?.units[id]
    if (pilot?.hp > 0 && !watching) altitude.update(dt, canLand(pilot), now)
    const commands = flightInput(
      view,
      input,
      state,
      id,
      dt,
      canvas.clientWidth / Math.max(1, canvas.clientHeight),
    )
    if (net && now >= nextSend) {
      net.send({ type: 'input', ...commands })
      input.power = false
      input.tap = false
      nextSend = now + 40
    }
    if (!state) return
    if (!net) {
      elapsed += dt
      while (elapsed >= tick) {
        step(local, [commands])
        input.power = false
        input.tap = false
        elapsed -= tick
      }
      effects(state.fx)
      state.fx.length = 0
    }
    const player = state.units[id]
    if (team && !state.end && knockedOut !== player.hp <= 0) {
      knockedOut = player.hp <= 0
      reset()
      altitude.respawn()
      if (!knockedOut) {
        view.ready = true
        view.yaw = Math.atan2(center.y - player.y, center.x - player.x)
        view.pitch = -0.201
        engine?.reset()
        previous = null
      }
    }
    if (!reported && (state.end || (!team && player.hp <= 0))) {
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
        units: state.units.map((u, i) =>
          previous.units[i].hp <= 0 && u.hp > 0
            ? u
            : {
                ...u,
                x: u.x * f + previous.units[i].x * (1 - f),
                y: u.y * f + previous.units[i].y * (1 - f),
                lift: u.lift * f + previous.units[i].lift * (1 - f),
                landing: u.landing * f + previous.units[i].landing * (1 - f),
                motion: u.motion * f + previous.units[i].motion * (1 - f),
                travel: u.travel * f + previous.units[i].travel * (1 - f),
                bearing:
                  previous.units[i].bearing +
                  f *
                    Math.atan2(
                      Math.sin(u.bearing - previous.units[i].bearing),
                      Math.cos(u.bearing - previous.units[i].bearing),
                    ),
              },
        ),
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
    if (engine) engine.draw(canvas, displayed, me, view, fx, now / 1000, touch, watching)
    else render(canvas, displayed, me, cam, fx, now / 1000, aim, touch, watching)
    if (state.end) cancelAnimationFrame(frameID)
  }
  frameID = requestAnimationFrame(loop)
  dispose = () => {
    abort.abort()
    cancelAnimationFrame(frameID)
    if (net) net.update = null
  }
}
