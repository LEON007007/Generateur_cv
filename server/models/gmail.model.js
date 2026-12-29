/**
 * Envoi d'e-mails avec le Gmail de l'utilisateur.
 * Le jeton Google est fourni par Clerk (compte Google lié avec l'autorisation `gmail.send`) :
 * douzCv ne stocke aucun jeton Google.
 */
import { createClerkClient } from '@clerk/backend'

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send'
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media'
const TOKEN_INFO_URL = 'https://oauth2.googleapis.com/tokeninfo'
const REQUEST_TIMEOUT_MS = 20000

/** Codes d'erreur que seule la personne peut régler, en connectant (de nouveau) son Gmail. */
export const NEEDS_GMAIL = new Set(['GMAIL_NOT_CONNECTED', 'GMAIL_SCOPE_MISSING'])

export function gmailError(code, message, status) {
  return Object.assign(new Error(message), { code, status })
}

let clerkClient = null
function getClerkClient() {
  const secretKey = process.env.CLERK_SECRET_KEY
  if (!secretKey) throw gmailError('SERVER_CONFIG', 'Authentification non configurée sur le serveur (CLERK_SECRET_KEY manquante).', 503)
  if (!clerkClient) clerkClient = createClerkClient({ secretKey })
  return clerkClient
}

/** Pour les tests : remplace le client Clerk. */
export function setClerkClientForTests(client) {
  clerkClient = client
}

/**
 * Jeton Google de l'utilisateur et adresse Gmail d'envoi.
 * @returns {Promise<{ token: string, email: string, name: string }>}
 */
export async function getGoogleSender(userId) {
  const clerk = getClerkClient()
  const [{ data: tokens }, user] = await Promise.all([
    clerk.users.getUserOauthAccessToken(userId, 'google').catch((error) => {
      // Réponses prévues par Clerk quand Google ne donne plus de jeton (accès retiré ou expiré). Les autres sont des pannes.
      if ([400, 404, 422].includes(error?.status)) throw gmailError('GMAIL_NOT_CONNECTED', 'Aucun compte Gmail connecté.', 409)
      throw error
    }),
    clerk.users.getUser(userId)
  ])
  const tokenInfo = tokens?.[0]
  if (!tokenInfo?.token) {
    throw gmailError('GMAIL_NOT_CONNECTED', 'Aucun compte Gmail connecté.', 409)
  }
  const scopes = Array.isArray(tokenInfo.scopes) ? tokenInfo.scopes : String(tokenInfo.scopes || '').split(/\s+/)
  if (!scopes.includes(GMAIL_SEND_SCOPE)) {
    throw gmailError('GMAIL_SCOPE_MISSING', 'L’autorisation d’envoi Gmail n’a pas été accordée.', 409)
  }
  const googleAccount = (user.externalAccounts || []).find((account) => account.provider === 'oauth_google' || account.provider === 'google')
  const email = googleAccount?.emailAddress || user.primaryEmailAddress?.emailAddress
  if (!email) throw gmailError('GMAIL_NOT_CONNECTED', 'Adresse Gmail introuvable.', 409)
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ')
  return { token: tokenInfo.token, email, name }
}

/**
 * Comme getGoogleSender, mais demande aussi à Google si l'autorisation d'envoi tient vraiment : Clerk garde l'ancienne réponse
 * quand la personne retire l'accès ou n'a pas coché la case. Google injoignable : on s'en tient à Clerk.
 */
export async function getReadySender(userId) {
  const sender = await getGoogleSender(userId)
  const response = await fetch(TOKEN_INFO_URL, {
    method: 'POST', body: new URLSearchParams({ access_token: sender.token }), signal: AbortSignal.timeout(8000)
  }).catch(() => null)
  const info = await response?.json().catch(() => null)
  const isRefused = response?.status === 400 || (response?.ok && typeof info?.scope === 'string' && !info.scope.split(' ').includes(GMAIL_SEND_SCOPE))
  if (isRefused) throw gmailError('GMAIL_SCOPE_MISSING', 'L’autorisation d’envoi Gmail n’a pas été accordée.', 409)
  return sender
}

/** Envoie un message MIME complet. Renvoie { id, threadId }. */
export async function sendGmailMessage(accessToken, mime) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response
  try {
    response = await fetch(GMAIL_SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'message/rfc822' },
      body: mime,
      signal: controller.signal
    })
  } catch (error) {
    throw gmailError('GMAIL_UNAVAILABLE', error.name === 'AbortError' ? 'Gmail ne répond pas (délai dépassé).' : 'Gmail est injoignable.', 502)
  } finally {
    clearTimeout(timeout)
  }

  const data = await response.json().catch(() => ({}))
  if (response.ok) return { id: data.id, threadId: data.threadId }

  const reason = data?.error?.errors?.[0]?.reason || data?.error?.status || ''
  if (response.status === 401 || response.status === 403) {
    if (/rateLimit|dailyLimit|userRateLimit|quota/i.test(reason)) throw gmailError('GMAIL_QUOTA', 'Quota d’envoi Gmail atteint.', 429)
    throw gmailError('GMAIL_SCOPE_MISSING', 'Gmail refuse l’envoi : autorisation manquante ou expirée.', 409)
  }
  if (response.status === 429) throw gmailError('GMAIL_QUOTA', 'Quota d’envoi Gmail atteint.', 429)
  if (response.status === 400) throw gmailError('INVALID_RECIPIENT', data?.error?.message || 'Message refusé par Gmail.', 400)
  if (response.status === 413) throw gmailError('PAYLOAD_TOO_LARGE', 'Message trop lourd pour Gmail.', 413)
  throw gmailError('GMAIL_UNAVAILABLE', `Gmail a renvoyé une erreur (${response.status}).`, 502)
}
