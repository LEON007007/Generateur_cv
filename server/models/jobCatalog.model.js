/**
 * Catalogue partagé des offres (table Supabase `job_offers`).
 * Écrit avec la clé secrète Supabase, côté serveur uniquement (API REST, sans dépendance).
 * Sans SUPABASE_SECRET_KEY, le catalogue est désactivé et le scraper fonctionne sans base.
 */

import { placeOf } from './jobSourcesAfrica.model.js'

const REQUEST_TIMEOUT_MS = 5000
const RECENT_TIMEOUT_MS = 30000 // toutes les offres récentes : 2 Mo

function config() {
  const url = process.env.SUPABASE_URL
  const secretKey = process.env.SUPABASE_SECRET_KEY
  return url && secretKey ? { url: url.replace(/\/$/, ''), secretKey } : null
}

export const isCatalogEnabled = () => Boolean(config())

async function rest(path, { method = 'GET', body, prefer, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const { url, secretKey } = config()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: secretKey,
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })
    if (!response.ok) {
      throw new Error(`Supabase ${response.status} : ${(await response.text()).slice(0, 200)}`)
    }
    // `await` : sinon la minuterie s'arrête avant l'arrivée des données, et une connexion bloquée attend sans fin.
    return method === 'GET' ? await response.json() : null
  } finally {
    clearTimeout(timeout)
  }
}

const toRow = (offer) => ({
  id: offer.id,
  source: offer.source,
  url: offer.url,
  title: offer.title,
  company: offer.company || '',
  city: offer.city || '',
  country: offer.country || '',
  contract_type: offer.contractType || '',
  description: offer.description || '',
  contact_emails: offer.contactEmails || [],
  published_at: offer.publishedAt || null,
  expires_at: offer.expiresAt || null,
  details_fetched_at: offer.detailsFetched ? new Date().toISOString() : null,
  last_seen_at: new Date().toISOString()
})

/**
 * Annonces MinaJobs enregistrées avant le 28/12/2026 avec toute la page : le menu du site (« Comptabilité, Informatique, Transport… »)
 * les faisait ressembler à tous les métiers. À retirer après le 28/01/2027 : elles seront toutes trop anciennes.
 */
export const withoutPageMenu = (text = '') => (text.startsWith('Toutes les offres')
  ? text.replace(/^[\s\S]*?\nPublicité\n/, '').split(/\nComment postuler\n/)[0].replace(/^(Publicité|\| © .*)\n/gm, '')
  : text)

const fromRow = (row) => ({
  id: row.id,
  source: row.source,
  url: row.url,
  title: row.title,
  company: row.source === 'FNE' ? '' : row.company, // l'agence publique n'est pas l'employeur
  city: placeOf(row.city, row.country),
  country: row.country,
  contractType: row.contract_type,
  description: withoutPageMenu(row.description),
  contactEmails: row.contact_emails || [],
  publishedAt: row.published_at,
  expiresAt: row.expires_at,
  detailsFetched: Boolean(row.details_fetched_at)
})

/** Offres déjà connues, avec leurs détails (évite de retélécharger leur page). */
export async function getKnownOffers(ids) {
  if (!isCatalogEnabled() || !ids.length) return new Map()
  try {
    // Par paquets de 50 : la liste passe dans l'adresse, dont la longueur est limitée.
    const chunks = Array.from({ length: Math.ceil(ids.length / 50) }, (_, index) => ids.slice(index * 50, (index + 1) * 50))
    const rows = await Promise.all(chunks.map((chunk) => {
      const list = chunk.map((id) => `"${id.replace(/"/g, '')}"`).join(',')
      return rest(`job_offers?select=*&details_fetched_at=not.is.null&id=in.(${encodeURIComponent(list)})`)
    }))
    return new Map(rows.flat().map((row) => [row.id, fromRow(row)]))
  } catch (error) {
    console.warn('[jobCatalog] Lecture impossible :', error.message)
    return new Map()
  }
}

// Tout sauf le texte de l'annonce, qui pèse neuf dixièmes de la liste.
const LIGHT_COLUMNS = 'id,source,url,title,company,city,country,contract_type,contact_emails,published_at,expires_at,details_fetched_at'

/** Offres publiées ces derniers jours, déjà gardées : elles complètent les sites lus à l'instant. `light` : sans leur texte, pour s'afficher vite. */
export async function getRecentOffers({ days = 14, light = false } = {}) {
  if (!isCatalogEnabled()) return []
  try {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
    // Supabase rend 1 000 lignes au plus par demande. shortcut: 2 000 offres, paginer au-delà ou garder moins de jours.
    const pages = await Promise.all([0, 1000].map((offset) => rest(`job_offers?select=${light ? LIGHT_COLUMNS : '*'}&published_at=gte.${since}&order=published_at.desc,id&limit=1000&offset=${offset}`, { timeoutMs: RECENT_TIMEOUT_MS })))
    return pages.flat().map(fromRow)
  } catch (error) {
    console.warn('[jobCatalog] Lecture impossible :', error.message)
    return []
  }
}

/** Enregistre (ou met à jour) des offres dans le catalogue. `onlyNew` : celles déjà gardées ne sont pas touchées. */
export async function saveOffers(offers, { onlyNew = false } = {}) {
  if (!isCatalogEnabled() || !offers.length) return
  try {
    await rest('job_offers?on_conflict=id', {
      method: 'POST',
      body: offers.map(toRow),
      prefer: `resolution=${onlyNew ? 'ignore' : 'merge'}-duplicates,return=minimal`
    })
  } catch (error) {
    console.warn('[jobCatalog] Enregistrement impossible :', error.message)
  }
}
