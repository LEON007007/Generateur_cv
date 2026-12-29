/**
 * Envoi d'e-mails depuis le Gmail de l'utilisateur.
 * - Connexion : le compte Google est lié par Clerk avec l'autorisation `gmail.send`
 *   (aucun jeton Google n'est gardé par douzCv : le serveur le demande à Clerk à chaque envoi).
 * - Envoi : POST /api/mail/send (jeton de session Clerk), puis enregistrement dans l'historique.
 */

import { keepGoogleGrant } from '../models/googleGrant'
import { recordApplicationEmail } from './applicationEmailController'

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send'
// Pièces jointes : limite d'une requête Vercel (4,5 Mo) moins l'encodage base64 (+33 %).
export const MAX_ATTACHMENTS_BYTES = 3 * 1024 * 1024
export const GOOGLE_PERMISSIONS_URL = 'https://myaccount.google.com/connections'

export const ERROR_MESSAGES = {
  GMAIL_NOT_CONNECTED: 'Connectez d’abord votre compte Gmail pour envoyer des e-mails depuis douzCv.',
  GMAIL_SCOPE_MISSING: 'Google refuse que douzCv envoie des e-mails avec votre Gmail. Connectez-le de nouveau, et cochez bien « Envoyer des e-mails en votre nom ».',
  GMAIL_QUOTA: 'Votre quota d’envoi Gmail du jour est atteint. Réessayez demain.',
  INVALID_RECIPIENT: 'L’adresse du destinataire est refusée par Gmail. Vérifiez-la.',
  PAYLOAD_TOO_LARGE: 'Les pièces jointes sont trop lourdes (3 Mo au maximum).'
}

/** Erreur du serveur que la personne règle en connectant (de nouveau) son Gmail. */
export const needsGmail = (error) => ['GMAIL_NOT_CONNECTED', 'GMAIL_SCOPE_MISSING'].includes(error?.code)

export const getGoogleAccount = (user) => user?.externalAccounts?.find((account) => account.provider === 'google') || null

/** { connected, email } : le compte Google est lié ET l'autorisation d'envoi est accordée. */
export function getGmailStatus(user) {
  const account = getGoogleAccount(user)
  const scopes = String(account?.approvedScopes || '').split(/\s+/)
  return {
    connected: Boolean(account && scopes.includes(GMAIL_SEND_SCOPE)),
    linked: Boolean(account),
    email: account?.emailAddress || ''
  }
}

/** Ouvre le consentement Google (autorisation d'envoi), puis revient sur `returnPath`. */
export async function connectGmail(user, returnPath = window.location.pathname) {
  const redirectUrl = `${window.location.origin}${returnPath}`
  const account = getGoogleAccount(user)
  let resource
  try {
    resource = account
      ? await account.reauthorize({ additionalScopes: [GMAIL_SEND_SCOPE], redirectUrl })
      : await user.createExternalAccount({ strategy: 'oauth_google', additionalScopes: [GMAIL_SEND_SCOPE], redirectUrl })
  } catch (error) {
    const code = error?.errors?.[0]?.code
    // Instance Clerk sans identifiants Google personnalisés (configuration du propriétaire du site).
    if (code === 'oauth_additional_scopes_not_supported_for_shared_credentials') {
      throw new Error('L’envoi via Gmail n’est pas encore activé sur douzCv : la connexion Google doit être configurée avec des identifiants propres au site (voir docs/gmail-mise-en-route.md, étapes 4 et 5).')
    }
    throw new Error(error?.errors?.[0]?.longMessage || error?.message || 'La connexion à Gmail a échoué.')
  }
  const url = resource?.verification?.externalVerificationRedirectURL
  if (url) {
    window.location.assign(keepGoogleGrant(url, GMAIL_SEND_SCOPE).toString())
    return
  }
  await user.reload()
}

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
  reader.onerror = () => reject(new Error('Lecture de la pièce jointe impossible.'))
  reader.readAsDataURL(blob)
})

/**
 * Envoie l'e-mail avec le Gmail de l'utilisateur et l'ajoute à l'historique.
 * attachments : [{ filename, blob }]
 */
export async function sendEmail({ to, subject, text, attachments = [], applicationId = null, cvId = null }) {
  const totalBytes = attachments.reduce((sum, file) => sum + file.blob.size, 0)
  if (totalBytes > MAX_ATTACHMENTS_BYTES) throw new Error(ERROR_MESSAGES.PAYLOAD_TOO_LARGE)

  const token = await window.Clerk?.session?.getToken({ skipCache: true })
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous.')

  const payload = {
    to,
    subject,
    text,
    attachments: await Promise.all(attachments.map(async (file) => ({
      filename: file.filename,
      contentType: file.blob.type || 'application/pdf',
      base64: await blobToBase64(file.blob)
    })))
  }

  let response
  try {
    response = await fetch('/api/mail/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    })
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion internet.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 413) throw new Error(ERROR_MESSAGES.PAYLOAD_TOO_LARGE)
    throw Object.assign(new Error(ERROR_MESSAGES[data.code] || data.error || 'L’envoi a échoué. Réessayez.'), { code: data.code })
  }

  // L'e-mail est parti : l'historique ne doit pas faire échouer l'envoi.
  await recordApplicationEmail({
    applicationId,
    to,
    subject,
    body: text,
    channel: 'gmail_api',
    status: 'sent',
    gmailMessageId: data.id,
    cvId,
    attachments: attachments.map((file) => ({ name: file.filename, size: file.blob.size })),
    sentAt: new Date().toISOString()
  }).catch((error) => console.warn('[emails] Historique non enregistré :', error.message))

  return data
}
