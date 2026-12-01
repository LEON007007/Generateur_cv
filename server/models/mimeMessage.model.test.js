import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMimeMessage, MAX_ATTACHMENTS_BASE64 } from './mimeMessage.model.js'

const base = {
  from: 'olivier@gmail.com',
  fromName: 'Olivier Atangana',
  to: 'recrutement@entreprise.cm',
  subject: 'Candidature au poste de Responsable commercial – Douala',
  text: 'Madame, Monsieur,\n\nVeuillez trouver ci-joint mon CV.\n\nCordialement,\nOlivier'
}

const decodeWord = (header) => {
  const match = header.match(/=\?UTF-8\?B\?([^?]+)\?=/)
  return match ? Buffer.from(match[1], 'base64').toString('utf8') : header
}
const headerValue = (mime, name) => mime.split('\r\n').find((line) => line.startsWith(`${name}: `)).slice(name.length + 2)

test('objet accentué encodé en UTF-8 et décodable', () => {
  const mime = buildMimeMessage(base)
  assert.equal(decodeWord(headerValue(mime, 'Subject')), base.subject)
  assert.match(headerValue(mime, 'From'), /<olivier@gmail\.com>$/)
  assert.equal(headerValue(mime, 'To'), base.to)
})

test('corps texte et HTML présents, accents conservés', () => {
  const mime = buildMimeMessage({ ...base, text: 'Bonjour à l’équipe <RH>' })
  assert.match(mime, /multipart\/alternative/)
  const parts = mime.split(/\r\n\r\n/)
  const decoded = parts.map((part) => {
    try { return Buffer.from(part.split('\r\n--')[0].replace(/\r\n/g, ''), 'base64').toString('utf8') } catch { return '' }
  })
  assert.ok(decoded.some((part) => part === 'Bonjour à l’équipe <RH>'), 'texte brut')
  assert.ok(decoded.some((part) => part.includes('Bonjour à l’équipe &lt;RH&gt;')), 'HTML échappé')
})

test('pièce jointe : en-têtes et contenu identique après décodage', () => {
  const pdf = Buffer.from('%PDF-1.4 contenu de test — accentué')
  const mime = buildMimeMessage({ ...base, attachments: [{ filename: 'CV_Olivier_Atangana.pdf', contentType: 'application/pdf', base64: pdf.toString('base64') }] })
  assert.match(mime, /Content-Type: multipart\/mixed; boundary="([^"]+)"/)
  assert.match(mime, /Content-Disposition: attachment; filename="CV_Olivier_Atangana\.pdf"/)
  const boundaryName = mime.match(/multipart\/mixed; boundary="([^"]+)"/)[1]
  const attachmentPart = mime.split(`--${boundaryName}`).find((part) => part.includes('Content-Disposition: attachment'))
  const content = attachmentPart.split('\r\n\r\n')[1].replace(/\r\n/g, '')
  assert.deepEqual(Buffer.from(content, 'base64'), pdf)
  assert.ok(mime.trimEnd().endsWith(`--${boundaryName}--`))
})

test('lignes base64 limitées à 76 caractères', () => {
  const big = Buffer.alloc(5000, 7).toString('base64')
  const mime = buildMimeMessage({ ...base, attachments: [{ filename: 'a.pdf', contentType: 'application/pdf', base64: big }] })
  assert.ok(mime.split('\r\n').every((line) => line.length <= 998))
  const boundaryName = mime.match(/multipart\/mixed; boundary="([^"]+)"/)[1]
  const attachmentPart = mime.split(`--${boundaryName}`).find((part) => part.includes('filename="a.pdf"'))
  assert.ok(attachmentPart.split('\r\n\r\n')[1].trim().split('\r\n').every((line) => line.length <= 76))
})

test('destinataire invalide refusé', () => {
  assert.throws(() => buildMimeMessage({ ...base, to: 'pas-une-adresse' }), { code: 'INVALID_RECIPIENT' })
  assert.throws(() => buildMimeMessage({ ...base, to: 'a@b.cm\r\nBcc: x@y.z' }), { code: 'INVALID_RECIPIENT' })
})

test('injection d’en-tête dans l’objet neutralisée', () => {
  const mime = buildMimeMessage({ ...base, subject: 'Bonjour\r\nBcc: espion@x.com' })
  assert.ok(!/^Bcc:/m.test(mime))
})

test('pièces jointes trop lourdes refusées (413)', () => {
  const tooBig = 'A'.repeat(MAX_ATTACHMENTS_BASE64 + 4)
  assert.throws(
    () => buildMimeMessage({ ...base, attachments: [{ filename: 'gros.pdf', contentType: 'application/pdf', base64: tooBig }] }),
    { code: 'PAYLOAD_TOO_LARGE', status: 413 }
  )
})

test('message vide refusé', () => {
  assert.throws(() => buildMimeMessage({ ...base, text: '   ' }), { code: 'INVALID_BODY' })
})
