import assert from 'node:assert/strict'
import test from 'node:test'
import { extractInternship, extractJobDetails, isInternship } from './jobDetailsController.js'
import { rankOffers } from './offerRanking.js'

const stage = (description, title = 'Stagiaire comptable') => extractInternship({ title, description })

test('un stage se reconnaît à son titre ou à son contrat, jamais au texte de l’annonce', () => {
  for (const title of ['Stagiaire comptable', 'INTÉGRATEUR (STAGE PRÉ-EMPLOI)', '03 stages professionnels – Douala', 'Business Analyst Interns', 'Finance Internship', 'Alternance Comptabilité H/F']) assert.equal(isInternship({ title }), true, title)
  assert.equal(isInternship({ title: 'Responsable commercial', contractType: 'STAGE' }), true)
  for (const title of ['Comptable', 'Internal Auditor', 'Stage Manager', 'Early-stage Product Lead', 'Assistant MEAL – Redevabilité et Apprentissage', 'International Sales']) assert.equal(isInternship({ title }), false, title)
  assert.equal(extractJobDetails({ title: 'Comptable', description: 'Lire aussi : Stages rémunérés au Cameroun, 100 000 FCFA' }).internship, null)
})

test('rémunération : oui avec le montant, non, ou rien d’écrit', () => {
  const pay = (text) => { const { paid, amount } = stage(text); return [paid, amount] }
  assert.deepEqual(pay('· Indemnité : 100 000 F CFA par mois'), [true, '100 000 F CFA par mois'])
  assert.deepEqual(pay('*Indemnité de stage : 100.000 Francs CFA*'), [true, '100.000 Francs CFA'])
  assert.deepEqual(pay('Rémunération mensuelle de 50 000 à 75 000 FCFA'), [true, '50 000 à 75 000 FCFA par mois'])
  assert.deepEqual(pay('Stages rémunérés (jusqu’à 100 000 FCFA/mois)'), [true, 'jusqu’à 100 000 FCFA par mois'])
  assert.deepEqual(pay('A monthly stipend of KES 20,000 is provided'), [true, 'KES 20,000 par mois'])
  assert.deepEqual(pay('• Indemnité : Selon la grille interne.'), [true, 'selon la grille interne'])
  assert.deepEqual(pay('• Type de contrat : Stage professionnel rémunéré'), [true, ''])
  for (const text of ['Stage non rémunéré de 3 mois', 'Ce stage ne sera pas rémunéré', 'Aucune indemnité n’est prévue', 'This is an unpaid internship']) assert.deepEqual(pay(text), [false, ''], text)
  // Un montant qui n'est pas celui du stage ne devient pas une paie.
  assert.deepEqual(pay('Frais de dossier : 5 000 FCFA\nEntreprise au capital de 10 000 000 FCFA'), [null, ''])
})

test('période : durée et début, sans confondre avec l’expérience demandée', () => {
  const duration = (text) => stage(text).duration
  assert.equal(duration('Durée du stage : 03 mois ;'), '3 mois')
  assert.equal(duration('Contrat : stage de 6 mois, à temps plein'), '6 mois')
  assert.equal(duration('huit (08) stagiaires pour une durée de six (06) mois'), '6 mois')
  assert.equal(duration('Durée : 3 à 6 mois renouvelable'), '3 à 6 mois')
  assert.equal(duration('A 3-month internship in Nairobi'), '3 mois')
  assert.equal(duration('Un premier stage ou 6 mois d’expérience minimum'), '')
  assert.equal(stage('Date de début : 12 janvier 2027').start, '12 janvier 2027')
  assert.equal(stage('Prise de fonction : immédiate').start, 'Dès que possible')
  assert.equal(stage('Date limite : 12 janvier 2027').start, '')
})

test('type, rythme, embauche ; un article qui regroupe plusieurs stages ne promet rien', () => {
  const found = stage('Horaires : temps plein. Une possibilité d’embauche pourra être envisagée. Attestation de stage remise.', 'Intégrateur (stage pré-emploi)')
  assert.deepEqual([found.kind, found.rhythm, found.hiring, found.certificate], ['Pré-emploi', 'Temps plein', true, true])
  assert.equal(stage('Stage académique ou stage de perfectionnement').kind, 'Académique, Perfectionnement')
  assert.equal(stage('Contrat : stage ou alternance').kind, '')
  const list = stage('9. CUF : stages rémunérés, 100 000 FCFA/mois, durée de six mois', 'Stages au Cameroun : toutes les offres disponibles')
  assert.deepEqual([list.isList, list.paid, list.amount, list.duration], [true, null, '', ''])
})

test('les stages du métier sont notés même quand 90 offres passent devant', async () => {
  const offers = [
    ...Array.from({ length: 95 }, (_, i) => ({ id: `o${i}`, title: 'Comptable', description: 'Excel Sage' })),
    { id: 'stage', title: 'Stagiaire comptable' }, { id: 'loin', title: 'Stagiaire cuisinier' }
  ]
  let sent
  await rankOffers({ cv: { personalInfo: { title: 'Comptable' }, skills: ['Excel', 'Sage'] }, offers, generate: async ({ prompt }) => { sent = JSON.parse(prompt.split('OFFRES:\n')[1]); return '{"r":[[90,70,"ok"]]}' } })
  assert.equal(sent.length, 91)
  assert.deepEqual([sent[90].poste, sent[90].stage, sent[0].stage], ['Stagiaire comptable', true, undefined])
})
