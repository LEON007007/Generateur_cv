import test from 'node:test'
import assert from 'node:assert/strict'
import { parseEmploisCameroun, parseJobCameroun, parseTaf4all, parseTaf4allDetail, plainTitle, taf4allPages, TAF4ALL_COUNTRIES } from './jobSourcesPetits.model.js'

const pick = (item, ...keys) => keys.map((key) => item[key])

test('Taf4All : liste, employeur caché, fausse date limite et consigne du site retirées', () => {
  const jobs = [{ id: 7, title: 'Nounou – Damas, Yaoundé (50 000 FCFA)', company: 'Incognito', city: 'Yaoundé', published_at: '2026-12-30T08:00:00Z', expires_at: '2027-02-28' }, { id: 8, title: 'Gardien', company: 'Aurel', city: null, published_at: '2026-12-28' }]
  const page = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { jobs } } })}</script>`
  const [nounou, gardien] = parseTaf4all(page, 'Cameroun')
  assert.deepEqual(pick(nounou, 'id', 'url', 'company', 'city', 'country', 'publishedAt', 'expiresAt'), ['taf4all_7', 'https://www.taf4all.fr/offre/7', '', 'Yaoundé', 'Cameroun', '2026-12-30', null])
  assert.deepEqual(pick(gardien, 'company', 'city'), ['Aurel', 'Cameroun'])
  const posting = { '@graph': [{ '@type': 'Organization' }, { '@type': 'JobPosting', title: 'Nounou', datePosted: '2026-12-30', validThrough: '2027-02-28', description: '<p>[À PROPOS DU POSTE]</p><p>Garde de deux enfants.</p><p>[Cliquez sur le bouton Postuler pour voir le contact]</p>' }] }
  const detail = parseTaf4allDetail(`<script type="application/ld+json">${JSON.stringify(posting)}</script>`)
  assert.deepEqual(pick(detail, 'description', 'expiresAt'), ['À PROPOS DU POSTE\nGarde de deux enfants.', null])
})

test('Taf4All : deux pages par lecture, tous les pays voisins à tour de rôle', () => {
  // Même heure chaque jour, comme la lecture automatique du matin.
  const rounds = [0, 1, 2, 3, 4, 5, 6, 7].map((day) => taf4allPages(day * 86400000).map(([, country]) => country))
  assert.ok(rounds.every(([home, ...others]) => home === 'Cameroun' && others.length === 1))
  assert.equal(new Set(rounds.flat()).size, TAF4ALL_COUNTRIES.length)
})

test('Job Cameroun : poste seul, ville sans le quartier, date écrite ou « Il y a »', () => {
  const card = (id, title, time) => `<a class="offre-card" href="/offre/${id}-x"><span class="offre-time">${time}</span><h3>${title}</h3><p class="offre-card-desc">Logée</p><div class="offre-meta"><span>📍 Douala — Logbessou</span></div></a>`
  const list = parseJobCameroun(card(1, 'Recrutement d&#039;une nounou résidente à Logbessou, Douala.', 'Il y a 2 jour(s)') + card(2, 'Krol K recrute des serveurs', '28/11/2026') + card(3, 'Livreur', 'Il y a 9h'), Date.UTC(2026, 11, 30, 12))
  assert.deepEqual(list.map((item) => pick(item, 'id', 'title', 'company', 'city', 'publishedAt')), [
    ['jobcameroun_1', 'Nounou résidente à Logbessou, Douala', '', 'Douala', '2026-12-28'],
    ['jobcameroun_2', 'Serveurs', 'Krol K', 'Douala', '2026-11-28'],
    ['jobcameroun_3', 'Livreur', '', 'Douala', '2026-12-30']
  ])
  assert.deepEqual(plainTitle('EDEN Consulting recherche un(e) Commis de salle'), { company: 'EDEN Consulting', title: 'Commis de salle' })
  assert.equal(plainTitle('Recrutement d’un cuisinier ou d’une cuisinière à Bamenda').title, 'Cuisinier ou une cuisinière à Bamenda')
})

test('EmploisCameroun : numéro, ville et date de la liste', () => {
  const [offer] = parseEmploisCameroun('<article class="job-card"><h2><a href="/offre/42/chauffeur/">Recrutement d’un chauffeur à Douala</a></h2><p class="job-meta"><span class="badge">23/12/2026</span></p></article>')
  assert.deepEqual(pick(offer, 'id', 'title', 'city', 'country', 'publishedAt', 'url'), ['emploiscameroun_42', 'Chauffeur à Douala', 'Douala', 'Cameroun', '2026-12-23', 'https://emploiscameroun.com/offre/42/chauffeur/'])
})
