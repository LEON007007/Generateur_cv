// Lancement : npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { WELCOME_ID, buildInbox, isRemoved, removeAll, removeOne, sendMessages, splitLinks } from './notifications.js'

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

test('notifications retirées : une par une ou toutes, et les suivantes arrivent toujours', () => {
  const createdAt = Date.parse('2026-12-01T00:00:00Z')
  const rows = [{ id: 'a', user_id: 'u', created_at: '2026-12-10T08:00:00.123456+00:00' }, { id: 'b', user_id: 'u', created_at: '2026-12-11T08:00:00.987654+00:00' }]
  const ids = (removed, list = rows) => buildInbox({ rows: list, createdAt, removed }).map(({ id }) => id)
  assert.deepEqual(ids(removeOne(undefined, rows[0])), ['b', WELCOME_ID])
  const cleared = removeAll(undefined, buildInbox({ rows, createdAt }))
  assert.deepEqual(ids(cleared), [])
  const later = { id: 'c', user_id: 'u', created_at: '2026-12-11T08:00:01Z' }
  assert.deepEqual(ids(cleared, [...rows, later]), ['c'])
  assert.deepEqual(ids(removeOne(cleared, later), [...rows, later]), [])
  // « Tout vider » après une suppression à la main : celle-ci, plus récente, ne revient pas.
  const byHand = removeOne(undefined, rows[1])
  assert.deepEqual(ids(removeAll(byHand, buildInbox({ rows, createdAt, removed: byHand }))), [])
  assert.equal(isRemoved(later, undefined), false)
  let many
  for (let i = 0; i < 80; i += 1) many = removeOne(many, { id: `envoi-${i}` })
  assert.equal(many.ids.length, 60)
  assert.equal(many.ids.at(-1), 'envoi-79')
})

test('adresses web d’un message : touchables, sans la ponctuation qui suit, et rien d’autre', () => {
  assert.deepEqual(splitLinks('Lisez (https://exemple.org/a?b=1). Merci'), [{ text: 'Lisez (' }, { text: 'https://exemple.org/a?b=1', url: 'https://exemple.org/a?b=1' }, { text: '). Merci' }])
  assert.deepEqual(splitLinks('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }])
})
