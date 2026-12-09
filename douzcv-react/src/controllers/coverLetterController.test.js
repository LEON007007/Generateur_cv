import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildClosingPrompt, buildOfferLetterPrompt, cleanClosing, ensureLetterStructure, offerToLetterFields, parseOfferLetter } from './coverLetterController.js'

const cv = {
  personalInfo: { firstName: 'Awa', lastName: 'Mbarga', title: 'Comptable' },
  experiences: [{ title: 'Comptable', company: 'Cabinet Alpha', startDate: '2020', endDate: '2024', description: 'Tenue des comptes' }],
  education: [],
  skills: ['Sage'],
  languages: [],
  selectedTemplate: "L'Exécutif"
}
const offer = { title: 'Comptable', company: 'Brasseries du Sud', city: 'Douala', description: 'a'.repeat(5000) }

test('buildOfferLetterPrompt contient l’offre et interdit d’inventer le destinataire', () => {
  const prompt = buildOfferLetterPrompt(cv, offer)
  assert.match(prompt, /Comptable/)
  assert.match(prompt, /Brasseries du Sud/)
  assert.match(prompt, /N'invente aucun destinataire/)
  assert.match(prompt, /Awa Mbarga|Mbarga/)
  assert.ok(!prompt.includes('a'.repeat(4001)))
  assert.ok(prompt.includes('a'.repeat(4000)))
})

test('parseOfferLetter lit un bloc JSON', () => {
  const parsed = parseOfferLetter('```json\n{"recipientName":" M. Paul Ndi, Directeur Général ","body":" Texte "}\n```')
  assert.deepEqual(parsed, { companyName: '', recipientName: 'M. Paul Ndi, Directeur Général', recipientAddress: '', jobReference: '', body: 'Texte' })
})

test('parseOfferLetter refuse un corps vide', () => {
  assert.throws(() => parseOfferLetter('{"body":""}'), /L’IA n’a pas rédigé la lettre/)
})

test('offerToLetterFields remplit l’objet et l’extrait', () => {
  const fields = offerToLetterFields(offer, { companyName: '', recipientName: '', recipientAddress: '', jobReference: '', body: 'Texte' })
  assert.equal(fields.subject, 'Candidature au poste de Comptable')
  assert.equal(fields.companyName, 'Brasseries du Sud')
  assert.equal(fields.jobTitle, 'Comptable')
  assert.ok(fields.jobDescription.length <= 4000)
  assert.equal(fields.body, 'Texte')
})

const parsed = (fields) => ({ companyName: '', recipientName: '', recipientAddress: '', jobReference: '', body: 'Texte', ...fields })
const realOffer = {
  title: 'Stagiaire en comptabilité',
  company: 'Une entreprise',
  description: 'OFFRE DE RECRUTEMENT\nEntreprise : ASSADOGHY GROUP\nLieu : Abidjan, Cocody Angré\nPoste : Stagiaire en comptabilité\nDossier à adresser à Monsieur le Directeur Général, BP 1234 Douala. Référence : GF_122026.'
}

test('offerToLetterFields écarte un destinataire absent de l’annonce', () => {
  const fields = offerToLetterFields({ ...realOffer, description: 'OFFRE DE RECRUTEMENT. Poste : Stagiaire.' }, parsed({ recipientName: 'Responsable du recrutement' }))
  assert.equal(fields.recipientName, '')
})

test('offerToLetterFields garde un destinataire et une adresse présents dans l’annonce', () => {
  const fields = offerToLetterFields(realOffer, parsed({ recipientName: 'Monsieur le Directeur Général', recipientAddress: 'BP 1234 Douala' }))
  assert.equal(fields.recipientName, 'Monsieur le Directeur Général')
  assert.equal(fields.recipientAddress, 'BP 1234 Douala')
})

test('offerToLetterFields écarte une référence absente ou qui n’est que le titre', () => {
  assert.equal(offerToLetterFields(realOffer, parsed({ jobReference: 'STAGIAIRE EN COMPTABILITÉ' })).jobReference, '')
  assert.equal(offerToLetterFields(realOffer, parsed({ jobReference: 'REF-99' })).jobReference, '')
  assert.equal(offerToLetterFields(realOffer, parsed({ jobReference: 'GF_122026' })).jobReference, 'GF_122026')
})

test('offerToLetterFields remplace une entreprise générique par celle de l’annonce', () => {
  assert.equal(offerToLetterFields(realOffer, parsed({ companyName: 'ASSADOGHY GROUP' })).companyName, 'ASSADOGHY GROUP')
  assert.equal(offerToLetterFields(realOffer, parsed({ companyName: 'Société Inventée' })).companyName, 'Une entreprise')
  assert.equal(offerToLetterFields({ ...realOffer, company: 'UCB' }, parsed({ companyName: 'ASSADOGHY GROUP' })).companyName, 'UCB')
})

test('ensureLetterStructure laisse vide un destinataire non renseigné (la formule d’appel, elle, est complétée)', () => {
  const letter = ensureLetterStructure({ recipientName: '', salutation: '' }, cv.personalInfo)
  assert.equal(letter.recipientName, '')
  assert.equal(letter.salutation, 'Madame, Monsieur,')
})

test('cleanClosing garde une seule phrase sans guillemets', () => {
  assert.equal(cleanClosing('« Je vous prie d’agréer, Madame, Monsieur, mes salutations. »\n\nSignature'), 'Je vous prie d’agréer, Madame, Monsieur, mes salutations.')
  assert.equal(cleanClosing('- "Veuillez agréer, Monsieur le Directeur, mes respects."'), 'Veuillez agréer, Monsieur le Directeur, mes respects.')
  assert.equal(cleanClosing(''), '')
})

test('buildClosingPrompt reprend la formule d’appel et écarte la formule actuelle', () => {
  const prompt = buildClosingPrompt({ salutation: 'Monsieur le Directeur,', companyName: 'Brasseries du Sud' }, 'Ancienne formule.')
  assert.match(prompt, /Monsieur le Directeur,/)
  assert.match(prompt, /Brasseries du Sud/)
  assert.match(prompt, /à ne pas répéter : Ancienne formule\./)
})
