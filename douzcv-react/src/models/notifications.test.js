// Lancement : npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { WELCOME_ID, buildInbox } from './notifications.js'

test('boîte : bienvenue incluse, messages pour tous antérieurs à l’inscription ignorés, non-lus marqués', () => {
  const createdAt = Date.parse('2026-12-01T00:00:00Z')
  const rows = [
    { id: 'old', user_id: null, title: 'Ancien', created_at: '2026-11-20T00:00:00Z' },
    { id: 'all', user_id: null, title: 'Pour tous', created_at: '2026-12-05T00:00:00Z' },
    { id: 'me', user_id: 'user_a', title: 'Perso', created_at: '2026-12-10T00:00:00Z' }
  ]
  const fresh = buildInbox({ rows, createdAt })
  assert.deepEqual(fresh.map((m) => m.id), ['me', 'all', WELCOME_ID])
  assert.ok(fresh.every((m) => m.unread))
  const later = buildInbox({ rows, createdAt, seenAt: '2026-12-06T00:00:00Z' })
  assert.deepEqual(later.map((m) => m.unread), [true, false, false])
})
