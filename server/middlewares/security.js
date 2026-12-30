/**
 * Outils de sécurité partagés par l'API (Express en local, fonctions Vercel en production).
 *  - rateLimit     : limite de requêtes par utilisateur ou par adresse IP (fenêtre glissante).
 *  - applyCors     : CORS limité aux domaines de l'application (jamais « * »).
 *  - securityLog   : journal des événements sensibles, sans contenu ni secret.
 *  - publicError   : message d'erreur générique pour les erreurs internes (pas de trace technique).
 *
 * Limite : sur Vercel, chaque instance garde son propre compteur en mémoire. C'est une première
 * barrière efficace contre les abus simples ; pour une limite globale, activer aussi les règles
 * « Rate Limiting » du pare-feu Vercel (voir docs/securite.md).
 */

const buckets = new Map()

/** @returns {{ ok: boolean, retryAfter: number }} */
export function rateLimit(key, { limit, windowMs }) {
  const now = Date.now()
  const hits = (buckets.get(key) || []).filter((time) => now - time < windowMs)
  if (hits.length >= limit) {
    buckets.set(key, hits)
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) }
  }
  hits.push(now)
  buckets.set(key, hits)
  // Ménage pour que la mémoire ne grossisse pas indéfiniment.
  if (buckets.size > 5000) {
    for (const [bucketKey, times] of buckets) {
      if (!times.length || now - times[times.length - 1] > windowMs) buckets.delete(bucketKey)
    }
  }
  return { ok: true, retryAfter: 0 }
}

/** Refuse la requête (429) si la limite est atteinte. Renvoie true si la requête a été bloquée. */
export function enforceRateLimit(req, res, key, options) {
  const result = rateLimit(key, options)
  if (result.ok) return false
  securityLog('rate_limited', { key: key.split(':')[0], path: req.url })
  res.setHeader('Retry-After', String(result.retryAfter))
  const wait = result.retryAfter < 90 ? `${result.retryAfter} secondes` : `${Math.ceil(result.retryAfter / 60)} minutes`
  res.status(429).json({ error: `Beaucoup de demandes d’un coup. Réessayez dans ${wait}.`, code: 'RATE_LIMITED' })
  return true
}

/**
 * Limite par adresse, large : un opérateur mobile met des centaines de personnes derrière la même, et tout ce qui passe
 * par Cloudflare arrive chez Vercel avec quelques adresses seulement. La vraie limite se compte par compte.
 */
export const IP_RATE = { limit: 300, windowMs: 60 * 1000 }

export function clientIp(req) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim()
  return forwarded || req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'inconnue'
}

// Domaines autorisés : variable ALLOWED_ORIGINS (séparés par des virgules), le domaine Vercel
// du déploiement, et localhost en développement.
function allowedOrigins() {
  const list = String(process.env.ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean)
  if (process.env.VERCEL_URL) list.push(`https://${process.env.VERCEL_URL}`)
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) list.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
  if (process.env.VERCEL_BRANCH_URL) list.push(`https://${process.env.VERCEL_BRANCH_URL}`)
  return list
}

const isLocalOrigin = (origin) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)

export function isAllowedOrigin(origin, host) {
  if (!origin) return true // requête du même site (navigateur) ou outil serveur
  if (host && (origin === `https://${host}` || origin === `http://${host}`)) return true
  if (process.env.NODE_ENV !== 'production' && isLocalOrigin(origin)) return true
  return allowedOrigins().includes(origin)
}

/**
 * CORS : n'autorise que les domaines de l'application. Répond aux requêtes OPTIONS.
 * Renvoie true si la réponse est déjà envoyée (pré-vol ou origine refusée).
 */
export function applyCors(req, res, methods = 'GET, POST, OPTIONS') {
  const origin = req.headers?.origin
  res.setHeader('Vary', 'Origin')
  if (!isAllowedOrigin(origin, req.headers?.host)) {
    securityLog('cors_refused', { origin, path: req.url })
    res.status(403).json({ error: 'Origine non autorisée.', code: 'ORIGIN_FORBIDDEN' })
    return true
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', methods)
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Max-Age', '600')
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return true
  }
  return false
}

/** En-têtes de sécurité des réponses de l'API. */
export function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Cache-Control', 'no-store')
}

/** Journal structuré (lisible dans les logs Vercel). Ne jamais y mettre de contenu ni de secret. */
export function securityLog(event, details = {}) {
  console.info(JSON.stringify({ type: 'security', event, at: new Date().toISOString(), ...details }))
}

/**
 * Message renvoyé au navigateur. Les erreurs prévues par le code portent un statut HTTP et un
 * message rédigé pour l'utilisateur : on les garde. Toute autre erreur (bug, panne imprévue)
 * reçoit un message générique ; le détail reste dans les logs du serveur.
 */
export function publicError(error, fallback = 'Erreur interne du serveur. Réessayez plus tard.') {
  const status = Number(error?.status)
  if (status >= 400 && status < 600 && error?.message) return { status, message: error.message }
  console.error('[API] Erreur inattendue :', error?.stack || error)
  return { status: 500, message: fallback }
}
