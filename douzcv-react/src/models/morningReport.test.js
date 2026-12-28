import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport } from '../../../server/models/matin.model.js'
import { offerAction, pendingReviews, readReport, replacesRunning } from './morningReport.js'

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
