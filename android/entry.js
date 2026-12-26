import '../public/main.js'
import { checkRelease } from './updates.js'
const $ = (q) => document.querySelector(q)
const version = $('meta[name=bird-android]').content
$('#startup').remove()

window.birdBack = () => {
  if ($('#versions').open) {
    $('#versions').close()
    return true
  }
  const dialog = $('#modal')
  if (dialog.open) {
    const action = dialog.querySelector('.close, #resume, #cancel, #leave')
    if (action) action.click()
    else dialog.close()
    return true
  }
  if (!$('#battle').hidden) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    return true
  }
  return false
}

let pending, offer
const manual = $('#checkVersion')
const note = $('#versionNote')
const info = $('#versions')
const badge = $('#newVersion')
function show() {
  if (!$('#modal').open && !info.open) info.showModal()
}
async function check() {
  if (pending) return
  pending = true
  manual.disabled = true
  note.textContent = 'Проверяем обновления…'
  try {
    offer = await checkRelease(version)
    if (offer) {
      note.textContent =
        'Вышла версия ' +
        offer.version +
        '. Скачай APK и подтверди обновление в Android. Установленную игру удалять не нужно.'
      $('#downloadApk').href = offer.url
      $('#downloadApk').hidden = false
      badge.hidden = false
    } else {
      note.textContent = 'Новых версий пока нет.'
    }
  } catch {
    note.textContent = 'Не удалось проверить обновления. Игра с ботами доступна без интернета.'
  } finally {
    pending = false
    manual.disabled = false
  }
}
$('#closeVersion').onclick = () => info.close()
badge.onclick = show
manual.onclick = check
document.addEventListener('click', (e) => {
  if (e.target.closest('#appVersion')) {
    $('#modal').close()
    show()
  }
})
// A lobby badge keeps prompts out of active matches.
check()
