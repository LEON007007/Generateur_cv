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

export default defineConfig({
  plugins: [react(), devApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173
  }
})
