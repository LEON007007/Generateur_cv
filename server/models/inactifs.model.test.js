// Lancement : npm run test:server
import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanInactive } from './inactifs.model.js'
import { clearUserData } from './admin.model.js'

const DAY = 86400000
const NOW = Date.parse('2027-01-15T09:00:00Z')
const ago = (days) => NOW - days * DAY
const iso = (days) => new Date(ago(days)).toISOString()

/** `people` : { id: jours sans connexion } ; `tables` : lignes lues dans la base. */
async function run(people, tables = {}, { clear, users, now = NOW, ...rest } = {}) {
  const [erased, warned] = [[], []]
  const list = users || Object.entries(people).map(([id, days]) => ({ id, lastActiveAt: ago(days), lastSignInAt: ago(days + 1), createdAt: ago(300) }))
  const clerk = { users: { getUserList: async ({ limit, offset }) => ({ data: list.slice(offset, offset + limit) }) } }
  const db = { rows: async (table) => tables[table] || [] }
  const result = await cleanInactive(db, {
    clerk, now, start: 0, ...rest,
    clear: async (id) => { await clear?.(id); erased.push(id) },
    push: async (_db, ids, message) => { warned.push([ids, message.title]); return ids.length }
  })
  return { result, erased, warned }
}
const cvs = (...ids) => ({ cvs: ids.map((user_id) => ({ user_id, updated_at: iso(200) })) })

test('efface à 30 jours, prévient les 3 derniers jours, laisse les autres', async () => {
  const { result, erased, warned } = await run({ hier: 1, j26: 26.9, j27: 27, j28: 28.5, j29: 29.9, j30: 30, j90: 90 }, cvs('hier', 'j26', 'j27', 'j28', 'j29', 'j30', 'j90'))
  assert.deepEqual(erased, ['j30', 'j90'])
  assert.deepEqual(warned, [
    [['j27'], 'Vos données seront effacées dans 3 jours'],
    [['j28'], 'Vos données seront effacées dans 2 jours'],
    [['j29'], 'Vos données seront effacées demain']
  ])
  assert.deepEqual(result, { warned: 3, erased: 2, failed: 0 })
})

test('les 30 jours partent du 28 décembre 2026, même pour une absence plus ancienne', async () => {
  const on = (day) => run({ vieux: 200 }, cvs('vieux'), { now: Date.parse(`${day}T09:00:00Z`), start: undefined })
  assert.deepEqual([(await on('2027-01-02')).erased, (await on('2027-01-26')).erased, (await on('2027-01-27')).erased], [[], [], ['vieux']])
  assert.equal((await on('2027-01-24')).warned[0][1], 'Vos données seront effacées dans 3 jours')
})

test('compte déjà vide : ni rappel ni effacement', async () => {
  const { erased, warned } = await run({ vide: 28, parti: 60, discute: 60 }, { conversations: [{ seeker_id: 'discute', candidate_id: 'autre' }] })
  assert.deepEqual([erased, warned], [['discute'], []])
})

test('une activité récente dans douzCv, ou une date inconnue, protège la personne', async () => {
  const tables = { cvs: [{ user_id: 'ecrit', updated_at: iso(2) }, { user_id: 'vu', updated_at: iso(200) }, { user_id: 'inconnu', updated_at: iso(200) }], auto_settings: [{ user_id: 'vu', last_seen_at: iso(5) }] }
  const { erased, warned } = await run(null, tables, { users: [{ id: 'ecrit', lastActiveAt: ago(40) }, { id: 'vu', lastActiveAt: ago(40) }, { id: 'inconnu', lastActiveAt: null }] })
  assert.deepEqual([erased, warned], [[], []])
})

test('jamais connecté depuis son inscription : la date d’inscription compte', async () => {
  const { erased } = await run(null, cvs('neuf', 'vieux'), { users: [{ id: 'neuf', lastActiveAt: null, createdAt: ago(3) }, { id: 'vieux', lastActiveAt: null, createdAt: ago(31) }] })
  assert.deepEqual(erased, ['vieux'])
})

test('un effacement en échec n’arrête pas les autres', async () => {
  const { result, erased } = await run({ a: 40, b: 40 }, cvs('a', 'b'), { clear: async (id) => { if (id === 'a') throw new Error('panne') } })
  assert.deepEqual([erased, result], [['b'], { warned: 0, erased: 1, failed: 1 }])
})

test('au-delà de 500 comptes, tout le monde est lu', async () => {
  const users = Array.from({ length: 501 }, (_, i) => ({ id: `u${i}`, lastActiveAt: ago(i === 500 ? 45 : 1), createdAt: ago(300) }))
  assert.deepEqual((await run(null, cvs('u500'), { users })).erased, ['u500'])
})

test('clearUserData garde le profil et les blocages posés par les autres, et finit par les CV', async () => {
  const calls = []
  const fetchImpl = async (url, { method }) => { calls.push(`${method} ${url.replace(/^https:\/\/x\/(rest|storage)\/v1\//, '')}`); return { ok: true, json: async () => (url.includes('list/avatars') ? [{ name: 'p.jpg' }] : []) } }
  await clearUserData('user_a', { url: 'https://x/', serviceKey: 's', fetchImpl })
  assert.ok(calls.includes('DELETE object/avatars'))
  assert.ok(calls.includes('DELETE conversations?or=(seeker_id.eq.user_a,candidate_id.eq.user_a)'))
  assert.ok(calls.includes('DELETE chat_blocks?blocker_id=eq.user_a'))
  assert.ok(!calls.some((line) => /profiles|blocked_id/.test(line)))
  assert.equal(calls.at(-1), 'DELETE cvs?user_id=eq.user_a')
  assert.ok(calls.filter((line) => line.startsWith('DELETE') && !line.includes('object/')).every((line) => line.includes('user_a')))
})
