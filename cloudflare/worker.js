/**
 * Site public douzCv sur Cloudflare Workers (en parallèle de Vercel).
 *  - Fichiers (pages, images, jeu…) : servis directement par Cloudflare, avant ce code.
 *  - /api/… : les contrôleurs partagés du dossier server/, comme les fonctions Vercel.
 *  - Toute autre adresse sans fichier : l'application React (app.html).
 */
import gemini from '../server/controllers/gemini.controller.js'
import jobs from '../server/controllers/jobs.controller.js'
import mail from '../server/controllers/mail.controller.js'

const API = { '/api/gemini': gemini, '/api/jobs': jobs, '/api/mail/send': mail }

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const handler = API[url.pathname]
    if (handler) return runHandler(handler, request, url)
    // Fichier absent (ancien fichier après une mise à jour…) : vraie erreur 404, jamais une page HTML.
    if (url.pathname.startsWith('/api/') || /\.\w+$/.test(url.pathname)) return new Response('Introuvable', { status: 404 })
    // « /app » et non « /app.html » : Cloudflare redirige les adresses en .html vers leur forme courte.
    const page = url.pathname === '/accueil' ? '/' : '/app'
    return env.ASSETS.fetch(new Request(new URL(page, url), request))
  }
}

// Les contrôleurs attendent les objets req/res de Vercel (et d'Express) : on les imite.
export async function runHandler(handler, request, url) {
  const headers = Object.fromEntries(request.headers)
  headers['x-forwarded-for'] = request.headers.get('cf-connecting-ip') || headers['x-forwarded-for'] || ''
  let body
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const text = await request.text()
    try { body = text ? JSON.parse(text) : {} } catch { body = text }
  }
  const req = { method: request.method, url: url.pathname + url.search, headers, query: Object.fromEntries(url.searchParams), body }

  const out = new Headers({ 'Strict-Transport-Security': 'max-age=63072000; includeSubDomains' })
  const res = {
    statusCode: 200,
    body: null,
    setHeader(name, value) { out.set(name, String(value)); return res },
    status(code) { res.statusCode = code; return res },
    json(data) { out.set('Content-Type', 'application/json; charset=utf-8'); res.body = JSON.stringify(data); return res },
    send(data) { res.body = data ?? null; return res },
    end(data) { res.body = data ?? null; return res }
  }
  await handler(req, res)
  return new Response(res.statusCode === 204 ? null : res.body, { status: res.statusCode, headers: out })
}
