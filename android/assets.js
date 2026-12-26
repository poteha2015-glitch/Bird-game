import { build } from 'esbuild'
import { cpSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { versionCode } from './updates.js'

const [directory, version] = process.argv.slice(2)
if (!versionCode(version)) throw new Error('Use a release version like 1.0.0')
mkdirSync(directory, { recursive: true })
const read = (path) => readFileSync(path, 'utf8')
const html = read('public/index.html')
  .replace(
    '<title>',
    `<meta name="bird-android" content="${version}">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src wss: https://api.github.com; base-uri 'none'; form-action 'none'">
  <title>`,
  )
  .replace(
    '<body>',
    `<body><div id="startup"><h1>Bird Game</h1><p>Загрузка игры…</p>
  <p>Если игра не запустилась, обнови Android System WebView или Chrome.</p></div>`,
  )
  .replace('<div class="tools">', `<button id="newVersion" hidden>Обновить</button><div class="tools">`)
  .replace(
    /<script type="importmap">.*?<\/script>/,
    `<dialog id="versions">
    <div class="popup">
      <button id="closeVersion" class="tool close" aria-label="Закрыть">×</button>
      <h2 class="outline">Bird Game</h2>
      <b>Версия ${version}</b>
      <p id="versionNote"></p>
      <a class="primary" id="downloadApk" hidden>Скачать APK</a>
      <button id="checkVersion" class="blue">Проверить обновления</button>
    </div>
  </dialog>`,
  )
  .replace('<script type="module" src="main.js"></script>', '<script src="game.js"></script>')
if (!html.includes('src="game.js"') || !html.includes('id="versions"'))
  throw new Error('Check the game template')
writeFileSync(directory + '/index.html', html)
writeFileSync(directory + '/style.css', read('public/style.css') + '\n' + read('android/phone.css'))
for (const folder of ['art', 'fonts'])
  cpSync('public/' + folder, directory + '/' + folder, { recursive: true })
copyFileSync('node_modules/three/LICENSE', directory + '/three-LICENSE.txt')
await build({
  entryPoints: ['android/entry.js'],
  bundle: true,
  format: 'iife',
  target: 'chrome99',
  charset: 'utf8',
  outfile: directory + '/game.js',
  minify: true,
})
console.log(versionCode(version))
