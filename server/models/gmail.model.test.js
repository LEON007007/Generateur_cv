import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { GMAIL_SEND_SCOPE, getGoogleSender, getReadySender, sendGmailMessage, setClerkClientForTests } from './gmail.model.js'

const realFetch = globalThis.fetch

const fakeClerk = ({ tokens = [], user = {} } = {}) => ({
  users: {
    getUserOauthAccessToken: async () => ({ data: tokens }),
    getUser: async () => ({ firstName: 'Olivier', lastName: 'Atangana', externalAccounts: [{ provider: 'oauth_google', emailAddress: 'olivier@gmail.com' }], ...user })
  }
})

beforeEach(() => { process.env.CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || 'sk_test_x' })
afterEach(() => { globalThis.fetch = realFetch; setClerkClientForTests(null) })

test('aucun jeton Google → GMAIL_NOT_CONNECTED', async () => {
  setClerkClientForTests(fakeClerk({ tokens: [] }))
  await assert.rejects(getGoogleSender('user_1'), { code: 'GMAIL_NOT_CONNECTED', status: 409 })
})

test('jeton sans autorisation d’envoi → GMAIL_SCOPE_MISSING', async () => {
  setClerkClientForTests(fakeClerk({ tokens: [{ token: 'ya29', scopes: ['email', 'profile'] }] }))
  await assert.rejects(getGoogleSender('user_1'), { code: 'GMAIL_SCOPE_MISSING' })
})

test('jeton valide → expéditeur Gmail', async () => {
  setClerkClientForTests(fakeClerk({ tokens: [{ token: 'ya29', scopes: ['email', GMAIL_SEND_SCOPE] }] }))
  assert.deepEqual(await getGoogleSender('user_1'), { token: 'ya29', email: 'olivier@gmail.com', name: 'Olivier Atangana' })
})

test('Clerk n’a plus de jeton (accès retiré) → GMAIL_NOT_CONNECTED ; Clerk en panne → l’erreur reste une panne', async () => {
  const failing = (status) => ({ users: { ...fakeClerk().users, getUserOauthAccessToken: async () => { throw Object.assign(new Error('clerk'), { status }) } } })
  setClerkClientForTests(failing(400))
  await assert.rejects(getGoogleSender('user_1'), { code: 'GMAIL_NOT_CONNECTED' })
  setClerkClientForTests(failing(500))
  await assert.rejects(getGoogleSender('user_1'), (error) => error.code === undefined && error.status === 500)
})

test('avant de démarrer, Google confirme : accès retiré ou case non cochée → refus ; Google injoignable → on continue', async () => {
  setClerkClientForTests(fakeClerk({ tokens: [{ token: 'ya29', scopes: ['email', GMAIL_SEND_SCOPE] }] }))
  let request
  const google = (body, status = 200) => { globalThis.fetch = async (url, init) => { request = { url, init }; return new Response(JSON.stringify(body), { status }) } }
  google({ scope: `openid ${GMAIL_SEND_SCOPE}` })
  assert.equal((await getReadySender('user_1')).email, 'olivier@gmail.com')
  assert.doesNotMatch(request.url, /ya29/) // le jeton ne passe jamais dans une adresse
  google({ scope: 'openid email' })
  await assert.rejects(getReadySender('user_1'), { code: 'GMAIL_SCOPE_MISSING' })
  google({ error: 'invalid_token' }, 400)
  await assert.rejects(getReadySender('user_1'), { code: 'GMAIL_SCOPE_MISSING' })
  google({}, 503)
  assert.equal((await getReadySender('user_1')).token, 'ya29')
  globalThis.fetch = async () => { throw new TypeError('réseau') }
  assert.equal((await getReadySender('user_1')).token, 'ya29')
})

test('Gmail 403 → GMAIL_SCOPE_MISSING ; 429 → GMAIL_QUOTA', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { errors: [{ reason: 'insufficientPermissions' }] } }), { status: 403 })
  await assert.rejects(sendGmailMessage('ya29', 'mime'), { code: 'GMAIL_SCOPE_MISSING' })
  globalThis.fetch = async () => new Response('{}', { status: 429 })
  await assert.rejects(sendGmailMessage('ya29', 'mime'), { code: 'GMAIL_QUOTA', status: 429 })
})

test('succès → id du message ; requête au format message/rfc822', async () => {
  let request
  globalThis.fetch = async (url, init) => {
    request = { url, init }
    return new Response(JSON.stringify({ id: 'msg_1', threadId: 'th_1' }), { status: 200 })
  }
  assert.deepEqual(await sendGmailMessage('ya29', 'MIME'), { id: 'msg_1', threadId: 'th_1' })
  assert.match(request.url, /uploadType=media/)
  assert.equal(request.init.headers['Content-Type'], 'message/rfc822')
  assert.equal(request.init.headers.Authorization, 'Bearer ya29')
})
