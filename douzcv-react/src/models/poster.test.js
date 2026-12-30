import test from 'node:test'
import assert from 'node:assert/strict'
import { deadlineText, noteText, offerNote, posterMessage } from './poster.js'

const NOW = new Date('2026-12-29T09:00:00Z')
const offer = { title: 'Comptable ', company: 'Wouri Finance', city: 'Douala', url: 'https://example.com/1', deadline: '2027-01-01' }

test('message de l’affiche : poste en gras, date limite, lien, rappel, chaîne, puis adresse du site dès la sortie', () => {
  assert.equal(posterMessage([offer, { ...offer, title: 'Secrétaire', company: '', city: 'Garoua', deadline: '2027-01-08' }], 'https://site.test', NOW), [
    '📌 *2 offres à saisir* (29 décembre 2026)',
    '1️⃣ *Comptable*, Wouri Finance, Douala. Jusqu’au 1er janvier\nhttps://example.com/1',
    '2️⃣ *Secrétaire*, Garoua. Jusqu’au 8 janvier\nhttps://example.com/1',
    '⚠️ Ne paie jamais pour obtenir un emploi.',
    '🔔 Abonne-toi à *DouzJobs 237* pour recevoir les prochaines offres.',
    '📱 L’application douzCv arrive le 10 janvier : ton CV gratuit, sur ton téléphone.'
  ].join('\n\n'))
  assert.doesNotMatch(posterMessage([offer], 'https://site.test', new Date('2027-01-09T22:59:00Z')), /site\.test/)
  assert.match(posterMessage([offer], 'https://site.test', new Date('2027-01-09T23:00:00Z')), /Crée-le gratuitement : https:\/\/site\.test$/)
  assert.equal(deadlineText('2027-02-28'), '28 février')
})

test('petits boulots : le salaire ou le jour de publication remplace la date limite', () => {
  const nounou = { title: 'Nounou', company: '', city: 'Bonapriso, Douala', url: 'https://example.com/2', deadline: null, published: '2026-12-28', pay: '60 000 F', small: true }
  assert.deepEqual([nounou, { ...nounou, pay: '' }, { ...nounou, deadline: '2027-01-08' }].map(offerNote), [['salaire', '60 000 F'], ['publiée le', '28 décembre'], ['jusqu’au', '8 janvier']])
  assert.equal(noteText(nounou), 'Salaire : 60 000 F, publiée le 28 décembre')
  assert.match(posterMessage([nounou, nounou], '', NOW), /^📌 \*2 petits boulots à saisir\*/)
  assert.match(posterMessage([nounou, offer], '', NOW), /^📌 \*2 offres à saisir\*/)
})
