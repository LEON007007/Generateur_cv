import test from 'node:test'
import assert from 'node:assert/strict'
import { deadlineText, posterMessage } from './poster.js'

const NOW = new Date('2026-12-29T09:00:00Z')
const offer = { title: 'Comptable ', company: 'Wouri Finance', city: 'Douala', url: 'https://example.com/1', deadline: '2027-01-01' }

test('message de l’affiche : poste en gras, date limite, lien, rappel et adresse du site', () => {
  assert.equal(posterMessage([offer, { ...offer, title: 'Secrétaire', company: '', city: 'Garoua', deadline: '2027-01-08' }], 'https://site.test', NOW), [
    '📌 *2 offres à saisir* (29 décembre 2026)',
    '1️⃣ *Comptable*, Wouri Finance, Douala. Jusqu’au 1er janvier\nhttps://example.com/1',
    '2️⃣ *Secrétaire*, Garoua. Jusqu’au 8 janvier\nhttps://example.com/1',
    '⚠️ Ne paie jamais pour obtenir un emploi.',
    '📄 Pas encore de CV ? Crée-le gratuitement : https://site.test'
  ].join('\n\n'))
  assert.equal(deadlineText('2027-02-28'), '28 février')
})
