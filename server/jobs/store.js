/**
 * Catalogue d'offres dans Supabase (table public.job_offers), via l'API REST (PostgREST).
 *
 * Variables d'environnement :
 * - SUPABASE_URL                 : https://<projet>.supabase.co
 * - SUPABASE_PUBLISHABLE_KEY     : lecture (API /api/jobs) — clé publique, soumise à la RLS
 * - SUPABASE_SECRET_KEY          : écriture (robot de collecte uniquement, jamais côté navigateur)
 * Les anciennes clés SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY sont aussi acceptées.
 *
 * Sans configuration, l'application bascule sur la collecte en direct (voir jobOffer.model.js).
 */

const TABLE = 'job_offers'

function config() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '')
  return {
    url,
    readKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    writeKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  }
}

export const isStoreReadable = () => Boolean(config().url && config().readKey)
export const isStoreWritable = () => Boolean(config().url && config().writeKey)

// Nouvelles clés (sb_publishable_…, sb_secret_…) : en-tête apikey uniquement (ce ne sont pas des JWT).
// Anciennes clés JWT (anon, service_role) : apikey + Authorization: Bearer.
function authHeaders(key) {
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }
}

async function request(path, { method = 'GET', key, body, prefer } = {}) {
  const { url } = config()
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      ...authHeaders(key),
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Supabase ${method} ${path.split('?')[0]} : HTTP ${response.status} ${detail.slice(0, 200)}`)
  }
  return response.status === 204 ? null : response.json().catch(() => null)
}

const toRow = (offer) => ({
  id: offer.id,
  source: offer.source,
  source_label: offer.sourceLabel,
  source_url: offer.sourceUrl,
  title: offer.title,
  company: offer.company || null,
  city: offer.city || null,
  country: offer.country || null,
  contract_type: offer.contractType || null,
  description: offer.description || null,
  published_at: offer.publishedAt,
  deadline: offer.deadline,
  apply_email: offer.applyEmail,
  apply_phone: offer.applyPhone,
  apply_whatsapp: offer.applyWhatsapp,
  apply_url: offer.applyUrl,
  apply_channel: offer.applyChannel,
  fingerprint: offer.fingerprint,
  collected_at: new Date().toISOString()
})

export const fromRow = (row) => ({
  id: row.id,
  source: row.source,
  sourceLabel: row.source_label,
  sourceUrl: row.source_url,
  title: row.title,
  company: row.company || '',
  city: row.city || '',
  country: row.country || '',
  contractType: row.contract_type || '',
  description: row.description || '',
  publishedAt: row.published_at,
  deadline: row.deadline,
  applyEmail: row.apply_email,
  applyPhone: row.apply_phone,
  applyWhatsapp: Boolean(row.apply_whatsapp),
  applyUrl: row.apply_url,
  applyChannel: row.apply_channel || 'site',
  fingerprint: row.fingerprint
})

/** Ajoute ou met à jour des offres (clé : id). */
export async function upsertOffers(offers) {
  const { writeKey } = config()
  for (let index = 0; index < offers.length; index += 100) {
    await request(`${TABLE}?on_conflict=id`, {
      method: 'POST',
      key: writeKey,
      body: offers.slice(index, index + 100).map(toRow),
      prefer: 'resolution=merge-duplicates,return=minimal'
    })
  }
}

/** Parmi `ids`, ceux déjà présents en base (pour ne pas rouvrir les pages déjà lues). */
export async function findExistingIds(ids) {
  if (!ids.length) return new Set()
  const { writeKey } = config()
  const list = ids.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',')
  const rows = await request(`${TABLE}?select=id&id=in.(${encodeURIComponent(list)})`, { key: writeKey })
  return new Set((rows || []).map((row) => row.id))
}

/** Supprime les offres publiées il y a plus de `days` jours. */
export async function deleteOffersOlderThan(days) {
  const { writeKey } = config()
  const limit = new Date(Date.now() - days * 86400000).toISOString()
  await request(`${TABLE}?published_at=lt.${encodeURIComponent(limit)}`, { method: 'DELETE', key: writeKey, prefer: 'return=minimal' })
}

/** Offres publiées depuis `maxDays` jours, les plus récentes d'abord. */
export async function fetchRecentOffers(maxDays = 21) {
  const { readKey } = config()
  const since = new Date(Date.now() - maxDays * 86400000).toISOString()
  const rows = await request(
    `${TABLE}?select=*&published_at=gte.${encodeURIComponent(since)}&order=published_at.desc&limit=2000`,
    { key: readKey }
  )
  return (rows || []).map(fromRow)
}
