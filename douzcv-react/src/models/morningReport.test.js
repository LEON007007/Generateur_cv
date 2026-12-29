import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport, PAUSES } from '../../../server/models/matin.model.js'
import { blockedBy, missedBecause, needsSearch, offerAction, pendingReviews, readReport, replacesRunning, reportTitle, sendingDay, whyNoSend } from './morningReport.js'

const base = { settings: { city: 'Douala', remote: true }, cv: {}, sites: 14, appUrl: 'https://x' }

test('à valider : bon mode, moins de 48 h, envois activés', () => {
  const now = Date.parse('2026-12-28T12:00:00Z')
  const row = (id, fields) => ({ id, status: 'review', mode: 'live', created_at: '2026-12-28T06:00:00Z', ...fields })
  const sends = [row('a'), row('b', { status: 'queued' }), row('c', { mode: 'test' }), row('d', { created_at: '2026-12-26T11:59:00Z' })]
  assert.deepEqual(pendingReviews(sends, { enabled: true, apply_mode: 'live' }, now).map(({ id }) => id), ['a'])
  assert.deepEqual(pendingReviews(sends, { enabled: false, apply_mode: 'live' }, now), [])
})

test('étiquette d’une offre : la candidature réelle l’emporte sur ce qui était prévu', () => {
  assert.deepEqual(offerAction({ plan: 'auto' }), { label: 'Nous postulons', tone: 'queued' })
  assert.deepEqual(offerAction({ plan: 'auto' }, { status: 'sent', mode: 'test' }), { label: 'Envoyée (essai)', tone: 'sent' })
  // Ancien rapport (sans plan) ou offre hors du lieu choisi.
  for (const plan of [undefined, '', 'place', 'score']) assert.equal(offerAction({ plan }).label, 'À vous de postuler')
})

test('lecture d’un vrai rapport : sites, pannes et informations, sans liste d’offres ni adresses', () => {
  const offers = [{ id: 'a', title: 'Comptable', company: 'X', city: 'Douala', country: 'Cameroun', url: 'https://y', score: 80 }]
  const full = readReport(buildReport({ ...base, offers, failed: ['FNE', 'ACPE'] }))
  assert.deepEqual([full.read, full.sites], [12, 14])
  const old = readReport({ body: '12 sites lus, mais rien de nouveau.\n\nSites qui n\'ont pas répondu : FNE, ACPE.' })
  assert.deepEqual([old.read, old.sites, old.notes.length], [12, 14, 1])
  assert.equal(full.notes.length, 1)
  const reviewed = readReport(buildReport({ ...base, offers, apply: { mode: 'live', pause: '', planned: [], review: offers, sent: [] } }))
  assert.doesNotMatch(reviewed.notes.join(), /À valider/)
  const partial = readReport(buildReport({ ...base, failed: Array(12).fill('ONAPE') }))
  assert.deepEqual([partial.read, partial.sites], [2, 14])
  assert.doesNotMatch(partial.notes.join(), /https?:/)
  assert.deepEqual(readReport({}).notes, [])
})

test('un autre envoi remplace celui qui tourne ; un simple détail non', () => {
  const running = { enabled: true, cv_id: 'a', country: 'Cameroun', city: 'Douala', apply_mode: 'live', apply_max: 5, remote: true }
  assert.equal(replacesRunning(running, { ...running, cv_id: 'b' }), true)
  assert.equal(replacesRunning(running, { ...running, city: 'Yaoundé' }), true)
  assert.equal(replacesRunning(running, { ...running, city: 'Douala ', apply_max: 3, remote: false }), false)
  assert.equal(replacesRunning({ ...running, city: null }, { ...running, city: '' }), false)
  assert.equal(replacesRunning({ ...running, enabled: false }, { ...running, cv_id: 'b' }), false)
})

test('sendingDay suit les règles de la base : un message par heure, le maximum du jour, puis le lendemain', () => {
  const now = Date.parse('2026-12-28T09:30:00Z')
  const send = (id, status, score, sent_at = null, mode = 'live') => ({ id, status, score, mode, sent_at, created_at: '2026-12-28T06:05:00Z' })
  const { gone, planned } = sendingDay([
    send('hier', 'sent', 99, '2026-12-27T16:10:00Z'), send('a', 'sent', 95, '2026-12-28T07:10:05Z'), send('b', 'failed', 90, '2026-12-28T09:10:04Z'),
    send('c', 'queued', 70), send('d', 'queued', 85), send('essai', 'queued', 99, null, 'test')
  ], { apply_mode: 'live', apply_max: 3 }, now)
  assert.deepEqual(gone.map(({ id }) => id), ['a', 'b'])
  // Le meilleur d'abord, à 10 h 10 ; le maximum du jour est atteint, l'autre part le lendemain au premier passage.
  assert.deepEqual(planned.map(({ id, at }) => [id, new Date(at).toISOString().slice(0, 16)]), [['d', '2026-12-28T10:10'], ['c', '2026-12-29T07:10']])
  // Après 2 jours, un message prévu ne part plus : il n'est pas annoncé.
  assert.deepEqual(sendingDay([send('vieux', 'queued', 80)], { apply_mode: 'live', apply_max: 3 }, Date.parse('2026-12-30T06:30:00Z')).planned, [])
})

test('envoi automatique bloqué : Gmail d’abord, puis le CV, puis les refus de Gmail ; sinon rien ne bloque', () => {
  const ready = { isGmailReady: true, isCvReady: true }
  assert.equal(blockedBy({ apply_failures: 0 }, ready), '')
  // Sans Gmail, même le simple rapport du matin est en pause.
  for (const apply_mode of ['off', 'test', 'live']) assert.equal(blockedBy({ apply_mode, apply_failures: 0 }, { isGmailReady: false, isCvReady: false }), 'gmail')
  assert.equal(blockedBy({ apply_failures: 2 }, { ...ready, isCvReady: false }), 'cv')
  assert.equal(blockedBy({ apply_failures: 2 }, ready), 'refused')
  assert.equal(blockedBy({ apply_failures: 1 }, ready), '')
  // CV pas encore lu : on n'accuse pas à tort.
  assert.equal(blockedBy({ apply_failures: 0 }, { isGmailReady: true }), '')
})

test('matinée manquée : cherchée le jour même, de 7 h à 18 h, et expliquée', () => {
  const at = (hour) => new Date(`2026-12-29T${hour}:00Z`)
  const done = (fields) => ({ status: 'done', title: 'Ce matin : 2 offres pour vous', body: '', offers: [], ...fields })
  // Mêmes titres que le serveur, sinon la matinée ne serait jamais rattrapée.
  for (const { title } of Object.values(PAUSES)) {
    assert.ok(missedBecause({ title }), title)
    assert.equal(needsSearch(done({ title }), at('14:00')), true)
    assert.match(whyNoSend(done({ title })), /^À 7 h, .+ : douzCv n’a pas pu chercher\.$/)
  }
  const paused = done({ body: buildReport({ ...base, apply: { mode: 'live', planned: [], sent: [], pause: 'votre CV a changé.' } }).body })
  assert.deepEqual([needsSearch(paused, at('14:00')), whyNoSend(paused)], [true, 'À 7 h, vos envois étaient en pause.'])
  assert.deepEqual([null, done({ status: 'running' }), done()].map((report) => needsSearch(report, at('14:00'))), [true, true, false])
  assert.deepEqual(['05:59', '06:00', '16:59', '17:00'].map((hour) => needsSearch(null, at(hour))), [false, true, true, false])
  assert.match(whyNoSend(done({ offers: [{ plan: 'mail' }, { plan: 'mail' }] })), /^2 offres pour vous, mais aucune ne donne l’e-mail/)
  assert.match(whyNoSend(done({ offers: [{ plan: 'mail' }, { plan: 'score' }] })), /aucune offre à laquelle/)
  assert.deepEqual([whyNoSend(null), whyNoSend(done())], ['', 'Aucune nouvelle offre pour votre métier aujourd’hui.'])
  assert.deepEqual(['Ce matin : une offre', 'Aujourd’hui : 2 offres', 'Rien'].map((title) => reportTitle({ title })), ['Une offre', '2 offres', 'Rien'])
})

test('offre que douzCv n’envoie pas seul : à préparer, sauf si une candidature existe déjà ou si l’annonce est à éviter', () => {
  const can = (plan, ...rest) => Boolean(offerAction({ plan }, ...rest).canPrepare)
  assert.deepEqual(['mail', '', 'score', 'place', 'auto', 'review', 'same', 'later', 'done', 'scam'].map((plan) => can(plan)), [true, true, true, true, false, true, false, false, false, false])
  // Message déjà écrit : il a sa carte « à valider », pas un deuxième bouton.
  assert.deepEqual(offerAction({ plan: 'review' }, { status: 'review', mode: 'live' }), { label: 'À valider', tone: 'review' })
  assert.equal(can('mail', { status: 'sent', mode: 'live' }), false)
  assert.deepEqual(offerAction({ plan: 'mail' }, undefined, true), { label: 'Vous avez postulé', tone: 'sent' })
})
