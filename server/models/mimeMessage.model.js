/**
 * Construction d'un e-mail au format MIME (RFC 5322 / 2045), envoyé tel quel à l'API Gmail.
 * - Objet et noms de fichiers encodés en UTF-8 (accents).
 * - Corps texte + HTML simple (multipart/alternative), pièces jointes en base64 (multipart/mixed).
 */

export const EMAIL_RE = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/
export const MAX_SUBJECT = 200
// Total des pièces jointes encodées en base64 (≈ 3 Mo de fichiers).
export const MAX_ATTACHMENTS_BASE64 = 4_200_000

const CRLF = '\r\n'

export function mimeError(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status })
}

const encodeWord = (value) => `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`
const isAscii = (value) => /^[\x20-\x7E]*$/.test(value)
const encodeHeader = (value) => (isAscii(value) ? value : encodeWord(value))
const wrap76 = (base64) => base64.replace(/.{1,76}/g, (line) => `${line}${CRLF}`).trimEnd()
const escapeHtml = (value) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// « Prénom Nom <adresse> » avec un nom encodé si nécessaire.
export function formatAddress(email, name = '') {
  const cleanName = String(name || '').replace(/["\r\n]/g, '').trim()
  return cleanName ? `${encodeHeader(cleanName)} <${email}>` : email
}

const boundary = (label) => `douzcv_${label}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`

/**
 * `html` : mise en page déjà prête et échappée par l'appelant ; sinon, le texte est simplement mis en forme.
 * @param {{ from: string, fromName?: string, to: string, subject: string, text: string, html?: string,
 *   attachments?: { filename: string, contentType?: string, base64: string }[] }} message
 * @returns {string} message MIME complet (CRLF)
 */
export function buildMimeMessage({ from, fromName = '', to, subject, text, html: richHtml, attachments = [] }) {
  const recipient = String(to || '').trim()
  if (!EMAIL_RE.test(recipient)) throw mimeError('INVALID_RECIPIENT', 'Adresse du destinataire invalide.')
  const cleanSubject = String(subject || '').replace(/[\r\n]+/g, ' ').trim()
  if (!cleanSubject) throw mimeError('INVALID_SUBJECT', 'L’objet de l’e-mail est obligatoire.')
  if (cleanSubject.length > MAX_SUBJECT) throw mimeError('INVALID_SUBJECT', `L’objet ne doit pas dépasser ${MAX_SUBJECT} caractères.`)
  const body = String(text || '').replace(/\r?\n/g, '\n').trim()
  if (!body) throw mimeError('INVALID_BODY', 'Le message est vide.')

  const files = (attachments || []).map((file) => ({
    filename: String(file.filename || 'piece-jointe.pdf').replace(/[\r\n"\\/]/g, '_').slice(0, 120),
    contentType: /^[\w.+-]+\/[\w.+-]+$/.test(file.contentType || '') ? file.contentType : 'application/octet-stream',
    base64: String(file.base64 || '').replace(/\s+/g, '')
  }))
  const totalBase64 = files.reduce((sum, file) => sum + file.base64.length, 0)
  if (totalBase64 > MAX_ATTACHMENTS_BASE64) {
    throw mimeError('PAYLOAD_TOO_LARGE', 'Les pièces jointes sont trop lourdes (3 Mo au maximum).', 413)
  }
  if (files.some((file) => !/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64))) {
    throw mimeError('INVALID_ATTACHMENT', 'Une pièce jointe est illisible.')
  }

  const altBoundary = boundary('alt')
  const mixedBoundary = boundary('mixed')
  const html = richHtml || `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#1b1b1b">${escapeHtml(body).replace(/\n/g, '<br>')}</div>`

  const alternative = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(Buffer.from(body.replace(/\n/g, CRLF), 'utf8').toString('base64')),
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(Buffer.from(html, 'utf8').toString('base64')),
    `--${altBoundary}--`
  ]

  const headers = [
    `From: ${formatAddress(from, fromName)}`,
    `To: ${recipient}`,
    `Subject: ${encodeHeader(cleanSubject)}`,
    'MIME-Version: 1.0',
    `Date: ${new Date().toUTCString()}`
  ]

  if (!files.length) return [...headers, ...alternative].join(CRLF)

  const parts = files.flatMap((file) => [
    `--${mixedBoundary}`,
    `Content-Type: ${file.contentType}; name="${isAscii(file.filename) ? file.filename : encodeWord(file.filename)}"`,
    `Content-Disposition: attachment; filename="${isAscii(file.filename) ? file.filename : 'piece-jointe.pdf'}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(file.base64)
  ])

  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    '',
    `--${mixedBoundary}`,
    ...alternative,
    ...parts,
    `--${mixedBoundary}--`
  ].join(CRLF)
}
