import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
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

// Connexions anticipées : dès la lecture de la page, le navigateur ouvre en parallèle les connexions
// vers Clerk (connexion), Supabase (données), Google Fonts et cdnjs (icônes), au lieu de les
// découvrir une à une plus tard. Gain surtout sensible sur un nouveau navigateur ou un réseau lent.
function clerkHost(publishableKey = '') {
  try {
    const encoded = publishableKey.split('_')[2] || ''
    const host = Buffer.from(encoded, 'base64').toString('utf8').replace(/\$$/, '')
    return /^[a-z0-9.-]+$/i.test(host) ? 'https://' + host : ''
  } catch { return '' }
}

function preconnectPlugin(env) {
  const origin = (url) => { try { return new URL(url).origin } catch { return '' } }
  const clerk = clerkHost(env.VITE_CLERK_PUBLISHABLE_KEY)
  const supabase = origin(env.VITE_SUPABASE_URL)
  const links = [
    // Clerk charge son script en mode anonyme et ses appels avec cookies : deux connexions distinctes.
    clerk && { href: clerk, crossorigin: true },
    clerk && { href: clerk },
    supabase && { href: supabase, crossorigin: true },
    { href: 'https://fonts.googleapis.com' },
    { href: 'https://fonts.gstatic.com', crossorigin: true },
    { href: 'https://cdnjs.cloudflare.com', crossorigin: true }
  ].filter(Boolean)
  return {
    name: 'douzcv-preconnect',
    transformIndexHtml() {
      return links.map(({ href, crossorigin }) => ({
        tag: 'link',
        attrs: { rel: 'preconnect', href, ...(crossorigin ? { crossorigin: '' } : {}) },
        injectTo: 'head-prepend'
      }))
    }
  }
}

// Une feuille de style placée dans <head> empêche tout affichage tant qu'elle n'est pas arrivée :
// on les place après l'écran de démarrage, qui s'affiche alors immédiatement.
function splashFirstPlugin() {
  return {
    name: 'douzcv-splash-first',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const sheets = []
        const rest = html.replace(/[ \t]*<link rel="stylesheet"[^>]*>\r?\n?/g, (tag) => { sheets.push(tag.trim()); return '' })
        return rest.replace('<div id="root">', () => `${sheets.join('\n    ')}\n    <div id="root">`)
      }
    }
  }
}

export default defineConfig(({ mode }) => {
  // Variables du fichier .env en local, ou de l'environnement Vercel au moment du build.
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('VITE_'))) }
  return {
    plugins: [react(), devApiPlugin(), landingAtRootPlugin(), gamePlugin(), preconnectPlugin(env), splashFirstPlugin()],
    server: {
      host: '0.0.0.0',
      port: 5173
    }
  }
})
