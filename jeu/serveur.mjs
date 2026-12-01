// Petit serveur local pour jouer (aucune dépendance) : node jeu/serveur.mjs  →  http://localhost:5180
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const port = Number(process.env.PORT || 5180)
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8' }

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '')
  const file = join(root, path || 'index.html')
  if (!file.startsWith(root)) { res.writeHead(403).end(); return }
  try {
    const data = await readFile(file.endsWith('\\') || file.endsWith('/') ? join(file, 'index.html') : file)
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(data)
  } catch {
    res.writeHead(404).end('Introuvable')
  }
}).listen(port, () => console.log(`Jeu disponible sur http://localhost:${port}`))
