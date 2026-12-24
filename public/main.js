import { birds, places, limit } from './birds.js'
import { asset } from './asset.js'
import { icon } from './icons.js'
import { runBattle, stopBattle, beep } from './play.js'
import { connect } from './network.js'
const $ = (q) => document.querySelector(q)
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
let selected = Number(read('chosen') ?? 1),
  place = Number(read('location') ?? 0)
if (!birds[selected]) selected = 1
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
function help() {
  popup(
    'Как играть',
    `<div class="helptext">
    <h3>Шедевр · 20 птиц</h3>
    <p>Побеждает последняя птица на карте. Лети к каменному кругу в центре. За красной границей ты теряешь здоровье.</p>
    <h3>Управление</h3>
    <p>На телефоне двигайся левым джойстиком. Проведи пальцем по небу, чтобы осмотреться. Удерживай красную кнопку для автоатаки или тяни её для прицеливания. Жёлтая кнопка включает способность.</p>
    <p>На компьютере двигайся на WASD. Стрелками поворачивай голову. Для прицельного огня зажми левую кнопку мыши и веди прицел, для автоатаки держи пробел. E или правая кнопка — способность.</p>
    <p>F или кнопка «Выше» меняет высоту. Нажми M или коснись мини-карты, чтобы увидеть остров.</p>
    <h3>Усиления</h3><p>Золотые бонусы увеличивают урон, зелёные восстанавливают здоровье. Уйди из-под огня на 4 секунды, чтобы начать лечиться.</p>
    </div>${button('ok', 'Понятно', null, 'primary')}`,
  )
  $('#ok').onclick = () => modal.close()
}
$('#help').onclick = help
function remember(id) {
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
          <span class="art">${img(b.id)}</span>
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
function collection() {
  popup(
    'Выбери птицу',
    `<div class="collection">${birds
      .map(
        (b) => `
    <button class="mini" data-p="${b.palette}" data-id="${b.id}">
      ${img(b.id)}<b>${b.name}</b>${b.id === selected ? icon('check') : ''}
    </button>`,
      )
      .join('')}</div>`,
  )
  document.querySelectorAll('.mini').forEach(
    (el) =>
      (el.onclick = () => {
        const b = birds[+el.dataset.id]
        sound()
        popup(
          b.name,
          `<div class="detail" data-p="${b.palette}">
      ${img(b.id)}<div><h3>${b.species}</h3><section class="basic"><b>${icon('target')} ${b.attack}</b><p>${b.description}</p></section>
      ${ability(b)}<p>${b.info} Перезарядка — ${b.cd} с.</p>
      <div class="stats"><span>${icon('heart')} ${b.hp}</span><span>${icon('target')} ${b.damage}</span><span>${icon('wind')} ${b.speed}</span></div></div></div>
      <div class="actions">${button('back', 'Все птицы', 'back')}${button('confirm', 'Выбрать', 'check', 'primary')}</div>`,
        )
        $('#back').onclick = collection
        $('#confirm').onclick = () => remember(b.id)
      }),
  )
}

function lobby() {
  header.hidden = false
  menu.hidden = false
  $('#battle').hidden = true
  const b = birds[selected]
  menu.innerHTML = `<section class="lobby">
    <div class="hero" data-p="${b.palette}">
      <div class="heroArt">${img(selected)}</div>
      <div><h1 class="title">${b.name}</h1>
      ${button('collection', 'Все птицы · 30', 'tiles')}</div>
    </div>
    <div class="panel">
      <h2 class="outline">Шедевр</h2>
      <div class="subtitle">${icon('people')} До 20 игроков · На выживание</div>
      <div class="abilityBox"><div class="basic"><b>${icon('target')} ${b.attack}</b><p>${b.description}</p></div><div>${ability(b)}<p>${b.info}</p></div></div>
      <div class="location-title">Стартовая локация</div>
      <div class="places">${places.map((name, i) => `<button data-place="${i}" aria-pressed="${place === i}"><img src="${asset('art/p' + [0, 6, 2, 7][i] + '.webp')}" alt=""><b>${name}</b></button>`).join('')}</div>
      ${button('solo', 'Бой с ботами', 'play', 'primary')}
      ${button('online', 'С друзьями', 'people')}
    </div>
  </section>`
  $('#collection').onclick = collection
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
    `<p>Создай комнату и отправь код друзьям. Свободные места займут боты.</p>
    ${button('host', 'Создать комнату', 'people', 'primary')}
    <form class="join"><input id="code" placeholder="Код" aria-label="Код комнаты" maxlength="5" autocomplete="off" value="${typeof prefill === 'string' ? prefill : ''}">${button('join', 'Войти')}</form>
    <p class="network-note">Все игроки должны открыть игру на одном сервере.</p>`,
  )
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
  popup('Подключение…', button('cancel', 'Отмена'), false)
  $('#cancel').onclick = leave
  room = connect({ code, bird: selected, place }, (msg) => {
    if (msg.type === 'lobby') waiting(msg)
    if (msg.type === 'start') {
      modal.close()
      battle(room, msg.id)
    }
    if (msg.type === 'error') {
      leave()
      popup('Сеть', `<p id="reason"></p>${button('retry', 'Попробовать снова')}`)
      $('#reason').textContent = msg.reason
      $('#retry').onclick = () => multiplayer(code)
    }
  })
}
function waiting({ code, players, host }) {
  if (!/^[A-Z0-9]{5}$/.test(code)) return
  popup(
    'Комната',
    `<small>Код для друзей</small>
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

function battle(net = null, id = 0) {
  menu.hidden = true
  header.hidden = true
  $('#battle').hidden = false
  runBattle({
    selected,
    place,
    net,
    id,
    sound,
    onPause(resume) {
      popup(
        net ? 'Бой идёт' : 'Пауза',
        `${button('resume', 'Продолжить', 'play', 'primary')}${button('leave', 'В меню', 'back')}`,
        false,
      )
      $('#resume').onclick = () => {
        modal.close()
        resume()
      }
      $('#leave').onclick = leave
    },
    onEnd(player, winner, spectate) {
      const win = player.rank === 1
      sound(win ? 1000 : 225)
      popup(
        win ? 'Победа!' : `Место №${player.rank}`,
        `
        <div class="result">${img(player.bird)}<p>${birds[player.bird].name} · Побеждено врагов — ${player.kills}</p>
        <p>${win ? 'Твоя птица осталась последней на арене!' : winner ? 'Победитель — ' + birds[winner.bird].name : player.killer === -1 ? 'За границей зоны закончилось здоровье.' : 'Твой соперник — ' + birds[player.killer]?.name + '.'}</p></div>
        ${!net ? button('again', 'Ещё бой', 'play', 'primary') : ''}
        ${spectate ? button('watch', 'Смотреть бой') : ''}
        ${button('leave', 'В меню', 'back')}`,
        false,
      )
      $('#leave').onclick = leave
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
