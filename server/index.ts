import express from 'express'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { createArena } from './arena'

const app = express()
const http = createServer(app)
const production = process.argv.includes('--production')
if (production) {
  app.use(express.static(resolve('dist')))
} else {
  const { createServer: createVite } = await import('vite')
  const vite = await createVite({
    server: {
      middlewareMode: true,
      hmr: { server: http },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.bird-data/**', '**/*.sqlite*'] },
      watch: { ignored: ['**/.bird-data/**'] },
    },
  })
  app.use(vite.middlewares)
}

mkdirSync('.bird-data', { recursive: true, mode: 0o700 })
createArena(http, '.bird-data/game.sqlite')
const port = Number(process.env.PORT ?? 3000)
http.listen(port, '0.0.0.0', () => {
  console.log(`Bird Game — http://localhost:${port}/`)
})
