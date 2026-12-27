import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport, rankForReport, reportHtml, selectOffers } from './matin.model.js'

const today = '2026-12-28'
const job = (id, fields = {}) => ({ id, title: 'Comptable', company: 'Wouri Finance', city: 'Douala', country: 'Cameroun', url: `https://example.com/${id}`, publishedAt: today, expiresAt: null, description: '', contactEmails: [], ...fields })
const settings = { country: 'Cameroun', city: 'Douala', remote: true }
const ids = (offers, options = {}) => selectOffers({ offers, settings, today, ...options }).map((offer) => offer.id)

test('dates : hier et aujourd’hui seulement, ni expirée, ni sans date, ni déjà signalée', () => {
  assert.deepEqual(ids([
    job('auj'), job('hier', { publishedAt: '2026-12-27' }), job('vieille', { publishedAt: '2026-12-26' }),
    job('sans-date', { publishedAt: null }), job('expiree', { expiresAt: '2026-12-27' }), job('fin-ce-soir', { expiresAt: today }), job('vue')
  ], { seen: new Set(['vue']) }), ['auj', 'hier', 'fin-ce-soir'])
})

test('lieu : ville, ville non précisée, autre pays, télétravail selon le choix', () => {
  const offers = [job('douala', { city: 'Douala - Akwa' }), job('yaounde', { city: 'Yaoundé' }), job('pays', { city: 'Cameroun' }),
    job('gabon', { city: 'Gabon', country: 'Gabon' }), job('distance', { city: 'Télétravail', country: 'International' })]
  assert.deepEqual(ids(offers), ['douala', 'pays', 'distance'])
  assert.deepEqual(ids(offers, { settings: { ...settings, city: 'YAOUNDE', remote: false } }), ['yaounde', 'pays'])
  assert.deepEqual(ids(offers, { settings: { ...settings, city: '', remote: false } }), ['douala', 'yaounde', 'pays'])
})

test('classement : note de l’IA, 50 au moins, dix offres au plus', async () => {
  const offers = Array.from({ length: 14 }, (_, i) => job(`o${i}`))
  const generate = async () => JSON.stringify({ r: offers.map((_, i) => [i, i === 0 ? 49 : 50 + i, 'ok']) })
  const result = await rankForReport({ cv: { personalInfo: { title: 'Comptable' } }, offers, generate })
  assert.equal(result.ai, true)
  assert.equal(result.offers.length, 10)
  assert.equal(result.offers[0].score, 63)
})

test('IA en panne : tri par mots-clés, signalé dans le rapport', async () => {
  const cv = { personalInfo: { title: 'Comptable' }, skills: [] }
  const result = await rankForReport({ cv, offers: [job('a'), job('b', { title: 'Maçon' })], generate: async () => { throw new Error('quota') } })
  assert.equal(result.ai, false)
  assert.deepEqual(result.offers.map((offer) => offer.id), ['a'])
  const report = buildReport({ settings, cv, ...result, sites: 14, appUrl: 'https://x' })
  assert.match(report.body, /IA était indisponible/)
  assert.doesNotMatch(report.body, /\/100/)
})

test('rapports : jour vide, sites en panne, tout en panne, CV supprimé', () => {
  const base = { settings, cv: {}, sites: 14, appUrl: 'https://x' }
  const vide = buildReport({ ...base, failed: ['emploicm'] })
  assert.equal(vide.title, 'Rien de nouveau pour vous aujourd’hui')
  assert.match(vide.body, /13 sites lus.*Douala et télétravail/s)
  assert.match(vide.body, /n'ont pas répondu : Emploi\.cm/)
  assert.match(vide.body, /https:\/\/x\/candidatures\?onglet=matin/)
  assert.match(buildReport({ ...base, failed: Array(8).fill('fne') }).body, /6 sites sur 14 ont répondu/)
  const panne = buildReport({ ...base, failed: Array(14).fill('fne') })
  assert.match(panne.title, /n’ont pas répondu/)
  assert.doesNotMatch(panne.body, /aucune nouvelle offre/)
  assert.match(buildReport({ ...base, cv: undefined }).title, /Choisissez un CV/)
  assert.equal(buildReport({ ...base, offers: [job('a', { score: 90 })] }).title, 'Ce matin : une nouvelle offre pour vous')
})

test('e-mail mis en page : textes des annonces échappés, offre prévue signalée, boutons', () => {
  const offers = [job('a', { score: 91, title: 'Chef <script>alert(1)</script>', contactEmails: [] }), job('b', { score: 70 })]
  const report = buildReport({ settings, cv: {}, offers, sites: 14, failed: ['fne'], appUrl: 'https://x' })
  const html = reportHtml({ report, offers, planned: [offers[0]], mode: 'live' })
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /Candidature prévue aujourd’hui/)
  assert.match(html, /À vous de postuler/)
  assert.match(html, /href="https:\/\/x\/candidatures\?onglet=matin"/)
  assert.doesNotMatch(html, /1\. Chef/)
})
