import test from 'node:test'
import assert from 'node:assert/strict'
import { deadlineText, posterMessage } from './poster.js'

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
