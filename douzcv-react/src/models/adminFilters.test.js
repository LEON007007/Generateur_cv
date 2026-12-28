import test from 'node:test'
import assert from 'node:assert/strict'
import { activityLevel, countByStatus, filterAdminUsers, groupReports } from './adminFilters.js'

const DAY = 86400000
const now = new Date('2026-12-08T15:00:00').getTime()
const users = [
  { id: 'a', lastSignInAt: now - 2 * 3600000, lastActiveAt: now - 3600000, banned: false, isAdmin: true },
  { id: 'b', lastSignInAt: now - 3 * DAY, lastActiveAt: now - 3 * DAY, banned: false, isAdmin: false },
  { id: 'c', lastSignInAt: now - 40 * DAY, lastActiveAt: now - 40 * DAY, banned: true, isAdmin: false },
  { id: 'd', lastSignInAt: null, lastActiveAt: null, banned: false, isAdmin: false }
]
const ids = (list) => list.map((user) => user.id)

test('filtre par date de dernière connexion', () => {
  assert.deepEqual(ids(filterAdminUsers(users, { period: 'today', now })), ['a'])
  assert.deepEqual(ids(filterAdminUsers(users, { period: '7d', now })), ['a', 'b'])
  assert.deepEqual(ids(filterAdminUsers(users, { period: 'idle', now })), ['c'])
  assert.deepEqual(ids(filterAdminUsers(users, { period: 'never', now })), ['d'])
})

test('filtre par statut et combine les filtres', () => {
  assert.deepEqual(ids(filterAdminUsers(users, { status: 'banned', now })), ['c'])
  assert.deepEqual(ids(filterAdminUsers(users, { status: 'active', period: 'today', now })), ['a'])
  assert.deepEqual(countByStatus(users, now), { all: 4, active: 2, push: 0, banned: 1, admin: 1 })
  assert.deepEqual(ids(filterAdminUsers([{ id: 'a', devices: [{ device: 'Android' }] }, { id: 'b', devices: [] }, { id: 'c' }], { status: 'push', now })), ['a'])
})

test('pastille d’activité', () => {
  assert.equal(activityLevel(now - 3600000, now), 'hot')
  assert.equal(activityLevel(now - 2 * DAY, now), 'warm')
  assert.equal(activityLevel(null, now), 'cold')
})

test('signalements regroupés par compte : actifs d’abord, puis les plus signalés', () => {
  const accounts = new Map([['a', { id: 'a' }], ['b', { id: 'b' }], ['c', { id: 'c', banned: true }]])
  const reports = ['c', 'c', 'c', 'a', 'b', 'b', 'parti'].map((id, index) => ({ id: index, reported_id: id }))
  assert.deepEqual(groupReports(reports, accounts).map(({ id, reports: list }) => [id, list.length]), [['b', 2], ['a', 1], ['c', 3], ['parti', 1]])
  assert.deepEqual(groupReports([], accounts), [])
})
