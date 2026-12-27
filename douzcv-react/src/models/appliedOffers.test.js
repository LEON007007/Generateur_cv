import test from 'node:test'
import assert from 'node:assert/strict'
import { appliedOffers } from './appliedOffers.js'

test('déjà postulé : à la main ou automatiquement ; simple suivi, essais et échecs ignorés', () => {
  const offers = appliedOffers({
    applications: [{ url: 'a', status: 'applied', appliedAt: '2026-12-20' }, { url: 'b', status: 'interested' }, { url: '', status: 'applied' }],
    sends: [{ url: 'c', status: 'sent', mode: 'live', sent_at: '2026-12-28' }, { url: 'd', status: 'queued', mode: 'live' }, { url: 'a', status: 'queued', mode: 'live' },
      { url: 'e', status: 'sent', mode: 'test' }, { url: 'f', status: 'failed', mode: 'live' }]
  })
  assert.deepEqual([...offers.keys()], ['a', 'c', 'd'])
  assert.deepEqual(offers.get('a'), { state: 'sent', date: '2026-12-20', auto: false })
  assert.equal(offers.get('c').auto, true)
  assert.equal(offers.get('d').state, 'queued')
})
