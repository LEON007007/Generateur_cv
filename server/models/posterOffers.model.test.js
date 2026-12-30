import test from 'node:test'
import assert from 'node:assert/strict'
import { deadlineOf, posterOffers, posterPay, posterTitle } from './posterOffers.model.js'

const NOW = Date.parse('2026-12-29T09:00:00Z')
const row = (id, fields = {}) => ({ id, title: 'Comptable', company: `Société ${id}`, city: 'Douala', url: `https://example.com/${id}`, source: 'X', description: '', expires_at: '2027-01-10', ...fields })

test('date limite : la plus proche entre le catalogue et l’annonce', () => {
  const read = (description, expires = null) => deadlineOf({ description, expires_at: expires }, NOW)
  assert.equal(read('Date limite de candidature : 2 janvier 2027. Merci', '2027-01-04'), '2027-01-02')
  assert.equal(read('envoyez au plus tard le lundi 4 janvier 2027 à 23h59', null), '2027-01-04')
  assert.equal(read('au plus tard le 1ᵉʳ janvier 2027 à 17h00'), '2027-01-01')
  assert.equal(read('Date limite : 1er janvier 2027'), '2027-01-01')
  assert.equal(read('Date limite : 30/12/2026 ou 31/12/2026'), '2026-12-30')
  assert.equal(read('Deadline for Applications January 6, 2027 Hardship', '2027-01-07'), '2027-01-06')
  assert.equal(read('transmise au plus tard 24 heures avant l’arrivée'), null)
  assert.equal(read('', '2027-01-08'), '2027-01-08')
})

test('titre de l’affiche : le poste seul', () => {
  assert.equal(posterTitle('SUNU Assurances recrute : Responsable Réseau'), 'Responsable Réseau')
  assert.equal(posterTitle('EDEN Consulting recherche un(e) Commis de salle et un(e) Réceptionniste'), 'Commis de salle et un Réceptionniste')
  assert.equal(posterTitle('Success Consults recherche des Formateurs PECB'), 'Formateurs PECB')
  assert.equal(posterTitle('SAASA B2E is looking for an Administrative Assistant (150 000 Fcfa)'), 'Administrative Assistant')
  assert.equal(posterTitle('Chauffeur Navette H/F'), 'Chauffeur Navette')
  assert.equal(posterTitle('Développeurs full stack. (THE BEST GROUP (TBG))'), 'Développeurs full stack')
  assert.equal(posterTitle('Unité de production'), 'Unité de production')
})

test('offres de l’affiche : ouvertes, précises, sans doublon, une par entreprise d’abord', () => {
  const ids = (rows) => posterOffers(rows, NOW).filter((offer) => offer.auto).map((offer) => offer.id)
  assert.deepEqual(ids([
    row('demain', { expires_at: '2026-12-30' }), row('sans-date', { expires_at: null }), row('ouverte'),
    row('liste', { title: 'Liste des banques qui recrutent' }), row('recrutement', { title: 'Recrutement FNE décembre 2026 : + 26 postes' }),
    row('plusieurs', { title: 'Vision recrute plusieurs profils' }), row('coupe', { title: 'dans la filière Commerciale' }), row('long', { title: 'A'.repeat(60) })
  ]), ['ouverte'])
  assert.deepEqual(ids([
    row('a1', { company: 'Guest' }), row('a2', { company: 'Guest', title: 'Directeur' }), row('b'), row('a3', { company: 'guest', title: 'COMPTABLE' })
  ]), ['a1', 'b', 'a2'])
  assert.deepEqual(Object.keys(posterOffers([row('x')], NOW)[0]), ['id', 'title', 'company', 'city', 'url', 'deadline', 'published', 'pay', 'small', 'auto'])
})

test('petits boulots : proposés sans date limite, avec le salaire et le quartier de l’annonce', () => {
  const [offer] = posterOffers([row('nounou', { title: 'Nounou résidente – Bonapriso, Douala (60 000 FCFA)', company: 'Domca Services', expires_at: null, published_at: '2026-12-28' })], NOW)
  assert.deepEqual(offer, { id: 'nounou', title: 'Nounou résidente', company: 'Domca Services', city: 'Bonapriso, Douala', url: 'https://example.com/nounou', deadline: null, published: '2026-12-28', pay: '60 000 F', small: true, auto: true })
  // Deux ménagères dans deux quartiers : deux annonces ; la même recopiée : une seule.
  const same = (id, place) => row(id, { title: `Ménagère – ${place}, Yaoundé`, company: '', city: 'Yaoundé', expires_at: null })
  assert.equal(posterOffers([same('m1', 'Olembé'), same('m2', 'Etoudi'), same('m3', 'Olembé')], NOW).length, 2)
  // Autre poste : le titre n'est coupé que devant la ville.
  assert.deepEqual(posterOffers([row('g', { title: 'Gérant de supérette – Yaoundé', city: 'Yaoundé' }), row('t', { title: 'Technicien – Froid', city: '' })], NOW).map(({ title }) => title), ['Gérant de supérette', 'Technicien – Froid'])
  assert.equal(posterPay({ description: 'Salaire de base : 65.000 FCFA par mois' }), '65 000 F')
  assert.equal(posterPay({ title: 'Nounou (140 000 à 150 000 FCFA)' }), '140 000 F')
  assert.equal(posterPay({ description: 'Appelez le 237 650 000 000. Chiffre d’affaires : 900 000 FCFA' }), '')
})
