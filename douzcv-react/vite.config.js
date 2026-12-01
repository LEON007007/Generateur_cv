import fs from 'node:fs'
import path from 'node:path'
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

export default defineConfig({
  plugins: [react(), devApiPlugin(), landingAtRootPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173
  }
})
