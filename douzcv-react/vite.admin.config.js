import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Build de l'application Administration seule (projet Vercel « admin/ ») :
// npx vite build --config vite.admin.config.js --outDir ../admin/dist
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: { emptyOutDir: true, rollupOptions: { input: 'admin.html' } }
})
