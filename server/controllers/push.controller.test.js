// Lancement : npm run test:server
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from 'node:crypto'

const state = { tables: {}, calls: [], devices: 0 }
const db = {
  rows: async (table, query) => { state.calls.push(['rows', table, query]); return state.tables[table] || [] },
  count: async () => state.devices,
  insert: async (table, rows, conflict) => { state.calls.push(['insert', table, conflict]); state.tables[table] ||= rows },
  upsert: async (table, row) => { state.calls.push(['upsert', table, row]) },
  remove: async (table, query) => { state.calls.push(['remove', table, query]); state.removed?.() },
  update: async (table, query, row) => { state.calls.push(['update', table, query, row]); return [] }
}
mock.module('../models/adminData.model.js', { namedExports: { createSupabaseAdmin: () => db } })
mock.module('../middlewares/clerkAuth.js', { namedExports: { getClerkUserId: async (req) => req.headers.user || null } })
const { default: push } = await import('./push.controller.js')
const { encryptPush, pushKeys, pushTo, readSubscription, vapidHeader } = await import('../models/push.model.js')
process.env.SUPABASE_URL = 'https://x'
process.env.SUPABASE_SECRET_KEY = 'test'

const raw = (value) => Buffer.from(value, 'base64url')
// Exemple officiel de la norme RFC 8291, annexe A.
const RFC = {
  privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  result: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
}
const good = { endpoint: 'https://fcm.googleapis.com/fcm/send/abcdefghijkl', keys: { p256dh: RFC.p256dh, auth: RFC.auth } }

async function call(body, user = 'user_a') {
  state.calls = []
  const res = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this }, end() { return this } }
  await push({ method: 'POST', headers: { user }, body, url: '/api/push' }, res)
  return res
}

test('chiffrement : identique à l’exemple officiel de la norme', () => {
  const made = encryptPush('When I grow up, I want to be a watermelon', RFC, { salt: raw(RFC.salt), privateKey: raw(RFC.privateKey) })
  assert.equal(made.toString('base64url'), RFC.result)
})

test('signature : vérifiable avec notre clé publique, pour le bon service et moins de 24 h', async () => {
  state.tables = {}
  const keys = await pushKeys(db)
  assert.deepEqual(await pushKeys(db), keys)
  const now = Date.now()
  const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(vapidHeader(good.endpoint, keys, now))
  const [head, claims, signature] = token.split('.')
  const point = raw(key)
  const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') } })
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, raw(signature)))
  const { aud, exp, sub } = JSON.parse(raw(claims))
  assert.equal(aud, 'https://fcm.googleapis.com')
  assert.ok(exp * 1000 > now && exp * 1000 < now + 24 * 3600000)
  assert.match(sub, /^https:\/\//)
})

test('adresse d’appareil : seulement celles des navigateurs', () => {
  assert.equal(readSubscription(good).endpoint, good.endpoint)
  assert.ok(readSubscription({ ...good, endpoint: 'https://web.push.apple.com/QGuQyavXutnMH' }))
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/latest', 'https://localhost/x', 'https://fcm.googleapis.com.evil.com/x', 'https://evilgoogleapis.com/x', 'https://fcm.googleapis.com:8080/x', 'https://a:b@fcm.googleapis.com/x', 'x', null]) {
    assert.equal(readSubscription({ ...good, endpoint }), null, String(endpoint))
  }
  assert.equal(readSubscription({ ...good, keys: { ...good.keys, auth: 'court' } }), null)
  assert.equal(readSubscription(undefined), null)
})

test('accord : connexion exigée, appareil gardé pour le compte connecté seulement', async () => {
  assert.equal((await call({ action: 'subscribe', subscription: good }, null)).code, 401)
  assert.deepEqual(state.calls, [])
  assert.equal((await call({ action: 'subscribe', subscription: good, device: 'Android', user_id: 'user_b' })).code, 200)
  assert.deepEqual(state.calls.at(-1), ['upsert', 'push_subscriptions', { endpoint: good.endpoint, p256dh: RFC.p256dh, auth: RFC.auth, user_id: 'user_a', device: 'Android' }])
  await call({ action: 'subscribe', subscription: good, device: '<script>' })
  assert.equal(state.calls.at(-1)[2].device, '')
  assert.equal((await call({ action: 'subscribe', subscription: { ...good, endpoint: 'https://10.0.0.1/x' } })).code, 400)
  state.devices = 10
  assert.equal((await call({ action: 'subscribe', subscription: good })).code, 409)
  state.devices = 0
  for (const action of ['autre', 'constructor', '__proto__', undefined]) assert.equal((await call({ action })).code, 400)
  assert.deepEqual(Object.keys((await call({ action: 'key' })).data), ['key'])
})

test('envoi : lisible par l’appareil seul, long message raccourci, appareil disparu oublié', async () => {
  const phone = createECDH('prime256v1')
  const p256dh = phone.generateKeys().toString('base64url')
  const device = (name, user) => ({ endpoint: `https://fcm.googleapis.com/${name}`, user_id: user, p256dh, auth: RFC.auth })
  state.tables = { push_subscriptions: [device('ok', 'user_a'), device('ok2', 'user_a'), device('parti', 'user_b'), device('panne', 'user_c'), device('coupe', 'user_d')] }
  state.calls = []
  const bodies = []
  const fetchImpl = async (url, options) => {
    if (url.endsWith('coupe')) throw new Error('réseau')
    if (url.endsWith('ok')) bodies.push(options.body)
    return { ok: url.includes('/ok'), status: url.endsWith('parti') ? 410 : 503 }
  }
  assert.equal(await pushTo(db, null, { title: 'Bonjour', body: 'é'.repeat(2000), url: '/x' }, { fetchImpl }), 1)
  assert.deepEqual(state.calls.filter(([name]) => name === 'remove'), [['remove', 'push_subscriptions', `endpoint=eq.${encodeURIComponent('https://fcm.googleapis.com/parti')}`]])
  const [body] = bodies
  assert.ok(body.length < 4096)
  const [salt, server] = [body.subarray(0, 16), body.subarray(21, 86)]
  const derive = (secret, from, info, size) => Buffer.from(hkdfSync('sha256', secret, from, info, size))
  const secret = derive(phone.computeSecret(server), raw(RFC.auth), Buffer.concat([Buffer.from('WebPush: info\0'), raw(p256dh), server]), 32)
  const decipher = createDecipheriv('aes-128-gcm', derive(secret, salt, 'Content-Encoding: aes128gcm\0', 16), derive(secret, salt, 'Content-Encoding: nonce\0', 12))
  decipher.setAuthTag(body.subarray(-16))
  const text = Buffer.concat([decipher.update(body.subarray(86, -16)), decipher.final()])
  const message = JSON.parse(text.subarray(0, -1))
  assert.deepEqual([message.title, message.body.length, message.body.at(-1), message.url], ['Bonjour', 300, '…', '/x'])
})

test('envoi à quelques personnes : seulement leurs appareils sont lus ; aucun appareil, rien ne part', async () => {
  state.tables = {}
  state.calls = []
  assert.equal(await pushTo(db, ['user_a', 'user_b'], { title: 'T', body: 'B' }, { fetchImpl: () => assert.fail('rien à envoyer') }), 0)
  assert.deepEqual(state.calls, [['rows', 'push_subscriptions', 'select=endpoint,user_id,p256dh,auth&user_id=in.(user_a,user_b)']])
  assert.equal(await pushTo(db, [], { title: 'T', body: 'B' }), 0)
})

test('message de Recrutement : seul un message tout juste envoyé prévient l’autre personne', async (t) => {
  const conversationId = '11111111-2222-3333-4444-555555555555'
  assert.equal((await call({ action: 'message', conversationId: 'x&select=*' })).code, 400)
  state.tables = {}
  assert.equal((await call({ action: 'message', conversationId })).code, 404)
  assert.match(state.calls[0][2], /last_sender=eq\.user_a&last_message_at=gte\./)
  const chat = { seeker_id: 'user_a', candidate_id: 'user_b', seeker_name: 'Garage Ndi', candidate_name: 'Awa', subject: 'Mécanicien' }
  state.tables = { conversations: [chat] }
  assert.equal((await call({ action: 'message', conversationId }, 'user_z')).code, 404)
  assert.equal((await call({ action: 'message', conversationId })).code, 200)
  assert.match(state.calls.at(-1)[2], /user_id=in\.\(user_b\)$/)
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('panne') })
  state.tables.push_subscriptions = [{ endpoint: good.endpoint, user_id: 'user_b', ...good.keys }]
  assert.equal((await call({ action: 'message', conversationId })).code, 200)
})

test('effacer un message : le sien seulement, et la discussion montre le précédent', async () => {
  const conversationId = '11111111-2222-4333-8444-555555555555'
  const at = '2026-12-30T08:00:00.123456+00:00'
  state.tables = {}
  assert.equal((await call({ action: 'unsend', conversationId, messageId: 7 }, null)).code, 401)
  for (const body of [{ messageId: 7 }, { conversationId: 'x', messageId: 7 }, { conversationId, messageId: '7&sender_id=neq.x' }, { conversationId }]) {
    assert.equal((await call({ action: 'unsend', ...body })).code, 400)
    assert.deepEqual(state.calls, [])
  }
  // Message d'une autre personne ou déjà effacé : rien n'est supprimé.
  assert.equal((await call({ action: 'unsend', conversationId, messageId: 7 })).code, 404)
  assert.ok(!state.calls.some(([kind]) => kind === 'remove'))

  const mine = `id=eq.7&conversation_id=eq.${conversationId}&sender_id=eq.user_a`
  const target = `id=eq.${conversationId}&last_message_at=eq.${encodeURIComponent(at)}`
  for (const [left, expected] of [
    [[{ sender_id: 'user_b', body: 'x'.repeat(200), created_at: '2026-12-30T07:00:00+00:00' }], { last_body: 'x'.repeat(160), last_sender: 'user_b', last_message_at: '2026-12-30T07:00:00+00:00' }],
    [[], { last_body: '', last_sender: null }]
  ]) {
    state.tables = { messages: [{ created_at: at }] }
    state.removed = () => { state.tables.messages = left }
    assert.equal((await call({ action: 'unsend', conversationId, messageId: 7 })).code, 200)
    assert.deepEqual(state.calls[1], ['remove', 'messages', mine])
    assert.deepEqual(state.calls.at(-1), ['update', 'conversations', target, expected])
  }
  state.removed = undefined
})
