import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const state = { runs: [], claims: [], updates: [], inserts: [], removed: [], sent: [], jobs: [], tables: {}, ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) }, gmail: null, refusal: null,
  settings: { user_id: 'u1', cv_id: 'c1', country: 'Cameroun', city: '', remote: false, apply_mode: 'off', apply_max: 5, apply_failures: 0, last_seen_at: new Date().toISOString(), pdf_for: 'v1' } }
const db = {
  rows: async (table) => state.tables[table] || (table === 'auto_settings' ? [state.settings].filter(Boolean) : table === 'cvs' ? [{ updated_at: 'v1', content: { personalInfo: { title: 'Comptable', firstName: 'Awa', lastName: 'Ngono' } } }] : []),
  insert: async (table, rows) => { state.inserts.push({ table, rows }) },
  file: async () => Buffer.from('%PDF-1.4 test'),
  rpc: async () => state.claims.shift() || [],
  update: async (table, query, row) => { state.updates.push({ table, query, row }); return table === 'auto_runs' ? state.runs.splice(0) : [row] },
  remove: async (table) => { state.removed.push(table) }
}
mock.module('../models/adminData.model.js', { namedExports: { createSupabaseAdmin: () => db } })
mock.module('../models/jobOffer.model.js', { namedExports: { collectOffers: async () => ({ jobs: state.jobs, sites: 14, failed: [] }) } })
mock.module('../models/gmail.model.js', { namedExports: {
  getGoogleSender: async () => { if (state.gmail) throw state.gmail; return { token: 't', email: 'moi@example.org' } },
  sendGmailMessage: async (_token, mime) => { if (state.refusal) throw state.refusal; state.sent.push(mime) }
} })
mock.module('../models/gemini.model.js', { namedExports: { generateText: async (options) => ({ text: await state.ai(options) }) } })
mock.module('../middlewares/clerkAuth.js', { namedExports: { getClerkUserId: async (req) => req.headers.user || null } })
const { default: matin } = await import('./matin.controller.js')
process.env.SUPABASE_URL = 'https://x'
process.env.SUPABASE_SECRET_KEY = 'test'

const token = '11111111-2222-3333-4444-555555555555'
async function call(body, headers = {}) {
  Object.assign(state, { updates: [], inserts: [], removed: [], sent: [] })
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

const today = new Date().toISOString().slice(0, 10)
const offer = { id: 'o1', title: 'Comptable', company: 'Wouri Finance', city: 'Douala', country: 'Cameroun', source: 'MinaJobs', url: 'https://cm.minajobs.net/emplois/x-1', publishedAt: today, expiresAt: null, description: 'CV à rh@wourifinance.cm', contactEmails: ['rh@wourifinance.cm'] }
const send = (fields) => [{ id: 's1', user_id: 'u1', mode: 'live', offer_id: 'o1', url: offer.url, to_email: 'rh@wourifinance.cm', score: 90, status: 'sending', offer, ...fields }]
const sends = () => state.updates.filter(({ table }) => table === 'auto_sends').map(({ row }) => row)
const inserted = (table) => state.inserts.filter((item) => item.table === table).flatMap((item) => item.rows)

test('7 h : les offres très proches entrent dans la file, rien ne part encore aux recruteurs', async () => {
  const ai = async () => JSON.stringify({ r: [[0, 90, 'ok']] })
  Object.assign(state, { runs: [{ kind: 'report' }], claims: [claimed()], jobs: [offer], ai, settings: { ...state.settings, apply_mode: 'live' } })
  await call({ token })
  assert.deepEqual(inserted('auto_sends').map((row) => [row.offer_id, row.to_email, row.mode, row.score]), [['o1', 'rh@wourifinance.cm', 'live', 90]])
  assert.equal(state.sent.length, 1)
  assert.match(state.sent[0], /^To: moi@example\.org/m)
  assert.match(reports()[0].body, /Candidatures prévues aujourd’hui.*- Comptable, Wouri Finance/s)
  // CV modifié depuis le dernier PDF : pause expliquée, rien en file.
  Object.assign(state, { runs: [{ kind: 'report' }], claims: [claimed()], settings: { ...state.settings, pdf_for: 'v0' } })
  await call({ token })
  assert.equal(inserted('auto_sends').length, 0)
  assert.match(reports()[0].body, /en pause : votre CV a changé/)
  Object.assign(state, { jobs: [], settings: { ...state.settings, pdf_for: 'v1', apply_mode: 'off' }, ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })
})

test('essai : l’e-mail arrive à la personne, jamais au recruteur, et rien n’entre dans le Suivi', async () => {
  Object.assign(state, { runs: [{ kind: 'send' }], claims: [send({ mode: 'test' })] })
  assert.deepEqual((await call({ token })).data, { sent: 1, failed: 0 })
  assert.match(state.sent[0], /^To: moi@example\.org/m)
  assert.match(state.sent[0], /CV_Awa_Ngono\.pdf/)
  assert.equal(state.inserts.length, 0)
})

test('essai immédiat : même sans offre, l’e-mail part à la personne seule ; Gmail en panne est expliqué', async () => {
  const done = await call({ action: 'trial' }, { user: 'u1' })
  assert.deepEqual([done.code, done.data.sent, done.data.sample], [200, true, true])
  assert.equal(state.sent.length, 1)
  assert.match(state.sent[0], /^To: moi@example\.org/m)
  assert.equal(inserted('auto_sends')[0].mode, 'test')
  assert.equal(sends().at(-1).status, 'sent')
  state.gmail = Object.assign(new Error('Aucun compte Gmail connecté.'), { code: 'GMAIL_NOT_CONNECTED' })
  assert.deepEqual([(await call({ action: 'trial' }, { user: 'u1' })).data.error, state.sent.length], ['Aucun compte Gmail connecté.', 0])
  state.gmail = null
  assert.equal((await call({ action: 'trial' })).code, 401)
})

test('réel : envoi au recruteur, candidature et e-mail dans l’historique', async () => {
  Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()] })
  await call({ token })
  assert.match(state.sent[0], /^To: rh@wourifinance\.cm/m)
  assert.equal(inserted('applications')[0].status, 'applied')
  assert.equal(inserted('application_emails')[0].application_id, inserted('applications')[0].id)
  assert.equal(sends()[0].status, 'sent')
})

test('déjà postulé à la main, ou recruteur déjà joint : écarté sans envoi', async () => {
  for (const tables of [{ applications: [{ id: 'a1', status: 'applied' }] }, { application_emails: [{ id: 'e1' }] }]) {
    Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()], tables })
    await call({ token })
    assert.equal(state.sent.length, 0)
    assert.equal(sends()[0].status, 'skipped')
  }
  state.tables = {}
})

test('Gmail refuse ou ne confirme pas : jamais relancé, compté pour la pause', async () => {
  for (const [code, status] of [['GMAIL_QUOTA', 'failed'], ['GMAIL_UNAVAILABLE', 'unknown']]) {
    Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()], refusal: Object.assign(new Error('x'), { code }) })
    assert.deepEqual((await call({ token })).data, { sent: 0, failed: 1 })
    assert.equal(sends()[0].status, status)
    assert.equal(state.updates.at(-1).row.apply_failures, 1)
    assert.equal(state.inserts.length, 0)
  }
  state.refusal = null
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
