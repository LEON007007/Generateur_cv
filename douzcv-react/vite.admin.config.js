import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Build de l'application Administration seule (projet Vercel « admin/ ») :
// npx vite build --config vite.admin.config.js --outDir ../admin/dist
// Du dossier public, seuls les aperçus des modèles sont copiés. Logo, icônes et fiche d'installation de l'admin : admin-public/.
function templatePreviews() {
  let outDir = ''
  let root = ''
  return {
    name: 'douzcv-admin-previews',
    configResolved(config) { root = config.root; outDir = path.resolve(config.root, config.build.outDir) },
    closeBundle() { fs.cpSync(path.join(root, 'public/templates'), path.join(outDir, 'templates'), { recursive: true }) }
  }
}

export default defineConfig({
  plugins: [react(), templatePreviews()],
  publicDir: 'admin-public',
  build: { emptyOutDir: true, rollupOptions: { input: 'admin.html' } }
})
