// Bundle the local bot training into one portable file, with the same simulation
// as the network build. Vite emits a single entry and one stylesheet.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const data = (path, type) => 'data:' + type + ';base64,' + readFileSync('dist' + path).toString('base64')
const source = readFileSync('dist/index.html', 'utf8')
const modulePath = source.match(/<script [^>]*src="([^"]+)"/)[1]
const cssPath = source.match(/<link rel="stylesheet" [^>]*href="([^"]+)"/)[1]
const js = readFileSync('dist' + modulePath, 'utf8')
  .replace(/\/bird\d+\.webp/g, (path) => data(path, 'image/webp'))
  .replace(/<\/script/gi, '<\\/script')
const css = readFileSync('dist' + cssPath, 'utf8').replace(/\/assets\/[\w.-]+\.woff2?/g, (path) =>
  data(path, 'font/' + path.split('.').pop()),
)
const html = source
  .replace(
    '</body>',
    () =>
      '<template id="third-party">' +
      readFileSync('public/THIRD_PARTY.txt', 'utf8').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
  .replace('<html ', '<html data-offline ')
  .replace('/mark.svg', data('/mark.svg', 'image/svg+xml'))
  .replace(/<script type="module"[^>]+><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
mkdirSync('offline', { recursive: true })
writeFileSync('offline/Bird-Game.html', html)
