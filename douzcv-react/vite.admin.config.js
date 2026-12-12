import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Build de l'application Administration seule (projet Vercel « admin/ ») :
// npx vite build --config vite.admin.config.js --outDir ../admin/dist
// Seuls les aperçus des modèles sont copiés du dossier public (le reste ne sert pas à l'admin).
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
  publicDir: false,
  build: { emptyOutDir: true, rollupOptions: { input: 'admin.html' } }
})
