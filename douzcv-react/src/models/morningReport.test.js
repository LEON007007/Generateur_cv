import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport } from '../../../server/models/matin.model.js'
import { pendingReviews, readReport } from './morningReport.js'

const base = { settings: { city: 'Douala', remote: true }, cv: {}, sites: 14, appUrl: 'https://x' }

test('à valider : bon mode, moins de 48 h, envois activés', () => {
  const now = Date.parse('2026-12-28T12:00:00Z')
  const row = (id, fields) => ({ id, status: 'review', mode: 'live', created_at: '2026-12-28T06:00:00Z', ...fields })
  const sends = [row('a'), row('b', { status: 'queued' }), row('c', { mode: 'test' }), row('d', { created_at: '2026-12-26T11:59:00Z' })]
  assert.deepEqual(pendingReviews(sends, { enabled: true, apply_mode: 'live' }, now).map(({ id }) => id), ['a'])
  assert.deepEqual(pendingReviews(sends, { enabled: false, apply_mode: 'live' }, now), [])
})

test('lecture d’un vrai rapport : sites, pannes et informations, sans liste d’offres ni adresses', () => {
  const offers = [{ id: 'a', title: 'Comptable', company: 'X', city: 'Douala', country: 'Cameroun', url: 'https://y', score: 80 }]
  const full = readReport(buildReport({ ...base, offers, failed: ['fne', 'acpe'] }))
  assert.deepEqual([full.read, full.sites, full.failed], [12, 14, ['FNE', 'ACPE']])
  assert.equal(full.notes.length, 1)
  const reviewed = readReport(buildReport({ ...base, offers, apply: { mode: 'live', pause: '', planned: [], review: offers, sent: [] } }))
  assert.doesNotMatch(reviewed.notes.join(), /À valider/)
  const partial = readReport(buildReport({ ...base, failed: Array(12).fill('onape') }))
  assert.deepEqual([partial.read, partial.sites], [2, 14])
  assert.doesNotMatch(partial.notes.join(), /https?:/)
  assert.deepEqual(readReport({}).notes, [])
})
