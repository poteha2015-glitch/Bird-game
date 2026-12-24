import { build } from 'esbuild'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'

const read = (path) => readFileSync('public/' + path, 'utf8')
function data(file) {
  const type = file.endsWith('.woff2') ? 'font/woff2' : 'image/webp'
  return 'data:' + type + ';base64,' + readFileSync('public/' + file).toString('base64')
}
const art = Object.fromEntries(
  readdirSync('public/art').map((name) => ['art/' + name, data('art/' + name)]),
)
const css = read('style.css').replace(/url\(([^)]+)\)/g, (_, path) => 'url(' + data(path) + ')')
const app = await build({
  entryPoints: ['public/main.js'],
  bundle: true,
  format: 'iife',
  write: false,
  charset: 'utf8',
  minify: true,
})
const script = `globalThis.birdArt=${JSON.stringify(art)};${app.outputFiles[0].text}`
const license = ['Lilita', 'Rubik'].map((font) => read('fonts/' + font + '-LICENSE.txt')).join('\n')
const threeLicense = readFileSync('node_modules/three/LICENSE', 'utf8')
const html = read('index.html')
  .replace(/<script type="importmap">.*?<\/script>/, '')
  .replace('art/b1.webp', data('art/b1.webp'))
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`)
  .replace(
    '<script type="module" src="main.js"></script>',
    () => `<!-- ${license}\n${threeLicense} --><script>${script}</script>`,
  )
mkdirSync('dist', { recursive: true })
writeFileSync('dist/Bird-Game.html', html)
