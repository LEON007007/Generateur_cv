import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En développement, sert l'API Express (server/app.js) directement sous /api.
function devApiPlugin() {
  return {
    name: 'douzcv-dev-api',
    async configureServer(server) {
      const { default: apiApp } = await import('../server/app.js')
      server.middlewares.use('/api', apiApp)
    }
  }
}

// La page d'accueil s'affiche à la racine « / » (sans /page_accueil/index.html dans l'adresse).
//  - Développement : « / » sert public/page_accueil/index.html ; l'ancienne adresse y redirige.
//  - Build : la page d'accueil devient dist/index.html et l'application React dist/app.html
//    (vercel.json renvoie toutes les autres adresses vers /app.html).
const OLD_LANDING_URLS = new Set(['/page_accueil', '/page_accueil/', '/page_accueil/index.html'])

function landingAtRootPlugin() {
  let root = ''
  let outDir = ''
  return {
    name: 'douzcv-landing-root',
    configResolved(config) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0]
        if (OLD_LANDING_URLS.has(url)) {
          res.statusCode = 301
          res.setHeader('Location', '/')
          res.end()
          return
        }
        if (url === '/' || url === '/accueil') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(fs.readFileSync(path.join(root, 'public/page_accueil/index.html')))
          return
        }
        next()
      })
    },
    closeBundle() {
      const appEntry = path.join(outDir, 'index.html')
      const landing = path.join(outDir, 'page_accueil/index.html')
      if (!fs.existsSync(appEntry) || !fs.existsSync(landing)) return
      fs.renameSync(appEntry, path.join(outDir, 'app.html'))
      fs.copyFileSync(landing, appEntry)
    }
  }
}

// Le jeu « Licencié par SMS » (dossier jeu/ à la racine du projet) est publié sous /jeu/ :
// servi tel quel en développement, copié dans dist/jeu au build (sans les fichiers de travail).
const GAME_DIR = path.resolve(fileURLToPath(new URL('../jeu', import.meta.url)))
const GAME_SKIP = new Set(['serveur.mjs', 'PROMPTS.md'])
const GAME_TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }

function gamePlugin() {
  let outDir = ''
  return {
    name: 'douzcv-game',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir) },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url || '').split('?')[0])
        if (url === '/jeu') { res.statusCode = 301; res.setHeader('Location', '/jeu/'); res.end(); return }
        if (!url.startsWith('/jeu/')) return next()
        const file = path.resolve(GAME_DIR, '.' + (url === '/jeu/' ? '/index.html' : url.slice(4)))
        if (!file.startsWith(GAME_DIR) || GAME_SKIP.has(path.basename(file)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next()
        res.setHeader('Content-Type', GAME_TYPES[path.extname(file)] || 'application/octet-stream')
        res.end(fs.readFileSync(file))
      })
    },
    closeBundle() {
      if (!fs.existsSync(GAME_DIR)) return
      fs.cpSync(GAME_DIR, path.join(outDir, 'jeu'), { recursive: true, filter: (src) => !GAME_SKIP.has(path.basename(src)) })
    }
  }
}

export default defineConfig({
  plugins: [react(), devApiPlugin(), landingAtRootPlugin(), gamePlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173
  }
})
