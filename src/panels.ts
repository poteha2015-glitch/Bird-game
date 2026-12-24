import { birds, progression as cfg } from './game'
import { level, rankIndex, type Profile, type Change } from './net'
import { $, esc, icon, btn, toast, type Icon } from './ui'
import './panels.css'

const rankIcons: Icon[] = ['Egg', 'Feather', 'Bird', 'Star', 'Zap', 'Crown']
const rankColors = ['#60ebc6', '#91dcff', '#82a6ff', '#de96ff', '#ff9973', '#ffe077']
const colors = ['#ff7064', '#ffd15d', '#fe7996', '#7be4ff', '#ccbcff', '#69f2ce']
const portraits = ['/bird0.webp', '/bird1.webp', '/bird2.webp', '/bird3.webp', '/bird4.webp']
const birdImage = (i: number) => `<img alt="" src="${portraits[i]}" draggable="false">`
const badge = (i: number) =>
  `<span class="rank-medal" style="--metal:${rankColors[i]}">${icon(rankIcons[i])}</span>`
const coins = (n: number) => `<span class="gold">${icon('Coins')} ${n}</span>`
const meter = (value: number, max: number) =>
  `<div class="xp-bar"><b style="width:${Math.min(100, (100 * value) / max)}%"></b></div>`
const itemBadge = (i: number) =>
  `<span class="item-pic" style="color:${colors[i]}">${
    i % 3 === 0
      ? '<svg viewBox="0 0 32 32"><path fill="currentColor" d="M5 6q11-5 22 0v7q-11 5-22 0Z M15 17l-2 10H6l3-11Z M23 16l2 9-7 1-1-9Z"/></svg>'
      : icon(i % 3 === 1 ? 'Wind' : 'Feather')
  }</span>`

function profile(p: Profile, online: boolean) {
  const idx = rankIndex(p.rank)
  return `<div class="row keeper">
    ${badge(idx)}<div class="stack">
    <label for="player-name" class="muted">Имя в игре</label>
    <div class="row"><input id="player-name" maxlength="18" value="${esc(p.name)}" ${online ? '' : 'disabled'}>
    ${btn('p-name', icon('Check') + ' Сохранить', '', !online)}</div>
    <small>До 18 символов. Буквы, цифры, пробел, дефис и подчёркивание.</small>
    </div>
  </div>
  <div class="keeper-stats">
    ${btn('page:ranks', badge(idx) + `<span>${cfg.ranks[idx]}<small>Ранг · ${p.rank}</small></span>`)}
    ${btn('page:fame', icon('Trophy') + `<span>${p.fame}<small>Слава</small></span>`)}
    ${btn('page:inventory', icon('Bird') + `<span>${p.birds.length} / ${birds.length}<small>Птицы</small></span>`)}
  </div><p>Завершено сетевых матчей — ${p.games}. Профиль привязан к этому браузеру и серверу.</p>`
}

function ranks(p: Profile) {
  const index = rankIndex(p.rank)
  const next = cfg.thresholds[index + 1]
  return `<div class="tile row rank-head">
    ${badge(index)}<div class="stack">
      <h2>${cfg.ranks[index]}</h2>
      <div class="spread"><strong class="gold">${p.rank} очк.</strong>
      <span>${next ? 'До следующего ранга ещё ' + (next - p.rank) : 'Высший ранг'}</span></div>
      ${next ? meter(p.rank - cfg.thresholds[index], next - cfg.thresholds[index]) : meter(1, 1)}
    </div>
  </div>
  <div class="rank-list">${cfg.ranks
    .map(
      (rank, i) => `<div class="${i === index ? 'chosen' : ''}">
    ${badge(i)}<strong>${rank}</strong><small>${cfg.thresholds[i]} очк.</small>
    </div>`,
    )
    .join('')}</div>
  <div class="center">
    <span class="mint">Победа +${cfg.win}</span> <span>Ничья +${cfg.draw}</span>
    <span style="color:#ffaaa2">Поражение −${Math.abs(cfg.loss)}</span>
  </div>
  <p>Очки меняются только в завершённых сетевых матчах. Они не опускаются ниже нуля. В тренировке ранг сохраняется.</p>`
}

function gifts(p: Profile) {
  const full = p.birds.length === birds.length
  const chance = full ? 0 : Math.round(100 * cfg.birdChance)
  const next = 1 + cfg.giftEvery * Math.ceil(p.games / cfg.giftEvery)
  const remaining = next - p.games
  return `<div class="tile row gift-head">
    ${icon('Gift')}
    <div class="stack">
      <h2>Подарок за участие</h2>
      <span>${remaining === 1 ? 'После следующего сетевого матча' : 'До посылки осталось матчей — ' + remaining}</span>
      ${meter(p.games ? cfg.giftEvery - remaining : 0, p.games ? cfg.giftEvery : 1)}
    </div>
  </div>
  <p>Первая посылка приходит после первого сетевого матча. Следующие приходят через каждые ${cfg.giftEvery} матча. Подарки зачисляются автоматически.</p>
  <div class="parcel-options">
    <div class="tile spread">${coins(cfg.giftCoins)} <strong>${100 - chance}%</strong></div>
    <div class="tile spread"><span>${icon('Bird')} ${full ? 'Все птицы собраны' : 'Новая птица'}</span> <strong>${chance}%</strong></div>
  </div>
  <div class="spread"><h3>Посылки · ${p.gifts.length}</h3>${btn('page:items', 'Украшения ' + icon('ChevronRight'))}</div>
  ${
    p.gifts.length
      ? `<div class="parcel-list">${[...p.gifts]
          .reverse()
          .map(
            (g) => `
    <div class="spread tile"><span>Матч №${g.game}</span>${g.bird !== undefined ? `<span class="row">${birdImage(g.bird)} ${birds[g.bird].name}</span>` : coins(g.coins ?? 0)}</div>`,
          )
          .join('')}</div>`
      : '<p>Здесь появятся находки твоей птицы.</p>'
  }`
}

function claim(p: Profile, threshold: number, online: boolean) {
  const full = p.birds.length === birds.length
  if (full && p.items.length === cfg.items.length)
    return btn('p-all:' + threshold, 'Получить ' + coins(cfg.giftCoins), '', !online)
  const choices = (full ? cfg.items : birds)
    .map((obj, i) => {
      if ((full ? p.items : p.birds).includes(i)) return ''
      return btn(
        `p-${full ? 'decor' : 'bird'}:${threshold}:${i}`,
        (full ? itemBadge(i) : birdImage(i)) + obj.name,
        '',
        !online,
      )
    })
    .join('')
  return `<div class="award-pick">${choices}</div>`
}

function fame(p: Profile, online: boolean) {
  const milestones = cfg.items
    .map((item, i) => ({ n: item.fame, i }))
    .filter((m) => m.n > 0)
    .concat(cfg.choices.map((n) => ({ n, i: -1 })))
    .sort((a, b) => a.n - b.n)
  const next = milestones.find((m) => m.n > p.fame)
  return `<div class="tile stack">
    <div class="spread"><h2 class="gold">${icon('Trophy')} ${p.fame}</h2>
    <span>${next ? 'До награды ещё ' + (next.n - p.fame) : 'Все этапы пройдены'}</span></div>
    ${meter(p.fame, next?.n ?? p.fame)}
    <small>+${cfg.fame} за сетевой матч и ещё ${cfg.winFame} за победу. Слава остаётся с тобой.</small>
  </div>
  <div class="bough">${milestones
    .map(({ n, i }) => {
      const ready = n <= p.fame
      const received = i < 0 ? p.claimed.includes(n) : p.items.includes(i)
      const title =
        i >= 0
          ? cfg.items[i].name
          : received
            ? 'Выбор сделан'
            : p.birds.length < birds.length
              ? 'Птица на выбор'
              : p.items.length < cfg.items.length
                ? 'Украшение на выбор'
                : 'Монеты'
      return `<div class="twig ${ready ? 'grown' : ''}">
      <div class="tile ${n === next?.n ? 'chosen' : ''}">
        <div class="row">
          ${i >= 0 ? itemBadge(i) : icon('Gift')}
          <span>${title}</span>
          <strong>${received ? icon('Check') : ''} ${n} ${icon('Trophy')}</strong>
        </div>
        ${ready && !received && i < 0 ? claim(p, n, online) : ''}
      </div>
    </div>`
    })
    .join('')}</div>
  ${btn('page:inventory', icon('Feather') + ' Инвентарь')}`
}

function items(p: Profile, online: boolean) {
  return `<div class="spread"><h2>${coins(p.coins)}</h2>${btn('page:inventory', 'Птицы ' + icon('Bird'))}</div>
  <p>Можно надеть один шарф, выбрать расцветку и след. Украшения подходят всем птицам.</p>
  <div class="closet">${cfg.items
    .map((item, i) => {
      const has = p.items.includes(i)
      const active = p.equipped.includes(i)
      return `<div class="tile stack ${active ? 'chosen' : ''}">
      <div class="row">${itemBadge(i)}${item.name}</div>
      ${btn('p-' + (has ? 'equip' : 'buy') + ':' + i, active ? icon('Check') + ' Снять' : has ? 'Надеть' : 'Купить за ' + coins(item.price), '', !online || (!has && item.price > p.coins))}
      ${item.fame && !has ? `<small>Также за ${item.fame} славы</small>` : ''}
    </div>`
    })
    .join('')}</div>
  ${btn('page:fame', icon('Trophy') + ' Путь славы')}`
}

let preview: number | undefined
function inventory(p: Profile, online: boolean) {
  const i = preview ?? p.bird
  const active = i === p.bird
  const owned = p.birds.includes(i)
  const xp = p.xp[i],
    lvl = level(xp)
  const bird = birds[i]
  return `<div class="spread">
    <span>Собрано ${p.birds.length} из ${birds.length}</span>${btn('page:items', icon('Sparkles') + ' Украшения')}
  </div>
  <div class="gallery">
    ${birds.map((bird, j) => btn('p-preview:' + j, `${birdImage(j)}<span>${bird.name}</span>${p.bird === j ? icon('Check') : !p.birds.includes(j) ? icon('Lock') : ''}`, j === i ? 'chosen' : '')).join('')}
  </div>
  <div class="tile study">
    <div class="stack">
      <h2>${bird.name}</h2><p>${bird.info}</p>
      <div class="row"><span class="mint">${icon('Wind')} ${bird.speed} м/с</span>
      <span class="muted">Пике · ${bird.dive} м/с</span></div>
      ${
        !owned
          ? btn('page:fame', icon('Lock') + ' Путь славы')
          : active
            ? `<strong class="mint">${icon('Check')} Выбрано</strong>`
            : btn('p-select:' + i, 'Выбрать', 'primary', !online)
      }
    </div>${birdImage(i)}
  </div>
  ${
    owned
      ? `
    <div class="spread"><strong>Уровень ${lvl}</strong><span class="gold">${lvl === cfg.maxLevel ? 'Особое оперение открыто' : (xp % cfg.xpStep) + ' / ' + cfg.xpStep + ' опыта'}</span></div>
    ${meter(lvl === cfg.maxLevel ? cfg.xpStep : xp % cfg.xpStep, cfg.xpStep)}
    ${
      active
        ? cfg.perkLevels
            .map((n, j) => {
              const locked = lvl < n
              return `<div class="choices">
        <span>${locked ? icon('Lock') : icon('Feather')} Ур. ${n}</span>
        ${['brake', 'lift'].map((perk, k) => btn(`p-perk:${j}:${perk}`, k ? 'Взлёт' : 'Торможение', p.perks[i][j] === perk ? 'chosen' : '', !online || locked)).join('')}
      </div>`
            })
            .join('')
        : ''
    }
    <small>Каждое улучшение ускоряет выбранное действие на ${(cfg.perkBonus * 100).toLocaleString('ru-RU')}%. На ${cfg.maxLevel}-м уровне откроется особое оперение.</small>
  `
      : '<p>Птицу можно выбрать на Пути славы или получить в подарок за сетевые матчи.</p>'
  }`
}

const views: Record<string, [string, (p: Profile, online: boolean) => string]> = {
  ranks: ['Ранги', ranks],
  profile: ['Профиль', profile],
  fame: ['Путь славы', fame],
  gifts: ['Кейсы', gifts],
  inventory: ['Инвентарь', inventory],
  items: ['Украшения', items],
}

export function panel(page: string, p: Profile, connected: boolean) {
  const [title, render] = views[page]
  const html = `<div class="stack collection">${connected ? '' : '<p class="gold">Нет соединения. Изменения будут доступны после подключения.</p>'}${render(p, connected)}</div>`
  preview = undefined
  return { title, html }
}

export function act(
  action: string,
  p: Profile,
  send: (change: Change) => void,
  open: (page: string) => void,
) {
  const [kind, a, b] = action.split(':')
  switch (kind) {
    case 'p-name': {
      const name = ($('player-name') as HTMLInputElement).value.trim()
      if (!/^[\p{L}\p{M}\p{N} _-]{1,18}$/u.test(name))
        return toast('Используй до 18 букв, цифр, пробелов, дефисов и подчёркиваний')
      if (name !== p.name) send({ name })
      else toast('Имя сохранено')
      break
    }
    case 'p-preview':
      preview = Number(a)
      open('inventory')
      break
    case 'p-select':
      send({ bird: Number(a) })
      break
    case 'p-perk':
      send({ perk: b === 'lift' ? 'lift' : 'brake', slot: a === '1' ? 1 : 0 })
      break
    case 'p-buy':
      send({ buy: Number(a) })
      break
    case 'p-equip':
      send({ equip: Number(a) })
      break
    case 'p-bird':
      send({ claim: Number(a), bird: Number(b) })
      break
    case 'p-decor':
      send({ claim: Number(a), item: Number(b) })
      break
    case 'p-all':
      send({ claim: Number(a) })
      break
  }
}
