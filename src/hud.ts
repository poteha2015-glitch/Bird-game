import { type Player, type Match, maps, modeNames, rules } from './game'
import type { Delta } from './net'
import { $, esc, icon, btn, toast, touch } from './ui'
import { impact } from './render'
import { play } from './sound'
import { input } from './controls'
const time = (n: number) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
const team = ['Солнце', 'Луна']
let last = -1
const announcements: Record<string, string> = {
  catch: 'Спасение на лету!',
  return: 'Яйцо возвращено',
  score: 'Доставка! +1',
  gold: 'Золотое яйцо в центре!',
  minute: 'Осталась минута',
  kill: 'Соперник сбит',
  respawn: 'Защита на 2 секунды',
  steal: 'Яйцо в лапках! Лети домой',
  pickup: 'Яйцо в лапках!',
  tag: 'Передача!',
  found: 'Нашли!',
}
export function initHud(stage: number) {
  last = -1
  $('hud').innerHTML =
    '<div id="board"></div>' +
    btn('pause', icon('Ellipsis'), 'square menu') +
    '<div id="reticle"></div><div id="caption"></div><div id="bars"><div id="hp"></div><div id="dash"></div></div><div id="tips"></div>' +
    (stage >= 0 ? btn('skip', 'Пропустить', 'chip skip') : '')
}
function html(id: string, s: string) {
  const e = $(id)
  if (e.dataset.html !== s) {
    e.innerHTML = s
    e.dataset.html = s
  }
}
function events(m: Match, p: Player) {
  for (const e of m.events) {
    if (e.time <= last) continue
    if (e.type === 'hit' && e.pos) {
      const victim = m.players.find((q) => q.id === e.other)
      impact(e.pos, victim?.team ?? 0, e.other === p.id)
    }
    if (e.type === 'respawn' && e.id === p.id) {
      input.yaw = p.yaw
      input.pitch = 0
    }
    if (e.id === p.id || ['gold', 'minute', 'score'].includes(e.type) || e.other === p.id) {
      play(e.type)
      if (announcements[e.type] && e.other !== p.id && (e.type !== 'score' || e.id === p.id))
        toast(announcements[e.type])
    }
    if (e.type === 'steal' && Math.floor(e.home! / 2) === p.team)
      toast('Кража! ' + (e.home! % 2 ? 'Правый' : 'Левый') + ' фланг')
  }
  last = m.time
}
export function hud(m: Match, p: Player, count: number, stage: number) {
  events(m, p)
  const eggs = m.mode === 'eggs',
    hide = m.mode === 'hide',
    you = m.it === p.id,
    waiting = hide && m.time < rules.hideTime
  const score =
    '<span class="gold">' +
    icon('Sun') +
    ' ' +
    m.score[0] +
    '</span><span class="clock">' +
    time(Math.ceil(m.left)) +
    '</span><span class="blue">' +
    m.score[1] +
    ' ' +
    icon('Moon') +
    '</span>'
  const role = eggs
    ? p.egg !== null
      ? 'В своё гнездо'
      : m.gold
        ? 'К золотому яйцу'
        : team[p.team]
    : hide
      ? p.found
        ? 'Наблюдение'
        : you
          ? 'Искатель'
          : p.sitting
            ? 'В укрытии'
            : waiting
              ? 'Прячься!'
              : 'Не попадись'
      : you
        ? 'Догоняй!'
        : 'Улетай!'
  const title = stage >= 0 ? 'Тренировочный полёт' : eggs ? team[p.team] + ' • Доставь 6 яиц' : role
  const hint = eggs
    ? 'Пролети сквозь обод соперника и вернись домой'
    : hide
      ? you
        ? 'Отметь всех с расстояния до 3 м'
        : 'Сядь на ветку или крышу'
      : you
        ? 'Коснись другой птицы'
        : 'Избегай птицы с молнией'
  html(
    'board',
    '<div class="status">' +
      (stage >= 0
        ? 'Кольца · ' + stage + ' / 3'
        : eggs
          ? score
          : icon(hide ? 'Eye' : 'Zap') +
            ' ' +
            role +
            ' · ' +
            time(Math.ceil(waiting ? rules.hideTime - m.time : m.left))) +
      '</div>' +
      (eggs && stage < 0
        ? '<div class="role ' + (p.team ? 'blue' : 'gold') + '">' + role + '</div>'
        : ''),
  )
  $('touch').hidden = !touch || count > 0 || !!p.respawn || p.found
  $('tags').hidden = count > 0
  $('reticle').hidden = hide || !!count || !!p.respawn
  const shutter = waiting && you
  $('caption').classList.toggle('shutters', shutter)
  let caption = ''
  if (count > 0)
    caption =
      '<small>' +
      maps[m.map] +
      '</small><h2>' +
      title +
      '</h2>' +
      hint +
      '<b>' +
      Math.ceil(count) +
      '</b>'
  else if (shutter)
    caption =
      icon('Eye') + '<h2>Ставни откроются через ' + Math.ceil(rules.hideTime - m.time) + ' с</h2>'
  else if (p.respawn) caption = '<h2>Возрождение через ' + Math.ceil(p.respawn) + ' с</h2>'
  else if (p.found) caption = 'Ты найден • Камера искателя'
  html('caption', caption ? '<div>' + caption + '</div>' : '')
  const speed = Math.round(Math.hypot(p.vel.x, p.vel.y, p.vel.z))
  html(
    'hp',
    (eggs
      ? icon('Heart') + ' ' + p.hp + ' <div class="meter"><div style="width:' + p.hp + '%"></div></div>'
      : '') +
      speed +
      ' м/с' +
      (p.shield > 0 ? ' ' + icon('Shield') : ''),
  )
  const ready = (n: number) => (n > 0 ? n.toFixed(1) : 'Готов')
  const action = eggs ? ready(p.attackCD) : hide ? (you ? 'Найти' : p.sitting ? 'Взлёт' : 'Сесть') : ''
  $('dash').hidden = touch
  if (!touch)
    html(
      'dash',
      icon('Wind') +
        ' <kbd>Shift</kbd> ' +
        ready(p.dashCD) +
        (action ? '　' + icon(eggs ? 'Swords' : 'Feather') + ' <kbd>ЛКМ</kbd> ' + action : ''),
    )
  else {
    const a = $('actions').querySelectorAll('button')
    a[2].querySelector('span')!.textContent = p.dashCD > 0 ? ready(p.dashCD) : ''
    a[3].hidden = !action
    a[3].querySelector('span')!.textContent = action === 'Готов' ? '' : action
  }
  html(
    'tips',
    stage >= 0
      ? touch
        ? 'Стик слева • Обзор справа • Пролети сквозь кольца'
        : 'Мышь — курс • W — разгон • Пробел — вверх • Пролети сквозь кольца'
      : !touch && m.time < 10
        ? 'W / S　Скорость　·　A / D　Вбок　·　Пробел　Вверх　·　C　Пике'
        : '',
  )
}
const signed = (a: number) => (a > 0 ? '+' : '') + a
export function results(m: Match, p: Player, d?: Delta) {
  const title = m.aborted
    ? 'Матч прерван'
    : !m.winners.length
      ? 'Ничья'
      : m.winners.includes(p.id)
        ? 'Победа!'
        : 'Поражение'
  const list = m.players
    .map((q) => {
      const s = q.stats
      const cells =
        m.mode === 'eggs'
          ? [s.steals, s.saves, s.returns, s.deliveries, s.hits]
          : m.mode === 'tag'
            ? [s.tags, s.itTime.toFixed(1) + ' с']
            : [q.id === m.it ? 'Искатель' : q.found ? 'Найден' : 'Скрыт', s.found]
      return (
        '<tr class="' +
        (q === p ? 'gold' : '') +
        '"><td>' +
        (m.mode === 'eggs' ? icon(q.team ? 'Moon' : 'Sun') : '') +
        ' ' +
        esc(q.name) +
        (q.bot ? ' • бот' : '') +
        '</td>' +
        cells.map((n) => '<td>' + n + '</td>').join('') +
        '</tr>'
      )
    })
    .join('')
  const cols =
    m.mode === 'eggs'
      ? ['Кражи', 'Спасения', 'Возвраты', 'Доставки', 'Удары']
      : m.mode === 'tag'
        ? ['Передачи', 'Водил']
        : ['Статус', 'Нашёл']
  return {
    title,
    html:
      '<div class="stack"><h2 class="gold">' +
      modeNames[m.mode] +
      (m.mode === 'eggs' ? '　' + m.score.join(' : ') : '') +
      '</h2><div class="scroll"><table><thead><tr><th>Пилот</th>' +
      cols.map((s) => '<th>' + s + '</th>').join('') +
      '</tr></thead><tbody>' +
      list +
      '</tbody></table></div>' +
      (d && !m.aborted
        ? '<div class="tile">Опыт птицы　' +
          signed(d.xp) +
          ' · за матч и полезные действия<br>Слава　' +
          signed(d.fame) +
          ' · за участие и победу<br>Ранг　' +
          signed(d.rank) +
          ' · за исход матча' +
          (d.gift ? '<p class="gold">Получена посылка! Загляни в «Кейсы».</p>' : '') +
          '</div>'
        : '<p>' +
          (m.aborted ? 'Не хватает игроков' : 'Тренировка с ботами') +
          ' • Прогресс и ранг без изменений</p>') +
      '<div class="center">' +
      btn('again', icon('RotateCcw') + 'Ещё раунд', 'primary') +
      btn('exit', 'В лобби') +
      '</div></div>',
  }
}
