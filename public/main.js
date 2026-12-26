import {
  loadProgress,
  matchReward,
  winSeeds,
  owned,
  canUpgrade,
  upgrade,
  cost,
  claim,
  rewardAt,
  titleFor,
  previewReward,
  remaining,
  levelBonus,
  powerScale,
} from './progress.js'
import { modes, modeKey, teamFor, teamNames } from './modes.js'
import { birds, places, limit, kinds, flightSpeed } from './birds.js'
import { asset } from './asset.js'
import { icon } from './icons.js'
import { runBattle, stopBattle, beep } from './play.js'
import { showcase } from './showcase.js'
import { connect, roomEndpoint } from './network.js'
const $ = (q) => document.querySelector(q)
const appVersion = $('meta[name="bird-android"]')?.content
const menu = $('#menu'),
  modal = $('#modal'),
  header = $('#top')
function read(k) {
  try {
    return localStorage.getItem('bird:' + k)
  } catch {
    return null
  }
}
function save(k, v) {
  try {
    localStorage.setItem('bird:' + k, v)
  } catch {}
}
const progress = loadProgress(read('progress'))
const persist = () => save('progress', JSON.stringify(progress))
let selected = Number(read('chosen') ?? 1),
  place = Number(read('location') ?? 0),
  mode = modeKey(read('mode'))
if (!owned(progress, selected)) selected = 1
if (!places[place]) place = 0
let muted = read('muted') === 'true',
  room,
  invite = new URLSearchParams(location.search).get('room')
const sound = (hz = 600) => {
  if (!muted) beep(hz)
}
const updateSound = () => {
  $('#sound').innerHTML = icon(muted ? 'mute' : 'sound')
  $('#sound').setAttribute('aria-pressed', !muted)
}
updateSound()
$('#sound').onclick = () => {
  muted = !muted
  save('muted', muted)
  updateSound()
  sound()
}
const img = (i) => `<img src="${asset('art/b' + i + '.webp')}" alt="" draggable="false">`
const sparkles =
  '<i class="spark a"></i><i class="spark b"></i><i class="spark c"></i><i class="spark d"></i>'
const ability = (b) => `<span class="ability">${icon(b.icon)}${b.power}</span>`
const button = (id, label, pic, style = 'blue') =>
  `<button class="${style}" id="${id}">${pic ? icon(pic) : ''}${label}</button>`

function popup(title, body, close = true) {
  modal.innerHTML = `<div class="popup">${close ? `<button class="tool close" aria-label="Закрыть">${icon('cross')}</button>` : ''}<h2 class="outline">${title}</h2>${body}</div>`
  if (close) $('.close').onclick = () => modal.close()
  modal.oncancel = (e) => {
    if (!close) e.preventDefault()
  }
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
const kindLabel = (kind, plural = false) =>
  `<span class="kind ${kind}">${icon(kinds[kind].icon)}${plural ? kinds[kind].name : kinds[kind].single}</span>`
function chooseMode() {
  popup(
    'Режим боя',
    `<div class="modeCards">${Object.entries(modes)
      .map(
        ([key, m]) =>
          `<button data-mode="${key}" aria-pressed="${mode === key}">
    <span class="modeArt">${img(m.art[0])}${img(m.art[1])}${icon(m.icon)}</span>
    <span class="ruleText"><small>${m.format} · ${m.duration ? m.duration + ' с' : '20 птиц'}</small><b>${m.name}</b>
    <span>${m.hint}</span></span>${mode === key ? icon('check') : ''}</button>`,
      )
      .join('')}</div>
    <p class="rules">В командных боях ты возвращаешься через 3 с. Когда время истечёт, победит стая с бо́льшим счётом.</p>`,
  )
  for (const el of modal.querySelectorAll('[data-mode]'))
    el.onclick = () => {
      mode = el.dataset.mode
      save('mode', mode)
      sound(700)
      modal.close()
      lobby()
    }
}
function help() {
  popup(
    'Как играть',
    `<div class="helptext">
    <h3>Шедевр · 20 птиц</h3>
    <p>Побеждает последняя птица на карте. Лети к каменному кругу в центре. За красной границей ты теряешь здоровье.</p>
    <h3>Битва стай и Захват круга</h3><p>Две стаи по 10 птиц, бой до 90 с. Синие метки — союзники. В «Битве стай» побеждает первая команда с 25 очками за выбитых врагов. В «Захвате круга» держите численный перевес в центре 30 секунд в сумме. После поражения возвращаешься в бой через 3 с.</p>
    <h3>Виды птиц</h3>${Object.values(kinds)
      .map((k) => `<p><b>${k.name}</b> · ${k.info}</p>`)
      .join('')}
    <h3>Путь к славе</h3><p>За победу ты получаешь 10 семечек. За 2–5-е место в «Шедевре» или ничью — 5. При поражении стаи получишь 2 семечка, если выбил соперника или провёл в круге 3 с. Открой «Путь к славе», чтобы забрать награды. Новые птицы появляются в бесплатных сундуках. Нажми «Уровень» для улучшения за монеты и очки силы. Прогресс сохраняется на этом устройстве.</p>
    <h3>Управление</h3>
    <p>На телефоне двигайся левым джойстиком. Проведи пальцем по небу, чтобы осмотреться. Зажми красную кнопку, чтобы стрелять по цели в жёлтой рамке. Для ручного прицеливания потяни кнопку в сторону. Камера при этом не поворачивается. Жёлтая кнопка включает способность.</p>
    <p>На компьютере двигайся на WASD. Стрелками поворачивай голову. Для прицельного огня зажми левую кнопку мыши и веди прицел, для автоатаки держи пробел. E или правая кнопка — способность.</p>
    <p><b>↑ Взлететь · ↓ Снизиться.</b> Нажми один раз, чтобы изменить высоту на одно деление. Удерживай стрелку для долгого подъёма или спуска. Отпусти, чтобы остаться на выбранной высоте. На компьютере используй F для подъёма и G для снижения.</p>
    <p>На уровне 0 птица ходит по земле. На воде водные птицы плывут, остальные зависают на уровне 1. Нажми M или коснись мини-карты, чтобы увидеть остров.</p>
    <h3>Усиления</h3><p>Золотые бонусы увеличивают урон, зелёные восстанавливают здоровье. Можно подобрать до пяти усилений по 5% за бой. Водные птицы начинают лечиться через 3 с без урона, остальные — через 4 с.</p>
    </div>${appVersion ? button('appVersion', 'Обновления · ' + appVersion, 'cube') : ''}${button('ok', 'Понятно', null, 'primary')}`,
  )
  $('#ok').onclick = () => modal.close()
}
$('#help').onclick = help
function remember(id) {
  if (!owned(progress, id)) return
  selected = id
  save('chosen', id)
  modal.close()
  sound(860)
  lobby()
}
function choose() {
  menu.innerHTML = `<section class="choose">
    <h1 class="title">Выбери первую птицу</h1>
    <div class="cards">${birds
      .slice(0, 3)
      .map(
        (b) => `
      <button class="card" data-p="${b.palette}" aria-pressed="${selected === b.id}" title="${b.info}">
        <span class="card-inner"><span class="rays"></span><span class="specks"></span>${sparkles}
          <span class="art">${img(b.id)}</span>${kindLabel(b.kind)}
          <span class="card-text"><span class="birdname">${b.name}</span>${ability(b)}</span>
        </span><span class="tick">${icon('check')}</span>
      </button>`,
      )
      .join('')}</div>
    ${button('choose', 'Выбрать', 'play', 'primary')}
  </section>`
  const cards = [...document.querySelectorAll('.card')]
  cards.forEach(
    (card, i) =>
      (card.onclick = () => {
        selected = i
        cards.forEach((c, j) => c.setAttribute('aria-pressed', j === i))
        sound(440 + i * 90)
      }),
  )
  $('#choose').onclick = () => remember(selected)
}
const resources = (coins, points) =>
  `<span class="stock">${coins ? icon('coin') + coins : ''} ${points ? icon('power') + points : ''}</span>`
const chest = (
  gold,
  silver = false,
) => `<svg class="chest ${silver ? 'silver' : ''}" viewBox="0 0 100 90" aria-hidden="true">
<g stroke="#122347" stroke-width="4" stroke-linejoin="round"><path fill="${gold ? '#db7423' : '#5633b4'}" d="M8 32q0-18 17-18h50q17 0 17 18v41q0 8-8 8H16q-8 0-8-8Z"/>
<path d="M6 38Q6 10 22 10h56q16 0 16 28v8H6Z" fill="${gold ? '#ffe947' : '#49c8fe'}"/>
<path fill="none" stroke="#fff9" d="M17 25q2-9 10-9h41"/>
<path fill="#ffc632" d="M20 10h10v70H18V28Zm50 0h10l2 18v52H70Z"/>
<path fill="#ffdc53" d="M6 36h88v12H6z"/>
<path fill="#ffea82" d="M35 32h30v20L50 64 35 52Z"/>
<path d="m50 41-4 9h8Z" fill="#17284b"/></g></svg>`

function collection() {
  popup(
    'Птицы · ' + progress.unlocked.length + ' / 30',
    `<div class="filters"><button data-filter="all" aria-pressed="true">Все</button>${Object.keys(kinds)
      .map((k) => `<button data-filter="${k}" aria-pressed="false">${kindLabel(k, true)}</button>`)
      .join('')}</div>
    <div class="collection">${birds
      .map((b) => {
        const open = owned(progress, b.id)
        return `<button class="mini ${open ? '' : 'locked'}" data-p="${b.palette}" data-id="${b.id}" data-kind="${b.kind}">
      ${img(b.id)}<b>${b.name}</b>${!open ? icon('lock') : b.id === selected ? icon('check') : ''}
      <small>${open ? 'Ур. ' + progress.levels[b.id] + (canUpgrade(progress, b.id) ? ' ↑' : '') : 'В сундуках'}</small>
    </button>`
      })
      .join('')}</div>`,
  )
  for (const filter of modal.querySelectorAll('[data-filter]'))
    filter.onclick = () => {
      for (const f of modal.querySelectorAll('[data-filter]'))
        f.setAttribute('aria-pressed', String(f === filter))
      for (const el of modal.querySelectorAll('.mini'))
        el.hidden = filter.dataset.filter !== 'all' && el.dataset.kind !== filter.dataset.filter
      modal.scrollTop = 0
    }
  for (const el of document.querySelectorAll('.mini')) el.onclick = () => detail(+el.dataset.id)
}
function detail(id) {
  const b = birds[id],
    open = owned(progress, id),
    lev = progress.levels[id],
    price = cost(lev)
  const stat = (n) => Math.round(n * powerScale(lev))
  const damage = Math.round(b.damage * powerScale(lev) * 10) / 10
  popup(
    b.name,
    `<div class="detail" data-p="${b.palette}">
      ${img(b.id)}<div><h3>${b.species} ${open ? '· Ур. ' + lev : ''}</h3>
      <p class="kindInfo">${kindLabel(b.kind)} ${kinds[b.kind].info}</p>
      <section class="basic"><b>${icon('target')} ${b.attack}</b><p>${b.description}</p></section>
      ${ability(b)}<p>${b.info} Перезарядка — ${b.cd} с.</p>
      <div class="stats"><span>${icon('heart')} ${stat(b.hp)}</span><span>${icon('target')} ${damage}</span><span>${icon('wind')} ${Math.round(flightSpeed(b))}</span></div></div></div>
      <button class="modelButton" id="detail3d">${icon('cube')} 3D-модель</button>
      ${
        open
          ? price
            ? `<div class="training">
        <p>Уровень ${lev + 1} · +${levelBonus}% к базовому здоровью и урону</p>
        <button id="upgrade" class="blue" ${canUpgrade(progress, id) ? '' : 'disabled'}>Улучшить ${resources(price.coins, price.points)}</button>
        <p>В наличии ${icon('coin')} ${progress.coins} &nbsp; ${icon('power')} ${progress.points}</p>
      </div>`
            : '<strong>Максимальный уровень</strong>'
          : '<p>Эта птица может выпасть из сундука на «Пути к славе».</p>'
      }
      <div class="actions">${button('back', 'Все птицы', 'back')}${open ? button('confirm', 'Выбрать', 'check', 'primary') : button('toPath', 'Путь к славе', 'cup', 'primary')}</div>`,
  )
  $('#detail3d').onclick = () => showcase(id, popup, remember, progress)
  $('#back').onclick = collection
  if ($('#confirm')) $('#confirm').onclick = () => remember(id)
  if ($('#toPath')) $('#toPath').onclick = path
  if ($('#upgrade'))
    $('#upgrade').onclick = () => {
      if (!upgrade(progress, id)) return
      persist()
      sound(940)
      lobby()
      detail(id)
    }
}
function path() {
  const next = rewardAt(progress.claimed),
    ready = progress.seeds >= next.goal
  const start = Math.max(0, progress.claimed - 2)
  const end = Math.max(start + 10, Math.min(start + 100, Math.floor(progress.seeds / winSeeds) + 3))
  const steps = Array.from({ length: end - start }, (_, i) => {
    const index = start + i,
      r = previewReward(progress, index),
      done = index < progress.claimed,
      current = index === progress.claimed
    return `<div class="milestone ${done ? 'done' : current ? 'current' : ''}">
    <strong>${icon('seed')} ${r.goal}</strong>
    ${r.box ? chest(r.gold, r.silver) : icon(r.icon)}
    <b>${r.name}</b>${resources(r.coins, r.points)}
    <small>${done ? 'Получено' : r.box && progress.unlocked.length < 30 ? (index === 0 ? 'Наземная · 100%' : r.gold ? 'Выбор вида · 100%' : r.chance + ' на птицу') : current ? 'Следующая награда' : ''}</small></div>`
  })
  popup(
    'Путь к славе',
    `<div class="pathInfo">${icon('seed')} ${progress.seeds} &nbsp;·&nbsp; За победу +${winSeeds} ${icon('seed')}</div>
    <div class="road">${steps.join('')}</div>
    <div class="pathNav">
    <button id="pathLeft" class="tool" aria-label="Назад">${icon('back')}</button>
    <button id="claim" class="primary" ${ready ? '' : 'disabled'}>${ready ? (next.box ? 'Открыть сундук' : 'Забрать') : 'Ещё ' + (next.goal - progress.seeds) + ' ' + icon('seed')}</button>
    <button id="pathRight" class="tool" aria-label="Дальше">${icon('back')}</button></div>
    <p class="rules">${progress.unlocked.length === 30 ? 'Коллекция собрана! Каждый сундук даёт дополнительно 30 монет и 10 очков силы. Они уже включены в награду.' : 'Первый сундук даёт наземную птицу. В золотом выбираешь вид. Обычный — 50%, серебряный — 65%. Если птица не выпала, получишь ещё 30 монет и 10 очков силы, а следующий сундук даст новую птицу. Повторов нет.'} Семечки сохраняются.</p>`,
  )
  const road = $('.road'),
    current = $('.milestone.current')
  road.scrollLeft = current.offsetLeft - 10
  $('#pathLeft').onclick = () => road.scrollBy({ left: -road.clientWidth * 0.8, behavior: 'smooth' })
  $('#pathRight').onclick = () => road.scrollBy({ left: road.clientWidth * 0.8, behavior: 'smooth' })
  const index = progress.claimed
  $('#claim').onclick = () => {
    if (!next.gold || !remaining(progress).length) return collect()
    popup(
      'Золотой сундук',
      `<p>Выбери вид. Откроется случайная птица этого вида без повторов.</p>
      <div class="pickKind">${Object.keys(kinds)
        .map((k) => {
          const pool = remaining(progress, k)
          return `<button data-gift="${k}" ${pool.length ? '' : 'disabled'}>${pool.length ? img(pool[0].id) : icon('check')}${kindLabel(k, true)}<small>${pool.length ? 'Осталось ' + pool.length : 'Все открыты'}</small></button>`
        })
        .join('')}</div>${button('toRoad', 'Назад', 'back')}`,
    )
    for (const el of modal.querySelectorAll('[data-gift]')) el.onclick = () => collect(el.dataset.gift)
    $('#toRoad').onclick = path
  }
  function collect(kind = null) {
    const r = claim(progress, index, Math.random, kind)
    if (!r) return
    persist()
    sound(980)
    lobby()
    const bird = birds[r.bird]
    popup(
      bird ? 'Новая птица!' : 'Награда получена',
      `<div class="prize">${bird ? img(bird.id) + '<h3>' + bird.name + '</h3>' + kindLabel(bird.kind) : r.box ? chest(r.gold, r.silver) : icon(r.icon)}
    ${resources(r.coins, r.points)}${r.bonus ? `<small>Бонус за сундук без птицы включён</small>` : ''}</div>
    <div class="actions">${button('roadBack', 'Путь к славе', 'cup')}${bird ? button('equip', 'Выбрать', 'check', 'primary') : button('earnOk', 'В лобби', 'check', 'primary')}</div>`,
    )
    $('#roadBack').onclick = path
    if (bird) $('#equip').onclick = () => remember(bird.id)
    else $('#earnOk').onclick = () => modal.close()
  }
}

function lobby() {
  header.hidden = false
  menu.hidden = false
  $('#battle').hidden = true
  if (!owned(progress, selected)) selected = 0
  const b = birds[selected],
    next = rewardAt(progress.claimed)
  const ready = progress.seeds >= next.goal
  const onPath = ready ? winSeeds : progress.seeds % winSeeds
  menu.innerHTML = `<section class="hangar" data-p="${b.palette}">
    <div class="balance">
      <button id="score">${icon('seed')} ${progress.seeds}</button>
      <button id="coins">${icon('coin')} ${progress.coins}</button>
      <button id="points">${icon('power')} ${progress.points}</button>
    </div>
    <nav class="leftRail">
      <button id="collection" class="navTile">
      <span class="trio">${img(0)}${img(2)}${img(1)}</span>
      <b class="outline">Птицы</b><small>${progress.unlocked.length} / 30</small></button>
      <button id="path" class="navTile ${ready ? 'ready' : ''}">
      ${icon('cup')}<b class="outline">Путь к славе</b>
      <span class="meter"><i style="width:${(100 * onPath) / winSeeds}%"></i><strong>${ready ? 'Забрать!' : progress.seeds + ' / ' + next.goal}</strong></span></button>
    </nav>
    <div class="spotlight">
      <div class="rankName">${titleFor(progress.seeds)} ${kindLabel(b.kind)}</div>
      <h1 class="title">${b.name}</h1>
      <div class="heroStand">
        <button class="tool" id="leftBird" aria-label="Предыдущая открытая птица">${icon('back')}</button>
        <button id="models" aria-label="Посмотреть 3D-модель">${img(selected)}<span>${icon('cube')} 3D-модель</span></button>
        <button class="tool" id="rightBird" aria-label="Следующая открытая птица">${icon('back')}</button>
      </div>
    </div>
    <aside class="rightRail">
      <button id="level" class="navTile">
      <span class="levelDisc">${progress.levels[selected]}</span><b>Уровень</b>
      <small>${progress.levels[selected] === 11 ? 'Максимум' : canUpgrade(progress, selected) ? 'Улучшить ↑' : 'Улучшения'}</small></button>
      ${button('online', 'С друзьями', 'people')}
    </aside>
    <div class="launch">
      <div class="arenaPick">
        <button class="modeName" id="mode" aria-label="Режим боя · ${modes[mode].name}"><small>${icon('tiles')} Режим</small><b>${modes[mode].name}</b></button>
        ${
          mode === 'royale'
            ? `
        <div class="places">${places.map((name, i) => `<button data-place="${i}" aria-pressed="${place === i}"><img src="${asset('art/p' + [0, 6, 2, 7][i] + '.webp')}" alt=""><b>${name}</b></button>`).join('')}</div>`
            : `<button id="briefing">${icon(modes[mode].icon)}<span><b>10 на 10 · 90 с</b><small>${mode === 'control' ? 'Удерживай круг 30 с' : 'Выбейте 25 соперников'}</small></span></button>`
        }
      </div>
      <button id="solo" class="primary">${icon('play')}<span>Играть<small>Бой с ботами</small></span></button>
    </div>
  </section>`
  $('#path').onclick = $('#score').onclick = path
  $('#points').onclick = $('#coins').onclick = $('#level').onclick = () => detail(selected)
  const scrollBird = (by) => {
    const ids = progress.unlocked
    remember(ids[(ids.indexOf(selected) + by + ids.length) % ids.length])
  }
  $('#leftBird').onclick = () => scrollBird(-1)
  $('#rightBird').onclick = () => scrollBird(1)
  $('#models').onclick = () => showcase(selected, popup, remember, progress)
  $('#collection').onclick = collection

  $('#mode').onclick = chooseMode
  if ($('#briefing')) $('#briefing').onclick = chooseMode
  $('#solo').onclick = () => {
    sound()
    battle()
  }
  $('#online').onclick = () => multiplayer()
  const locations = [...document.querySelectorAll('[data-place]')]
  locations.forEach(
    (el, i) =>
      (el.onclick = () => {
        place = i
        save('location', i)
        locations.forEach((c, j) => c.setAttribute('aria-pressed', j === i))
        sound(400 + i * 70)
      }),
  )
  if (invite) {
    const c = invite
    invite = null
    if (/^[A-Z0-9]{5}$/.test(c)) multiplayer(c)
  }
}
function multiplayer(prefill = '') {
  if (globalThis.birdArt || location.protocol === 'file:') {
    popup(
      'Игра с друзьями',
      `<p>В этом файле можно играть с ботами. Для игры с друзьями запустите сервер из полного проекта и откройте его адрес у всех игроков.</p><p><a href="https://github.com/poteha2015-glitch/Bird-game#readme" target="_blank" rel="noopener">Инструкция на GitHub</a></p>${button('ok', 'Понятно', null, 'primary')}`,
    )
    $('#ok').onclick = () => modal.close()
    return
  }
  popup(
    'С друзьями',
    `<b>${modes[mode].name} · ${modes[mode].format}</b><p>Создай комнату и отправь код друзьям. Свободные места займут боты.</p>
    ${appVersion ? '<label id="serverLabel">Общий HTTPS-сервер Bird Game<input id="roomServer" type="url" inputmode="url" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="https://…" required></label>' : ''}
    ${button('host', 'Создать комнату', 'people', 'primary')}
    <form class="join"><input id="code" placeholder="Код" aria-label="Код комнаты" maxlength="5" autocomplete="off" value="${typeof prefill === 'string' ? prefill : ''}">${button('join', 'Войти')}</form>
    <p class="network-note">Все игроки должны открыть игру на одном сервере.</p>`,
  )
  if (appVersion) {
    $('#roomServer').value = read('server') || ''
    $('#roomServer').oninput = () => $('#roomServer').setCustomValidity('')
  }
  $('#host').onclick = () => join('')
  $('.join').onsubmit = (e) => {
    e.preventDefault()
    const code = $('#code').value.trim().toUpperCase()
    if (!/^[A-Z0-9]{5}$/.test(code)) {
      $('#code').setCustomValidity('Введи 5 букв или цифр')
      $('#code').reportValidity()
      $('#code').oninput = () => $('#code').setCustomValidity('')
    } else join(code)
  }
}
function leave() {
  room?.close()
  room = null
  stopBattle()
  modal.close()
  lobby()
}
function join(code) {
  let endpoint
  if (appVersion) {
    const input = $('#roomServer')
    endpoint = roomEndpoint(input.value.trim())
    if (!endpoint) {
      input.setCustomValidity('Введи адрес общего сервера Bird Game, начиная с https://')
      input.reportValidity()
      return
    }
    save('server', new URL(input.value.trim()).origin)
  }
  popup('Подключение…', button('cancel', 'Отмена'), false)
  $('#cancel').onclick = leave
  room = connect(
    { code, bird: selected, place, mode, powerLevel: progress.levels[selected] },
    (msg) => {
      if (msg.type === 'lobby') waiting(msg)
      if (msg.type === 'start') {
        modal.close()
        battle(room, msg.id, modeKey(msg.mode))
      }
      if (msg.type === 'error') {
        leave()
        popup('Сеть', `<p id="reason"></p>${button('retry', 'Попробовать снова')}`)
        $('#reason').textContent = msg.reason
        $('#retry').onclick = () => multiplayer(code)
      }
    },
    endpoint,
  )
}
function waiting({ code, players, host, id, mode: key }) {
  const match = modeKey(key)
  if (!/^[A-Z0-9]{5}$/.test(code)) return
  popup(
    'Комната',
    `<b>${modes[match].name} · ${modes[match].format}</b>
    ${match === 'royale' ? '' : `<small>Твоя стая — ${teamNames[teamFor(id)]}</small>`}
    <small>Код для друзей</small>
    <button id="copy" aria-label="Скопировать код"><span>${code}</span> ${icon('copy')}</button>
    <small id="copyNote">Нажми на код, чтобы скопировать</small>
    <p>Игроки ${players.length} / ${limit} · Боты ${limit - players.length}</p>
    <div class="party">${players.map((p) => img(p.bird)).join('')}</div>
    ${host ? button('go', 'Начать бой', 'play', 'primary') : '<p>Хозяин комнаты скоро начнёт бой</p>'}
    ${button('leave', 'Выйти', 'back')}`,
    false,
  )
  $('#leave').onclick = leave
  if (host) $('#go').onclick = () => room.send({ type: 'go' })
  $('#copy').onclick = async () => {
    const note = $('#copyNote')
    try {
      await navigator.clipboard.writeText(code)
      note.textContent = 'Код скопирован!'
    } catch {
      const selection = getSelection()
      selection.selectAllChildren($('#copy span'))
      note.textContent = 'Зажми код и выбери «Скопировать»'
    }
  }
}

function battle(net = null, id = 0, matchMode = mode) {
  if (!owned(progress, selected)) return
  const settle = matchReward(progress)
  menu.hidden = true
  header.hidden = true
  $('#battle').hidden = false
  runBattle({
    selected,
    mode: matchMode,
    powerLevel: progress.levels[selected],
    place,
    net,
    id,
    sound,
    onPause(resume) {
      popup(
        net ? 'Бой идёт' : 'Пауза',
        `<b>${modes[matchMode].name}</b><p>${modes[matchMode].hint}</p>${button('resume', 'Продолжить', 'play', 'primary')}${button('leave', 'В меню', 'back')}`,
        false,
      )
      $('#resume').onclick = () => {
        modal.close()
        resume()
      }
      $('#leave').onclick = leave
    },
    onEnd(player, winner, spectate, match) {
      const team = !!match?.score
      const draw = team && match.teamWinner === -1
      const win = player.rank === 1
      const reward = settle(player, winner, match)
      if (reward) persist()
      sound(win ? 1000 : 225)
      popup(
        draw ? 'Ничья' : win ? 'Победа!' : team ? 'Поражение' : `Место №${player.rank}`,
        `
        <div class="result">${img(player.bird)}<p>${birds[player.bird].name} · Побеждено врагов — ${player.kills}</p>
        <p>${team ? `${modes[match.mode].name} · ${teamNames[player.team]} <br>${match.score[player.team]} : ${match.score[1 - player.team]}${match.mode === 'control' ? ' · В круге ' + Math.floor(player.zoneTime || 0) + ' с' : ''}` : win ? 'Твоя птица осталась последней на арене!' : winner ? 'Победитель — ' + birds[winner.bird].name : player.killer === -1 ? 'За границей зоны закончилось здоровье.' : 'Твой соперник — ' + birds[player.killer]?.name + '.'}</p></div>
        ${reward ? `<button class="primary" id="toPrize">+${reward} ${icon('seed')} · ${progress.seeds >= rewardAt(progress.claimed).goal ? 'Забрать награду' : 'Путь к славе'}</button>` : ''}
        ${!net ? button('again', 'Ещё бой', 'play', 'primary') : ''}
        ${spectate ? button('watch', 'Смотреть бой') : ''}
        ${button('leave', 'В меню', 'back')}`,
        false,
      )
      $('#leave').onclick = leave
      if ($('#toPrize'))
        $('#toPrize').onclick = () => {
          leave()
          path()
        }
      if ($('#again'))
        $('#again').onclick = () => {
          modal.close()
          stopBattle()
          battle()
        }
      if (spectate)
        $('#watch').onclick = () => {
          modal.close()
          spectate()
        }
    },
  })
}

if (read('chosen') === null) choose()
else lobby()
