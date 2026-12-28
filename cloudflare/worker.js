/**
 * Site public douzCv sur Cloudflare Workers (en parallèle de Vercel).
 *  - Fichiers (pages, images, jeu…) : servis directement par Cloudflare, avant ce code (sauf vidéos et sons).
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
    // shortcut: le forfait gratuit (10 ms de calcul) ne peut pas lire les sites d'emploi, Vercel s'en charge ;
    // retirer JOBS_ORIGIN de wrangler.jsonc une fois sur Workers Paid.
    const authorization = request.headers.get('authorization')
    if (url.pathname === '/api/jobs' && request.method === 'GET' && env.JOBS_ORIGIN && authorization) {
      return fetch(env.JOBS_ORIGIN + url.pathname + url.search, { headers: { authorization } })
    }
    // « Chaque matin » lit aussi les sites d'emploi, et les notifications demandent la clé secrète de la base :
    // toujours traités par Vercel, qui vérifie la connexion.
    if (['/api/matin', '/api/push'].includes(url.pathname) && request.method === 'POST' && env.JOBS_ORIGIN) {
      return fetch(env.JOBS_ORIGIN + url.pathname, {
        method: 'POST', headers: { 'Content-Type': 'application/json', authorization: authorization || '' }, body: await request.text()
      })
    }
    if (handler) return runHandler(handler, request, url)
    if (/\.(mp4|mp3)$/.test(url.pathname)) return serveMedia(request, env)
    // Fichier absent (ancien fichier après une mise à jour…) : vraie erreur 404, jamais une page HTML.
    if (url.pathname.startsWith('/api/') || /\.\w+$/.test(url.pathname)) return new Response('Introuvable', { status: 404 })
    // « /app » et non « /app.html » : Cloudflare redirige les adresses en .html vers leur forme courte.
    const page = url.pathname === '/accueil' ? '/' : '/app'
    return env.ASSETS.fetch(new Request(new URL(page, url), request))
  }
}

// Safari et l'iPhone ne lisent une vidéo ou un son que par morceaux (en-tête Range → réponse 206) ;
// les fichiers statiques de Cloudflare répondent toujours en entier.
// shortcut: le fichier est lu en entier en mémoire (10 Mo au plus aujourd'hui), passer à R2 au-delà de 25 Mo.
async function serveMedia(request, env) {
  const response = await env.ASSETS.fetch(request)
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '')
  const headers = new Headers(response.headers)
  headers.set('Accept-Ranges', 'bytes')
  if (response.status !== 200 || request.method !== 'GET' || !range || (!range[1] && !range[2])) {
    return new Response(response.body, { status: response.status, headers })
  }
  const file = await response.arrayBuffer()
  const size = file.byteLength
  // « bytes=-500 » : les 500 derniers octets.
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  headers.set('Content-Length', String(end - start + 1))
  return new Response(file.slice(start, end + 1), { status: 206, headers })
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
