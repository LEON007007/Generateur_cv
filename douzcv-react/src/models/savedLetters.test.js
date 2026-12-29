import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adaptLetter, isLetterSaved, letterSender, saveProposal, suggestLetterTitle } from './savedLetters.js'

const letter = {
  companyName: 'AB (Douala)', jobTitle: 'Comptable', recipientName: 'M. Ndi', recipientAddress: 'Akwa', salutation: 'Monsieur Ndi,',
  subject: 'Poste chez AB (Douala)', body: 'AB (Douala) recrute. J’aime AB (Douala), pas ABonnement.', closing: 'Recevez, Monsieur Ndi…',
  letterDate: '2026-01-02', jobDescription: 'Annonce', signatureImagePath: 'u/s.png'
}

test('adaptLetter change l’entreprise partout et retire l’ancien destinataire', () => {
  const copy = adaptLetter(letter, { company: 'Banque $& Fils', title: 'Caissier' })
  assert.equal(copy.body, 'Banque $& Fils recrute. J’aime Banque $& Fils, pas ABonnement.')
  assert.equal(copy.subject, 'Candidature au poste de Caissier')
  assert.deepEqual([copy.companyName, copy.recipientName, copy.recipientAddress, copy.salutation, copy.closing, copy.letterDate, copy.jobDescription], ['Banque $& Fils', '', '', '', '', '', ''])
  assert.equal(copy.signatureImagePath, 'u/s.png')
  assert.equal(letter.companyName, 'AB (Douala)')
})

test('adaptLetter sans entreprise garde le texte', () => {
  assert.equal(adaptLetter(letter).body, letter.body)
  assert.equal(adaptLetter({ body: 'Texte' }, { company: 'MTN' }).body, 'Texte')
})

test('saveProposal ne remplace pas la lettre d’une autre entreprise', () => {
  const savedAs = { id: 'l1', title: 'Lettre – Orange', company: 'Orange' }
  assert.equal(saveProposal({ companyName: 'Orange', savedAs }).id, 'l1')
  assert.deepEqual(saveProposal({ companyName: 'MTN', savedAs }), { id: null, title: 'Lettre – MTN', otherCompany: 'Orange' })
  assert.equal(saveProposal({ jobTitle: 'Comptable' }).title, 'Lettre – Comptable')
  assert.equal(suggestLetterTitle(), 'Ma lettre')
})

test('isLetterSaved repère un texte modifié', () => {
  const letters = [{ id: 'l1', coverLetter: { body: 'Bonjour' } }]
  assert.ok(isLetterSaved({ body: '' }, letters))
  assert.ok(isLetterSaved({ body: 'Bonjour', savedAs: { id: 'l1' } }, letters))
  assert.ok(!isLetterSaved({ body: 'Bonsoir', savedAs: { id: 'l1' } }, letters))
  assert.ok(!isLetterSaved({ body: 'Bonjour' }, letters))
})

test('letterSender garde les coordonnées de la lettre quand le CV est vide', () => {
  const sender = { firstName: 'Awa', lastName: 'Mbarga' }
  assert.equal(letterSender({ firstName: '', avatar: 'x' }, { sender }).firstName, 'Awa')
  assert.equal(letterSender({ firstName: 'Paul' }, { sender }).firstName, 'Paul')
})
