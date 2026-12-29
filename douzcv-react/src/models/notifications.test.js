// Lancement : npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { WELCOME_ID, buildInbox, sendMessages } from './notifications.js'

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

test('chaque envoi automatique est annoncé, à son heure ; rien pour ce qui est seulement prévu ou à valider', () => {
  const offer = { title: 'Comptable', company: 'Wouri Finance' }
  const at = '2026-12-29T07:10:00Z'
  const list = sendMessages([
    { id: '1', status: 'sent', mode: 'live', offer, sent_at: at }, { id: '2', status: 'failed', mode: 'live', offer: { title: 'Agent' }, note: 'Gmail a refusé.', sent_at: at },
    { id: '3', status: 'sent', mode: 'test', offer, sent_at: at }, { id: '4', status: 'queued', offer, sent_at: null }, { id: '5', status: 'review', offer, sent_at: null }, { id: '6', status: 'sending', offer, sent_at: at }
  ])
  assert.deepEqual(list.map(({ title }) => title), ['Message envoyé à Wouri Finance', 'Message non envoyé à un recruteur', 'Essai : un message est dans votre boîte mail'])
  assert.equal(list[1].body, 'Agent. Gmail a refusé.')
  assert.deepEqual(buildInbox({ rows: list, createdAt: Date.parse('2026-12-01'), seenAt: '2026-12-29T07:00:00Z' }).map(({ unread }) => unread), [true, true, true, false])
})
