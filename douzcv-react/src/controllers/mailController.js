// Envoi des candidatures par e-mail via le serveur (/api/mail).

/** { configured, sender } : le serveur sait-il envoyer des e-mails ? */
export async function fetchMailStatus() {
  try {
    const response = await fetch('/api/mail', { headers: { Accept: 'application/json' } })
    if (!response.ok) return { configured: false, sender: '' }
    return await response.json()
  } catch {
    return { configured: false, sender: '' }
  }
}

/** Convertit un fichier (Blob) en base64 sans l'en-tête « data:… ». */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]*;base64,/, ''))
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'))
    reader.readAsDataURL(blob)
  })
}

export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024
export const MAX_TOTAL_BYTES = 3.5 * 1024 * 1024

export function formatBytes(bytes) {
  if (!bytes) return ''
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} Ko` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
}

/**
 * Envoie la candidature.
 * @param {object} payload { to, subject, body, replyTo, fromName, copyToSender, attachments: [{ filename, blob }] }
 */
export async function sendApplicationEmail({ attachments = [], ...payload }) {
  const total = attachments.reduce((sum, item) => sum + (item.blob?.size || 0), 0)
  if (total > MAX_TOTAL_BYTES) {
    throw new Error(`Les pièces jointes pèsent ${formatBytes(total)} : la limite est de 3,5 Mo.`)
  }
  const encoded = await Promise.all(attachments.map(async (item) => ({
    filename: item.filename,
    content: await blobToBase64(item.blob)
  })))

  const response = await fetch('/api/mail', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, attachments: encoded })
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 413) throw new Error('Pièces jointes trop lourdes pour le serveur.')
    if (response.status === 404) throw new Error('Le service d’envoi n’est pas disponible sur cette instance.')
    throw new Error(data.error || `Échec de l’envoi (${response.status}).`)
  }
  return data
}

/** Lien WhatsApp (wa.me) avec un message prérempli. Les numéros camerounais à 9 chiffres reçoivent +237. */
export function buildWhatsappLink(phone, message = '') {
  let digits = String(phone || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 9) digits = `237${digits}`
  if (digits.length < 9) return ''
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`
}

/** Lien « mailto: » de secours (sans pièce jointe : le navigateur ne peut pas en ajouter). */
export function buildMailtoLink({ to, subject, body }) {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`
}
