import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReport } from '../../../server/models/matin.model.js'
import { readReport } from './morningReport.js'

const base = { settings: { city: 'Douala', remote: true }, cv: {}, sites: 14, appUrl: 'https://x' }

test('lecture d’un vrai rapport : sites, pannes et informations, sans liste d’offres ni adresses', () => {
  const offers = [{ id: 'a', title: 'Comptable', company: 'X', city: 'Douala', country: 'Cameroun', url: 'https://y', score: 80 }]
  const full = readReport(buildReport({ ...base, offers, failed: ['fne', 'acpe'] }))
  assert.deepEqual([full.read, full.sites, full.failed], [12, 14, ['FNE', 'ACPE']])
  assert.equal(full.notes.length, 1)
  const partial = readReport(buildReport({ ...base, failed: Array(12).fill('onape') }))
  assert.deepEqual([partial.read, partial.sites], [2, 14])
  assert.doesNotMatch(partial.notes.join(), /https?:/)
  assert.deepEqual(readReport({}).notes, [])
})
