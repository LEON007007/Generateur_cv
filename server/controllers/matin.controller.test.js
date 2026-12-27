import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const state = { runs: [], claims: [], updates: [], removed: [], sent: [], gmail: null, settings: { user_id: 'u1', cv_id: 'c1', country: 'Cameroun', city: '', remote: false } }
const db = {
  rows: async (table) => (table === 'auto_settings' ? [state.settings].filter(Boolean) : table === 'cvs' ? [{ content: { personalInfo: { title: 'Comptable' } } }] : []),
  rpc: async () => state.claims.shift() || [],
  update: async (table, query, row) => { state.updates.push({ table, query, row }); return table === 'auto_runs' ? state.runs.splice(0) : [row] },
  remove: async (table) => { state.removed.push(table) }
}
mock.module('../models/adminData.model.js', { namedExports: { createSupabaseAdmin: () => db } })
mock.module('../models/jobOffer.model.js', { namedExports: { collectOffers: async () => ({ jobs: [], sites: 14, failed: [] }) } })
mock.module('../models/gmail.model.js', { namedExports: {
  getGoogleSender: async () => { if (state.gmail) throw state.gmail; return { token: 't', email: 'moi@example.org' } },
  sendGmailMessage: async (_token, mime) => { state.sent.push(mime) }
} })
mock.module('../middlewares/clerkAuth.js', { namedExports: { getClerkUserId: async (req) => req.headers.user || null } })
const { default: matin } = await import('./matin.controller.js')
process.env.SUPABASE_URL = 'https://x'
process.env.SUPABASE_SECRET_KEY = 'test'

const token = '11111111-2222-3333-4444-555555555555'
async function call(body, headers = {}) {
  Object.assign(state, { updates: [], removed: [], sent: [] })
  const res = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this }, end() { return this } }
  await matin({ method: 'POST', headers, body, url: '/api/matin' }, res)
  return res
}
const claimed = (fields) => [{ id: 'r1', user_id: 'u1', day: '2026-12-28', email_status: 'none', ...fields }]
const reports = () => state.updates.filter(({ table }) => table === 'auto_reports').map(({ row }) => row)

test('jeton inconnu, déjà utilisé ou mal formé : refusé, rien n’est envoyé', async () => {
  for (const value of [token, 'x&used_at=not.is.null', null]) {
    state.claims = [claimed()]
    assert.equal((await call({ token: value })).code, 401)
    assert.equal(state.sent.length, 0)
  }
})

test('passage de 7 h : rapport envoyé à la personne elle-même, même sans offre', async () => {
  Object.assign(state, { runs: [{}], claims: [claimed()] })
  assert.deepEqual((await call({ token })).data, { served: 1, failed: 0 })
  assert.equal(state.sent.length, 1)
  assert.match(state.sent[0], /^To: moi@example\.org/m)
  assert.deepEqual(reports().map((row) => row.email_status), ['sending', 'sent'])
})

test('Gmail déconnecté : le rapport reste, avec l’explication', async () => {
  Object.assign(state, { runs: [{}], claims: [claimed()], gmail: Object.assign(new Error('non'), { code: 'GMAIL_NOT_CONNECTED' }) })
  await call({ token })
  state.gmail = null
  assert.equal(reports()[1].email_status, 'failed')
  assert.match(reports()[1].body, /vérifiez la connexion à Gmail/)
})

test('reprise après une coupure en plein envoi : pas de second e-mail', async () => {
  Object.assign(state, { runs: [{}], claims: [claimed({ email_status: 'sending' })] })
  await call({ token })
  assert.equal(state.sent.length, 0)
  assert.deepEqual(reports(), [{ status: 'done' }])
})

test('exemple à l’écran : réservé aux comptes invités, rien n’est envoyé ni enregistré', async () => {
  assert.equal((await call({})).code, 401)
  const shown = await call({}, { user: 'u1' })
  assert.equal(shown.code, 200)
  assert.match(shown.data.title, /Rien de nouveau/)
  assert.equal(state.sent.length + state.updates.length, 0)
  state.settings = null
  assert.equal((await call({}, { user: 'u2' })).code, 403)
})
