import './style.css'
import './menu.css'
import { banner } from './banners'
import { insignia, plumeTrim } from './insignia'
import { io, type Socket } from 'socket.io-client'
import { modeNames, rules, matchmaking, maps, progression, type Match, type Mode } from './game'
import {
  newProfile,
  member,
  rankIndex,
  type Online,
  type Vote,
  type Queue,
  type ClientEvents,
  type ServerEvents,
  type Result,
} from './net'
import { createMatch, step } from './sim'
import { initControls, activate, input, controls, consumed } from './controls'
import {
  arena,
  playFrame,
  terrace,
  lobbyFrame,
  trainingCourse,
  thumbnails,
  clearPreviews,
  quality,
} from './render'
import { hud, initHud, results } from './hud'
import { $, esc, btn, icon, toast, touch } from './ui'
import { ambient, play, soundOn, toggleSound } from './sound'
import { panel, act } from './panels'

const modes = Object.keys(modeNames) as Mode[]
const explanations = [
  'Укради 6 яиц и защити оба гнезда. Команды от 1×1 до 4×4.',
  'Коснись соперника. Побеждает тот, кто меньше всех водил.',
  'Найди всех птиц или спрячься от искателя до конца матча.',
]
const medals = ['cup', 'parcel', 'quill', 'medal'] as const
const profiles = ['inventory', 'profile', 'items', 'fame', 'ranks', 'gifts']
const token = (localStorage.birdToken ||= Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
  n.toString(16).padStart(2, '0'),
).join(''))
const offline = location.protocol === 'file:' || document.documentElement.hasAttribute('data-offline')
const socket: Socket<ServerEvents, ClientEvents> = io(offline ? 'http://localhost' : location.origin, {
  auth: { token },
  autoConnect: false,
})
let profile = newProfile(),
  online: Online = { lobby: 0, queue: 0, match: 0, birds: [] },
  connected = false
let page = '',
  match: Match | undefined,
  local = false,
  countdown = 0,
  stage = -1,
  nextMode: Mode = 'eggs',
  nextMap = 0,
  previousIt = ''
let launched = -1,
  acc = 0,
  sent = 0,
  lite = localStorage.graphics ? localStorage.graphics === 'lite' : touch,
  shake = localStorage.shake !== 'off'
let trainingId = '',
  paused = false
const myself = (m: Match) => m.players.find((p) => p.id === (local ? trainingId : profile.id))!
const current = () => member(profile)
function header() {
  $('profile').innerHTML =
    '<div class="badge">' +
    insignia('pilot') +
    '</div><div><strong>' +
    esc(profile.name) +
    '</strong><small>' +
    progression.ranks[rankIndex(profile.rank)] +
    '</small></div>' +
    icon('Pencil')
  $('coins').innerHTML = insignia('coin') + profile.coins
  $('online').className = connected ? '' : 'off'
  $('online').textContent = connected
    ? 'В сети • ' + (online.lobby + online.queue + online.match)
    : 'Нет соединения'
  if (!match) terrace(current(), online.birds)
}
function hide() {
  $('overlay').hidden = true
  $('overlay').replaceChildren()
  page = ''
  clearPreviews()
}
function modal(id: string, title: string, html: string, close = 'close') {
  if (page !== id) clearPreviews()
  const scroll = page === id ? $('overlay').firstElementChild?.scrollTop : 0
  page = id
  $('overlay').innerHTML =
    '<article data-screen="' +
    id +
    '"><div class="spread"><h1>' +
    title +
    '</h1>' +
    btn(close, icon('X'), 'square close') +
    '</div>' +
    html +
    '</article>'
  $('overlay').hidden = false
  $('overlay').querySelector('.close')!.setAttribute('aria-label', 'Закрыть')
  $('overlay').firstElementChild!.scrollTop = scroll || 0
}
function lobby() {
  hide()
  activate(false)
  paused = false
  match = undefined
  local = false
  stage = -1
  launched = -1
  $('flight').hidden = true
  $('lobby').hidden = false
  $('toast').hidden = true
  header()
  ambient()
}
function exit() {
  if (connected) socket.emit('leave')
  lobby()
}
function cards(training: boolean) {
  const cards = modes
    .map((mode, i) =>
      btn(
        (training ? 'train:' : 'join:') + mode,
        banner(i) + '<h3>' + modeNames[mode] + '</h3><p>' + explanations[i] + '</p>',
        'card',
        !training && !connected,
      ),
    )
    .join('')
  return (
    '<div class="stack"><div class="grid">' +
    cards +
    '</div><div class="center">' +
    (training
      ? btn('page:modes', icon('ArrowLeft') + 'Назад')
      : btn('quick', icon('Play') + 'С ботами · Кража яиц', 'primary') +
        btn('page:practice', 'Другие тренировки')) +
    '</div><small class="center">' +
    (training
      ? 'Прогресс в тренировке не меняется'
      : connected
        ? 'Выбери карточку, чтобы начать поиск игроков'
        : 'Нет соединения • Доступна тренировка с ботами') +
    '</small></div>'
  )
}
function options() {
  return (
    '<div class="stack">' +
    btn('sound', icon('Volume2') + 'Звук · ' + (soundOn() ? 'вкл' : 'выкл')) +
    btn('shake', icon('Vibrate') + 'Тряска камеры · ' + (shake ? 'вкл' : 'выкл')) +
    (!match ? btn('quality', icon('Sparkles') + 'Графика · ' + (lite ? 'лёгкая' : 'высокая')) : '') +
    '<div class="tile stack"><h3>Управление</h3><p>' +
    (touch
      ? 'Стик слева меняет скорость и смещение. Проведи по правой части экрана, чтобы повернуть. Стрелки отвечают за подъём и пике, ветер — за вылет, мечи — за действие.'
      : 'Мышь или стрелки — курс. W и S — разгон и торможение. A и D — вбок. Пробел — вверх. C — пике. Shift — резкий вылет. ЛКМ или F — действие. Esc — меню.') +
    '</p><p>Чтобы сесть, тормози у земли. Удар после пике сильнее. Пролети сквозь обод соперника, затем вернись в любое своё гнездо.</p></div>' +
    (match
      ? '<div class="center">' +
        btn('resume', 'Продолжить', 'primary') +
        btn('exit', 'В лобби') +
        '</div>'
      : btn('course', icon('Orbit') + 'Учебный полёт')) +
    '</div>'
  )
}
function open(id: string) {
  if (profiles.includes(id)) {
    const { title, html } = panel(id, profile, connected)
    modal(id, title, html)
  } else if (id === 'online') {
    modal(
      id,
      connected ? 'В сети' : 'Нет соединения',
      '<div class="grid">' +
        ['В лобби', 'В очереди', 'В матчах']
          .map(
            (s, i) =>
              '<div class="card center"><h2 class="mint">' +
              (connected ? [online.lobby, online.queue, online.match][i] : '—') +
              '</h2>' +
              s +
              '</div>',
          )
          .join('') +
        '</div>',
    )
  } else if (id === 'settings' || id === 'pause') {
    modal(
      id,
      match ? (local ? 'Пауза' : 'Матч продолжается') : 'Настройки',
      options(),
      match ? 'resume' : 'close',
    )
  } else if (id === 'modes' || id === 'practice') {
    modal(
      id,
      id === 'practice' ? 'Тренировка с ботами' : connected ? 'Сетевая игра' : 'Выбор режима',
      cards(id === 'practice'),
    )
  } else if (id === 'maps') {
    modal(
      id,
      modeNames[nextMode],
      '<div class="stack"><div class="grid">' +
        maps
          .map((map, i) =>
            btn('map:' + i, preview() + '<h3>' + map + '</h3><p>Тренировка с ботами</p>', 'card'),
          )
          .join('') +
        '</div>' +
        btn('page:practice', 'Назад') +
        '</div>',
    )
  }
}
const preview = () => '<canvas class="preview" width="352" height="220"></canvas>'
function queue(q: Queue) {
  if (match) lobby()
  modal(
    'queue',
    modeNames[q.mode],
    '<div class="stack center"><h2 class="mint">' +
      icon('Users') +
      ' ' +
      q.count +
      ' / ' +
      matchmaking.max +
      '</h2><p>' +
      (q.seconds === null ? 'Ищем соперников…' : 'Голосование через ' + q.seconds + ' с') +
      '</p>' +
      btn('exit', 'Отменить поиск') +
      '</div>',
    'exit',
  )
}
function vote(v: Vote) {
  if (page !== 'vote')
    modal(
      'vote',
      'Голосование · <span id="seconds"></span>',
      '<div class="grid">' +
        maps
          .map((s, i) =>
            btn('vote:' + i, preview() + '<h3>' + s + '</h3><span id="votes' + i + '"></span>', 'card'),
          )
          .join('') +
        '</div>',
      'exit',
    )
  $('seconds').textContent = v.seconds + ' с'
  v.votes.forEach((n, i) => {
    const el = $('votes' + i)
    el.innerHTML = (i === v.mine ? icon('Check') + ' Мой голос · ' : 'Голосов · ') + n
    el.parentElement!.classList.toggle('chosen', v.mine === i)
  })
}
function start(m: Match, c: number, training = -1) {
  hide()
  match = m
  stage = training
  paused = false
  countdown = c
  acc = sent = 0
  $('lobby').hidden = true
  $('flight').hidden = false
  $('toast').hidden = true
  arena(m, training >= 0)
  initHud(stage)
  activate(true, myself(m).yaw)
}
function practice(mode: Mode, map: number, course = false) {
  if (connected) socket.emit('train', true)
  local = true
  nextMode = mode
  nextMap = map
  trainingId = profile.id
  const roster = [current()]
  if (course) {
    const m = createMatch('eggs', 0, roster)
    m.players[0].pos = { x: 0, y: 4.7, z: 24 }
    m.players[0].yaw = 0
    start(m, 0, 0)
    return
  }
  ;['Искра', 'Ветер', 'Листик', 'Сойка', 'Облако'].forEach((name, i) =>
    roster.push({ name, team: (i + 1) % 2, id: 'bot' + i, bot: true, bird: (i + 1) % 5 }),
  )
  const m = createMatch(mode, map, roster, previousIt)
  if (mode === 'tag') previousIt = m.it
  start(m, matchmaking.countdown)
}
function skip() {
  localStorage.course = 'done'
  if (nextMap === -1) exit()
  else practice(nextMode, nextMap)
}
function end({ match: m, delta }: Partial<Result> & { match: Match }) {
  match = m
  activate(false)
  ambient()
  const p = myself(m)
  if (!p) {
    lobby()
    return
  }
  const { title, html } = results(m, p, delta)
  modal('result', title, html, 'exit')
}
function pause() {
  if (!match || match.done) return
  paused = true
  activate(false, myself(match).yaw)
  ambient()
  open('pause')
}
function resume() {
  hide()
  paused = false
  if (match) {
    activate(true, myself(match).yaw)
    input.pitch = myself(match).pitch
  }
}
function close() {
  if (page === 'pause') resume()
  else if (['queue', 'vote', 'result'].includes(page)) exit()
  else hide()
}
initControls(() => {
  if (page) close()
  else if (stage >= 0) skip()
  else pause()
})
$('play').innerHTML = plumeTrim() + icon('Play') + 'Играть'
$('settings').innerHTML = icon('Settings2')
document.querySelector('nav')!.innerHTML = medals
  .map((name, i) =>
    btn(
      ['fame', 'gifts', 'inventory', 'ranks'][i],
      insignia(name) + ['Путь славы', 'Кейсы', 'Инвентарь', 'Ранги'][i],
    ),
  )
  .join('')
addEventListener('click', (e) => {
  if (e.target === $('overlay')) {
    close()
    return
  }
  const action = (e.target as HTMLElement).closest('button')?.dataset.do
  if (!action) return
  const [a, b] = action.split(':')
  play('click')
  switch (a) {
    case 'play':
      if (launched < 0) launched = 0
      break
    case 'close':
      close()
      break
    case 'pause':
      pause()
      break
    case 'resume':
      resume()
      break
    case 'exit':
      exit()
      break
    case 'again':
      if (local) practice(nextMode, nextMap)
      else socket.emit('rematch')
      break
    case 'join':
      if (connected) socket.emit('join', b as Mode)
      break
    case 'vote':
      socket.emit('vote', +b)
      break
    case 'train':
      nextMode = b as Mode
      open('maps')
      break
    case 'map':
      practice(nextMode, +b)
      break
    case 'quick':
      practice('eggs', 0, !localStorage.course)
      break
    case 'course':
      practice('eggs', -1, true)
      break
    case 'skip':
      skip()
      break
    case 'page':
      open(b)
      break
    case 'shake':
      shake = !shake
      localStorage.shake = shake ? 'on' : 'off'
      open(page)
      break
    case 'sound':
      toggleSound()
      open(page)
      break
    case 'quality':
      lite = !lite
      localStorage.graphics = lite ? 'lite' : 'high'
      quality(lite)
      header()
      open(page)
      break
    default:
      if (a.startsWith('p-')) act(action, profile, (change) => socket.emit('change', change), open)
      else open(a)
  }
})
socket.on('profile', (p) => {
  profile = p
  connected = true
  header()
  if (local) socket.emit('train', true)
  if (profiles.includes(page) || page === 'modes') open(page)
})
socket.on('online', (data) => {
  online = data
  header()
  if (page === 'online') open(page)
})
socket.on('queue', queue)
socket.on('vote', vote)
socket.on('state', ({ match: m, countdown: c }) => {
  if (!m.players.some((p) => p.id === profile.id)) return
  if (!match || match.done || local) {
    local = false
    start(m, c)
  } else {
    match = m
    countdown = c
  }
})
socket.on('result', (result) => {
  local = false
  end(result)
})
socket.on('lobby', () => {
  if (!local && (match || page === 'vote' || page === 'queue')) lobby()
})
socket.on('notice', toast)
socket.on('disconnect', () => {
  connected = false
  online = { lobby: 0, queue: 0, match: 0, birds: [] }
  if (!local && (match || page === 'vote' || page === 'queue')) {
    lobby()
    toast('Нет соединения')
  } else {
    header()
    if (page) open(page)
  }
})
function training(dt: number) {
  acc += dt
  while (acc >= 1 / 60 && match && !match.done) {
    const p = myself(match)
    step(match, { [p.id]: input }, 1 / 60)
    consumed()
    acc -= 1 / 60
    if (stage >= 0) {
      const n = trainingCourse[stage]
      if (Math.hypot(n.x - p.pos.x, n.y - p.pos.y, n.z - p.pos.z) < 2.4) {
        play('pickup')
        stage++
        if (stage === 3) {
          skip()
          return
        }
      } else if (
        p.pos.z < n.z - 4 ||
        Math.abs(p.pos.x) > 10 ||
        Math.abs(p.pos.y - n.y) > 7 ||
        p.pos.z > n.z + 16 ||
        match.time > 120
      ) {
        match.time = 0
        match.left = rules.eggsTime
        p.pos = { x: 0, y: 4, z: n.z + 7 }
        p.vel = { x: 0, y: 0, z: 0 }
        p.yaw = input.yaw = p.pitch = input.pitch = 0
      }
    }
  }
  if (match?.done) end({ match })
}
function fly(m: Match, dt: number, t: number) {
  if (m.done || (paused && local)) return
  const p = myself(m)
  if (!p) return
  if (local && countdown > 0) countdown = Math.max(0, countdown - dt)
  if (!paused && countdown <= 0) {
    controls(dt)
    if (local) training(dt)
    else if (t - sent >= 1 / 45 || input.dash || input.attack) {
      sent = t
      socket.volatile.emit('input', input)
      consumed()
    }
  } else if (!local && paused) socket.volatile.emit('input', input)
  if (m !== match || m.done) return
  playFrame(m, p, t, dt, countdown, shake, stage)
  hud(m, p, countdown, stage)
  ambient(p)
}
let prev = 0,
  lastPreview = -1
function frame(ms: number) {
  const t = ms / 1000,
    dt = Math.min(0.2, t - prev)
  prev = t
  if (!match) {
    if (launched >= 0) {
      launched += dt * 2.15
      if (launched >= 1) {
        launched = -1
        open('modes')
      }
    }
    if ((page === 'vote' || page === 'maps') && t - lastPreview > 0.066) {
      thumbnails(t)
      lastPreview = t
    }
    lobbyFrame(t, dt, Math.max(0, launched))
  } else fly(match, dt, t)
  requestAnimationFrame(frame)
}
quality(lite)
lobby()
if (!offline) socket.connect()
requestAnimationFrame(frame)
