/**
 * Requêtes HTTP « polies » pour la collecte d'offres.
 * - Robot identifiable (User-Agent dédié, contact configurable).
 * - Une requête au plus toutes les `minDelayMs` par site (2 s par défaut).
 * - Délai maximal par requête pour ne jamais bloquer la collecte.
 */

const contact = process.env.JOBS_BOT_CONTACT_URL ? ` (+${process.env.JOBS_BOT_CONTACT_URL})` : ''
export const BOT_USER_AGENT = `douzCvBot/1.0 (agrégateur d'offres d'emploi)${contact}`

const lastRequestByHost = new Map()

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * @param {string} url
 * @param {{ timeoutMs?: number, minDelayMs?: number, accept?: string, retries?: number }} [options]
 * @returns {Promise<string>} le corps de la réponse
 */
export async function politeFetchText(url, { retries = 1, ...options } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fetchOnce(url, options)
    } catch (error) {
      const isTransient = error.name === 'AbortError' || error.name === 'TimeoutError' || /HTTP 5\d\d/.test(error.message)
      if (!isTransient || attempt >= retries) throw error
    }
  }
}

async function fetchOnce(url, { timeoutMs = 8000, minDelayMs = 2000, accept } = {}) {
  const host = new URL(url).host
  const waitFor = (lastRequestByHost.get(host) || 0) + minDelayMs - Date.now()
  if (waitFor > 0) await sleep(waitFor)
  lastRequestByHost.set(host, Date.now())

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BOT_USER_AGENT,
        'Accept': accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.7'
      }
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} pour ${url}`)
    }
    return await response.text()
  } finally {
    clearTimeout(timer)
  }
}
