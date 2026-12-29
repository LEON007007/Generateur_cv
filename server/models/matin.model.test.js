import test from 'node:test'
import assert from 'node:assert/strict'
import { applyPause, buildReport, morningPush, pickOffers, rankForReport, reportHtml, selectOffers } from './matin.model.js'

const today = '2026-12-28'
const job = (id, fields = {}) => ({ id, title: 'Comptable', company: 'Wouri Finance', city: 'Douala', country: 'Cameroun', url: `https://example.com/${id}`, publishedAt: today, expiresAt: null, description: '', contactEmails: [], ...fields })
const settings = { country: 'Cameroun', city: 'Douala', remote: true }
const pick = (offers, options = {}) => selectOffers({ offers, settings, today, ...options })
const ids = (offers) => offers.map((offer) => offer.id)

test('dates : encore ouverte et publiée depuis deux semaines, jamais sans date', () => {
  assert.deepEqual(ids(pick([
    job('auj'), job('noel', { publishedAt: '2026-12-25' }), job('limite', { publishedAt: '2026-12-14' }), job('vieille', { publishedAt: '2026-12-13' }),
    job('sans-date', { publishedAt: null }), job('expiree', { expiresAt: '2026-12-27' }), job('fin-ce-soir', { expiresAt: today })
  ])), ['auj', 'noel', 'limite', 'fin-ce-soir'])
})

test('lieu : la ville et le pays choisis sont « près », le reste est montré sans y postuler ; télétravail selon le choix', () => {
  const offers = [job('douala', { city: 'Douala - Akwa' }), job('yaounde', { city: 'Yaoundé' }), job('pays', { city: 'Cameroun' }),
    job('gabon', { city: 'Gabon', country: 'Gabon' }), job('distance', { city: 'Télétravail', country: 'International' })]
  const near = (options) => ids(pick(offers, options).filter((offer) => offer.near))
  assert.equal(pick(offers).length, 5)
  assert.deepEqual(near(), ['douala', 'pays', 'distance'])
  assert.deepEqual(near({ settings: { ...settings, city: 'YAOUNDE', remote: false } }), ['yaounde', 'pays'])
  assert.deepEqual(near({ settings: { ...settings, city: '', remote: false } }), ['douala', 'yaounde', 'pays'])
  assert.equal(pick(offers, { settings: { ...settings, remote: false } }).length, 4)
})

test('offres du rapport : ce que douzCv en fait, et une offre déjà montrée ne revient que si une candidature part', () => {
  const mail = { description: 'CV à rh@wourifinance.cm', contactEmails: ['rh@wourifinance.cm'], near: true, score: 90 }
  const ranked = [
    job('part', mail), job('valider', mail), job('plus-tard', { ...mail, description: 'CV à rh@agl.cm', contactEmails: ['rh@agl.cm'] }), job('meme', mail), job('sans-mail', { near: true, score: 90 }), job('moyenne', { ...mail, score: 60 }),
    job('ailleurs', { ...mail, near: false }), job('faite', mail), job('argent', { ...mail, description: `${mail.description}. Frais de dossier : 5 000 FCFA` }), job('vue', mail)
  ]
  const seen = new Set(['part', 'vue'])
  const options = { ranked, seen, planned: [{ ...ranked[0], to: 'RH@wourifinance.cm' }], review: [ranked[1]], applied: new Set([`https://example.com/faite`]) }
  assert.deepEqual(pickOffers({ ...options, canApply: true }).map((offer) => [offer.id, offer.plan]), [
    ['part', 'auto'], ['valider', 'review'], ['plus-tard', 'later'], ['meme', 'same'], ['sans-mail', 'mail'], ['moyenne', 'score'], ['ailleurs', 'place'], ['faite', 'done'], ['argent', 'scam']
  ])
  assert.deepEqual(pickOffers({ ranked: [ranked[2], ranked[4]] }).map((offer) => offer.plan), ['', ''])
  assert.equal(pickOffers({ ranked: Array.from({ length: 14 }, (_, i) => job(`o${i}`)) }).length, 10)
})

test('classement : note de l’IA, 50 au moins, l’offre la plus proche d’ici d’abord', async () => {
  const offers = Array.from({ length: 14 }, (_, i) => job(`o${i}`, { near: i !== 13 }))
  const generate = async () => JSON.stringify({ r: offers.map((_, i) => [i, i === 0 ? 49 : 50 + i, 'ok']) })
  const result = await rankForReport({ cv: { personalInfo: { title: 'Comptable' } }, offers, generate })
  assert.equal(result.ai, true)
  assert.equal(result.offers.length, 13)
  assert.deepEqual([result.offers[0].score, result.offers[0].reason, result.offers.at(-1).score], [62, 'ok', 63])
})

test('classement : une offre où douzCv peut écrire est toujours notée, même derrière 100 offres plus proches par mots-clés', async () => {
  const direct = job('direct', { title: 'Gestion financière', near: true, description: 'CV à rh@wourifinance.cm', contactEmails: ['rh@wourifinance.cm'] })
  const offers = [...Array.from({ length: 100 }, (_, i) => job(`o${i}`, { near: true })), direct]
  const generate = async ({ prompt }) => JSON.stringify({ r: JSON.parse(prompt.split('OFFRES:\n')[1]).map(({ n }) => [n, 80, 'ok']) })
  const result = await rankForReport({ cv: { personalInfo: { title: 'Comptable' } }, offers, generate })
  assert.ok(result.offers.some(({ id }) => id === 'direct'))
  assert.equal(result.offers.length, 91)
})

test('IA en panne : tri par mots-clés, signalé dans le rapport', async () => {
  const cv = { personalInfo: { title: 'Comptable' }, skills: [] }
  const result = await rankForReport({ cv, offers: [job('a'), job('b', { title: 'Maçon' })], generate: async () => { throw new Error('quota') } })
  assert.equal(result.ai, false)
  assert.deepEqual(result.offers.map((offer) => offer.id), ['a'])
  const report = buildReport({ settings, ...result, sites: 14, appUrl: 'https://x' })
  assert.match(report.body, /IA était indisponible/)
  assert.doesNotMatch(report.body, /\/100/)
})

test('rapports : jour vide, sites en panne, tout en panne', () => {
  const base = { settings, sites: 14, appUrl: 'https://x' }
  const vide = buildReport({ ...base, open: 214, failed: ['MediaCongo'] })
  assert.equal(vide.title, 'Rien de nouveau pour vous aujourd’hui')
  assert.match(vide.body, /13 sites lus et 214 annonces ouvertes.*Douala et télétravail/s)
  assert.match(vide.body, /1 site sans réponse, relu demain\./)
  assert.doesNotMatch(vide.body, /MediaCongo/)
  assert.match(vide.body, /https:\/\/x\/candidatures\?onglet=matin/)
  assert.match(buildReport({ ...base, failed: Array(8).fill('fne') }).body, /6 sites sur 14 ont répondu/)
  const panne = buildReport({ ...base, failed: Array(14).fill('fne') })
  assert.match(panne.title, /n’ont pas répondu/)
  assert.doesNotMatch(panne.body, /aucune nouvelle offre/)
  assert.equal(buildReport({ ...base, offers: [job('a', { score: 90 })] }).title, 'Ce matin : une offre pour vous')
})

test('pas de candidature ce matin : le rapport dit pourquoi, offre par offre', () => {
  const offers = [job('a', { plan: 'mail' }), job('b', { plan: 'mail' }), job('c', { plan: 'score' })]
  const { body } = buildReport({ settings, offers, sites: 14, appUrl: 'https://x', apply: { mode: 'live', planned: [], review: [], sent: [], pause: '' } })
  assert.match(body, /2 ne donnent pas l’e-mail du recruteur ; 1 est un peu loin de votre CV/)
})

test('e-mail mis en page : textes des annonces échappés, offre prévue signalée, pays voisins à part, boutons', () => {
  const offers = [job('a', { score: 91, title: 'Chef <script>alert(1)</script>', reason: '<b>même métier</b>', plan: 'auto', near: true, source: 'MinaJobs' }), job('b', { score: 70, plan: 'place', near: false, publishedAt: '2026-12-25' })]
  const report = buildReport({ settings, offers, sites: 14, failed: ['FNE'], appUrl: 'https://x' })
  const html = reportHtml({ report, offers, mode: 'live', stats: { read: 13, sites: 14, open: 214 }, today, appUrl: 'https://x' })
  assert.doesNotMatch(html, /<script>|<b>même/)
  assert.match(html, /Nous postulons pour vous aujourd’hui.*Chef &lt;script&gt;/s)
  assert.match(html, /Ailleurs et dans les pays voisins.*>Comptable</s)
  assert.match(html, /Publiée il y a 3 jours/)
  // Les sites lus ne sont jamais nommés : la personne voit des offres, pas des sources.
  assert.doesNotMatch(html + report.body, /FNE|MinaJobs/)
  assert.match(html, /13\/14/)
  assert.match(html, /href="https:\/\/x\/candidatures\?onglet=matin"/)
  assert.doesNotMatch(html, /1\. Chef/)
})

test('candidatures en pause après 48 h sans visite, pas avant', () => {
  const now = Date.now()
  const pauseAfter = (hours) => applyPause({ apply_failures: 0, pdf_for: 'v1', last_seen_at: new Date(now - hours * 3600000).toISOString() }, 'v1', now)
  assert.equal(pauseAfter(47), '')
  assert.match(pauseAfter(49), /pas ouvert douzCv depuis 48 h/)
})

test('notification du matin : une seule, la plus utile, et jamais pour rien', () => {
  const now = Date.parse('2026-12-28T06:00:00Z')
  const offer = { title: 'Comptable', company: 'Wouri Finance' }
  const push = (hours, fields = {}) => morningPush({ offers: [], review: [], applying: true, pause: hours > 48 ? 'absence' : '', settings: { apply_failures: 0, last_seen_at: new Date(now - hours * 3600000).toISOString() }, ...fields }, now)
  assert.equal(push(2), null)
  assert.equal(push(2, { review: [offer], offers: [offer] }).title, 'Une candidature attend votre accord')
  assert.match(push(30, { review: [offer, { title: 'Caissier', company: '' }] }).body, /^Comptable, Wouri Finance ; Caissier\. /)
  assert.equal(push(42, { offers: [offer] }).title, 'Vos envois s’arrêtent dans 6 h')
  assert.equal(push(50).title, 'Vos envois automatiques sont en pause')
  // Pause déjà annoncée la veille, ou envois éteints : pas de rappel chaque jour.
  assert.equal(push(74), null)
  assert.equal(push(30, { applying: false }), null)
  // En pause pour une autre raison : ne pas promettre que les envois continuent.
  assert.equal(push(30, { pause: 'votre CV a changé' }), null)
  assert.deepEqual([push(2, { offers: [offer] }).title, push(2, { offers: [offer, offer, offer] }).title], ['Une offre pour vous ce matin', '3 offres pour vous ce matin'])
})
