import test from 'node:test'
import assert from 'node:assert/strict'
import { findOffers, isSmallJob } from './smallJobs.js'

test('petits boulots reconnus au titre, sans les postes de bureau', () => {
  for (const title of ['Nounou résidente – Bonapriso', 'FEMME DE MÉNAGE À DOUALA', 'Agents d’entretien à Buea', 'Gardien de chantier', 'Serveuse-caissière', 'Commis de cuisine', 'Chauffeurs permis B', 'Manœuvres', 'Security Guard', '2 agents de sécurité de nuit', 'Coiffeuse femmes', 'Dix hôtesses à Douala']) assert.ok(isSmallJob(title), title)
  for (const title of ['Comptable', 'Responsable sécurité des systèmes', 'Agent de sécurité informatique', 'Cartographie auprès des réfugiés et hôtes', 'Formateur en coiffure', 'Superviseur des chauffeurs', 'Commercial', 'Agence de placement de nounous', 'Database driver developer consultant', '']) assert.ok(!isSmallJob(title), title)
})

test('recherche par métier : tous les mots, singulier ou pluriel, accents ignorés', () => {
  const offers = [{ title: 'Serveuses – Mendong', company: '', city: 'Yaoundé' }, { title: 'Serveur', company: 'Krol K', city: 'Douala' }, { title: 'Comptable', company: '', city: 'Yaoundé' }]
  assert.deepEqual(findOffers(offers, 'serveur').length, 2)
  assert.deepEqual(findOffers(offers, 'serveurs yaounde'), [offers[0]])
  assert.deepEqual(findOffers(offers, '  '), [])
})
