import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import * as realPush from '../models/push.model.js'

const fullCv = {
  personalInfo: { title: 'Comptable', firstName: 'Awa', lastName: 'Ngono', email: 'awa@example.org', phone: '+237600000000', summary: 'Comptable.' },
  experiences: [{ title: 'Comptable', company: 'Mboa', startDate: '2020', description: 'Clôture mensuelle des comptes' }],
  education: [{ degree: 'BTS', school: 'Université de Douala' }], skills: ['Excel', 'Sage', 'Fiscalité']
}
const state = { pushes: [], searches: 0, runs: [], claims: [], updates: [], inserts: [], removed: [], sent: [], jobs: [], reviews: [], missed: [], tables: {}, ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) }, gmail: null, refusal: null,
  settings: { user_id: 'u1', enabled: true, cv_id: 'c1', country: 'Cameroun', city: '', remote: false, apply_mode: 'off', apply_max: 5, apply_failures: 0, last_seen_at: new Date().toISOString(), pdf_for: 'v1' } }
const db = {
  rows: async (table, query = '') => (query.startsWith('select=status,note') ? [state.updates.filter((item) => item.table === table).at(-1).row] : null) || state.tables[table] || (table === 'auto_settings' ? [state.settings].filter(Boolean) : table === 'cvs' ? [{ updated_at: 'v1', content: fullCv }] : []),
  insert: async (table, rows) => { state.inserts.push({ table, rows }) },
  file: async () => Buffer.from('%PDF-1.4 test'),
  rpc: async () => state.claims.shift() || [],
  update: async (table, query, row) => { state.updates.push({ table, query, row }); return table === 'auto_runs' ? state.runs.splice(0) : table === 'auto_reports' && row.claimed_at ? state.missed.splice(0) : query.includes('status=eq.review') ? state.reviews.splice(0).map((item) => ({ ...item, ...row })) : [row] },
  remove: async (table) => { state.removed.push(table) }
}
mock.module('../models/adminData.model.js', { namedExports: { createSupabaseAdmin: () => db } })
mock.module('../models/jobOffer.model.js', { namedExports: { collectOffers: async () => ({ get jobs() { state.searches += 1; return state.jobs }, sites: 14, failed: [] }) } })
mock.module('../models/gmail.model.js', { namedExports: {
  NEEDS_GMAIL: new Set(['GMAIL_NOT_CONNECTED', 'GMAIL_SCOPE_MISSING']),
  getGoogleSender: async () => { if (state.gmail) throw state.gmail; return { token: 't', email: 'moi@example.org' } },
  getReadySender: async () => { if (state.gmail) throw state.gmail; return { token: 't', email: 'moi@example.org' } },
  sendGmailMessage: async (_token, mime) => { if (state.refusal) throw state.refusal; state.sent.push(mime) }
} })
mock.module('../models/gemini.model.js', { namedExports: { generateText: async (options) => ({ text: await state.ai(options) }) } })
mock.module('../models/push.model.js', { namedExports: { pushTo: async (base, users, push) => { state.pushes.push(push); return realPush.pushTo(base, users, push) } } })
mock.module('../middlewares/clerkAuth.js', { namedExports: { getClerkUserId: async (req) => req.headers.user || null } })
const { default: matin } = await import('./matin.controller.js')
process.env.SUPABASE_URL = 'https://x'
process.env.SUPABASE_SECRET_KEY = 'test'

const token = '11111111-2222-3333-4444-555555555555'
let calls = 0
// Une adresse IP par appel : la limite par adresse n'est pas le sujet de ces tests.
async function call(body, headers = {}) {
  Object.assign(state, { updates: [], inserts: [], removed: [], sent: [], pushes: [], searches: 0 })
  const res = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this }, end() { return this } }
  await matin({ method: 'POST', headers: { 'x-forwarded-for': `ip${calls += 1}`, ...headers }, body, url: '/api/matin' }, res)
  return res
}
const claimed = (fields) => [{ id: 'r1', user_id: 'u1', day: '2026-12-28', email_status: 'none', ...fields }]
const reports = () => state.updates.filter(({ table }) => table === 'auto_reports').map(({ row }) => row)

const today = new Date().toISOString().slice(0, 10)
const offer = { id: 'o1', title: 'Comptable', company: 'Wouri Finance', city: 'Douala', country: 'Cameroun', source: 'MinaJobs', url: 'https://cm.minajobs.net/emplois/x-1', publishedAt: today, expiresAt: null, description: 'CV à rh@wourifinance.cm', contactEmails: ['rh@wourifinance.cm'] }
const send = (fields) => [{ id: 's1', user_id: 'u1', mode: 'live', offer_id: 'o1', url: offer.url, to_email: 'rh@wourifinance.cm', score: 90, status: 'sending', offer, ...fields }]
const sends = () => state.updates.filter(({ table }) => table === 'auto_sends').map(({ row }) => row)
const settingsSaved = () => state.updates.filter(({ table }) => table === 'auto_settings').map(({ row }) => row)
const gmailError = (code) => Object.assign(new Error('Aucun compte Gmail connecté.'), { code, status: 409 })
const inserted = (table) => state.inserts.filter((item) => item.table === table).flatMap((item) => item.rows)

// Le corps d'un e-mail est en base64, coupé en lignes de 76 caractères.
const readMail = (mime) => [...mime.matchAll(/base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/g)].map(([, text]) => Buffer.from(text, 'base64').toString('utf8')).join('\n')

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
  // Les liens mènent au site public, pas à Vercel qui ne sert que de relais.
  assert.match(readMail(state.sent[0]), /https:\/\/douzcv\.[a-z0-9]+\.workers\.dev\/candidatures/)
  assert.doesNotMatch(readMail(state.sent[0]), /vercel\.app/)
})

test('offre d’un jour creux déjà montrée : elle reçoit quand même sa candidature, une seule fois', async () => {
  const old = { ...offer, publishedAt: new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10) }
  Object.assign(state, { jobs: [old], ai: async () => JSON.stringify({ r: [[0, 90, 'même métier']] }), settings: { ...state.settings, apply_mode: 'live' }, tables: { auto_reports: [{ offers: [{ id: 'o1' }] }] } })
  Object.assign(state, { runs: [{ kind: 'report' }], claims: [claimed()] })
  await call({ token })
  assert.deepEqual(inserted('auto_sends').map((row) => row.offer_id), ['o1'])
  assert.deepEqual(reports()[0].offers.map(({ id, plan, reason }) => [id, plan, reason]), [['o1', 'auto', 'même métier']])
  // Déjà mise en file un autre matin (même en échec) : ni candidature ni nouvelle annonce.
  state.tables.auto_sends = [{ url: old.url, to_email: 'rh@wourifinance.cm', status: 'failed', offer: old }]
  Object.assign(state, { runs: [{ kind: 'report' }], claims: [claimed()] })
  await call({ token })
  assert.deepEqual([inserted('auto_sends').length, reports()[0].offers.length], [0, 0])
  Object.assign(state, { jobs: [], tables: {}, settings: { ...state.settings, apply_mode: 'off' }, ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })
})

test('7 h sans Gmail : rien n’est cherché, préparé ni envoyé ; la personne est prévenue, une seule fois', async () => {
  for (const apply_mode of ['off', 'test', 'live']) {
    for (const code of ['GMAIL_NOT_CONNECTED', 'GMAIL_SCOPE_MISSING']) {
      Object.assign(state, { runs: [{}], claims: [claimed()], jobs: [offer], tables: {}, gmail: gmailError(code), settings: { ...state.settings, apply_mode } })
      assert.deepEqual((await call({ token })).data, { served: 1, failed: 0 })
      assert.deepEqual([state.searches, inserted('auto_sends').length, state.sent.length], [0, 0, 0], `${apply_mode} ${code}`)
      assert.match(reports()[0].title, /En pause : connectez votre Gmail/)
      assert.deepEqual(reports().at(-1), { status: 'done', email_status: 'failed' })
      assert.deepEqual(settingsSaved(), [{ apply_failures: 2 }]) // plus rien de la file ne part
      assert.match(state.pushes[0].body, /Connectez-le/)
      // Le lendemain, toujours sans Gmail : le rapport le redit, le téléphone ne sonne plus.
      Object.assign(state, { runs: [{}], claims: [claimed()], tables: { auto_reports: [{ title: 'En pause : connectez votre Gmail', offers: [] }] } })
      await call({ token })
      assert.deepEqual([reports().length, state.pushes.length], [2, 0])
    }
  }
  Object.assign(state, { gmail: null, jobs: [], tables: {}, settings: { ...state.settings, apply_mode: 'off' } })
})

test('7 h : Gmail connecté de nouveau, la pause est levée et tout repart', async () => {
  Object.assign(state, { runs: [{}], claims: [claimed()], jobs: [offer], ai: async () => JSON.stringify({ r: [[0, 90, 'ok']] }), settings: { ...state.settings, apply_mode: 'live', apply_failures: 2 } })
  await call({ token })
  assert.deepEqual(settingsSaved(), [{ apply_failures: 0 }])
  assert.deepEqual([inserted('auto_sends').length, state.sent.length], [1, 1])
  // Panne passagère de Gmail : ce n'est pas à la personne d'agir, l'envoi automatique n'est pas mis en pause.
  Object.assign(state, { runs: [{}], claims: [claimed()], gmail: Object.assign(new Error('panne'), { code: 'GMAIL_UNAVAILABLE' }), settings: { ...state.settings, apply_failures: 0 } })
  await call({ token })
  assert.deepEqual([settingsSaved().length, reports().at(-1).email_status], [0, 'failed'])
  assert.match(reports().at(-1).body, /vérifiez la connexion à Gmail/)
  // Google dit non au moment d'envoyer le rapport : pause, et une seule notification, celle qui dit quoi faire.
  Object.assign(state, { runs: [{}], claims: [claimed()], gmail: null, refusal: gmailError('GMAIL_SCOPE_MISSING') })
  await call({ token })
  assert.deepEqual(settingsSaved(), [{ apply_failures: 2 }])
  assert.deepEqual(state.pushes.map(({ title }) => title), ['En pause : connectez votre Gmail'])
  Object.assign(state, { refusal: null, jobs: [], ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) }, settings: { ...state.settings, apply_mode: 'off', apply_failures: 0 } })
})

test('Gmail coupé en pleine journée : la file s’arrête au premier refus et la personne est prévenue', async () => {
  Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()], gmail: gmailError('GMAIL_NOT_CONNECTED') })
  assert.deepEqual((await call({ token })).data, { sent: 0, failed: 1 })
  assert.equal(state.sent.length, 0)
  assert.equal(sends().at(-1).status, 'failed')
  assert.ok(settingsSaved().every((row) => row.apply_failures === 2))
  assert.deepEqual(state.pushes.map(({ title }) => title), ['En pause : connectez votre Gmail'])
  state.gmail = null
})

test('avant de démarrer : le serveur dit si Gmail peut vraiment envoyer', async () => {
  assert.equal((await call({ action: 'gmail' })).code, 401)
  assert.deepEqual((await call({ action: 'gmail' }, { user: 'u1' })).data, { email: 'moi@example.org' })
  state.gmail = gmailError('GMAIL_SCOPE_MISSING')
  const refused = await call({ action: 'gmail' }, { user: 'u1' })
  assert.deepEqual([refused.code, refused.data.code], [409, 'GMAIL_SCOPE_MISSING'])
  state.gmail = null
})

test('CV supprimé ou exemple demandé sans CV complet : refusé clairement', async () => {
  Object.assign(state, { runs: [{}], claims: [claimed()], settings: { ...state.settings, cv_id: null } })
  await call({ token })
  assert.match(reports()[0].title, /En pause : choisissez un CV/)
  assert.equal((await call({}, { user: 'u1' })).code, 400)
  Object.assign(state, { settings: { ...state.settings, cv_id: 'c1' }, tables: { cvs: [{ updated_at: 'v1', content: { ...fullCv, skills: ['Excel'] } }] } })
  assert.equal((await call({}, { user: 'u1' })).code, 409)
  assert.equal(state.searches, 0)
  state.tables = {}
})

test('reprise après une coupure en plein envoi : pas de second e-mail', async () => {
  Object.assign(state, { runs: [{}], claims: [claimed({ email_status: 'sending' })] })
  await call({ token })
  assert.equal(state.sent.length, 0)
  assert.deepEqual(reports(), [{ status: 'done' }])
})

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

test('candidatures spontanées : seulement si activées, après les vraies offres, et sans dépasser le maximum du jour', async () => {
  const ad = (id) => ({ ...offer, id, title: 'Chauffeur', company: `Société ${id}`, url: `https://site.cm/${id}`, description: `CV à rh@${id}.cm`, contactEmails: [`rh@${id}.cm`] })
  const jobs = [offer, ad('a'), ad('b'), ad('c'), ad('d')]
  const ai = async () => JSON.stringify({ r: [[0, 90, 'ok'], [1, 10, ''], [2, 30, ''], [3, 20, ''], [4, 5, '']] })
  const { settings } = state
  const morning = async (fields, tables = {}) => {
    Object.assign(state, { runs: [{ kind: 'report' }], claims: [claimed()], jobs, ai, tables, settings: { ...settings, apply_mode: 'live', apply_max: 3, ...fields } })
    await call({ token })
    return inserted('auto_sends').map((row) => row.offer_id)
  }
  try {
    assert.deepEqual(await morning({}), ['o1'])
    assert.deepEqual(await morning({ apply_open: true }), ['o1', 'spontanee_b', 'spontanee_c'])
    assert.match(reports()[0].body, /- Candidature spontanée, Société b/)
    assert.match(readMail(state.sent[0]), /2 candidatures spontanées.*Société b<br>Société c/s)
    // Un message déjà parti aujourd'hui prend une place.
    const gone = { mode: 'live', status: 'sent', sent_at: new Date().toISOString(), created_at: new Date().toISOString(), url: 'https://site.cm/z', to_email: 'rh@z.cm', offer_id: 'z' }
    assert.deepEqual(await morning({ apply_open: true }, { auto_sends: [{ ...gone, offer }] }), ['o1', 'spontanee_b'])
    // Une candidature spontanée passée ne bloque pas la vraie offre de la même entreprise.
    assert.deepEqual(await morning({ apply_open: true }, { auto_sends: [{ ...gone, offer, sent_at: '2020-01-01', to_email: 'rh@wourifinance.cm', offer_id: 'spontanee_x' }] }), ['o1', 'spontanee_b', 'spontanee_c'])

    const past = async (row, tables) => { Object.assign(state, { tables, runs: [{ kind: 'send' }], claims: [send(row)] }); await call({ token }); return sends()[0].status }
    const before = [{ id: 'x', offer_id: 'spontanee_x' }]
    const open = { offer_id: 'spontanee_b', url: 'https://site.cm/b#candidature-spontanee', offer: { ...ad('b'), id: 'spontanee_b', title: 'Candidature spontanée' } }
    assert.equal(await past({}, { auto_sends: before, application_emails: [{ id: 'e', applications: { job_offer_id: 'spontanee_x' } }] }), 'sent')
    assert.equal(await past(open, { auto_sends: before }), 'skipped')
    assert.equal(await past(open, {}), 'sent')
    assert.match(readMail(state.sent[0]), /candidature spontanée au poste de Comptable/)
  } finally {
    Object.assign(state, { jobs: [], tables: {}, settings, ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })
  }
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
  state.gmail = gmailError('GMAIL_NOT_CONNECTED')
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
  assert.deepEqual(state.pushes.map(({ title, tag }) => [title, tag]), [['Message envoyé à Wouri Finance', 'envoi-s1']])
})

test('CV pas rempli à 100 % : aucune candidature ne part, même déjà dans la file, et la raison est dite', async () => {
  const { settings, ai } = state
  Object.assign(state, { settings: { ...settings, apply_mode: 'live' }, jobs: [offer], ai: async () => JSON.stringify({ r: [[0, 90, 'ok']] }), tables: { cvs: [{ updated_at: 'v1', content: { ...fullCv, education: [] } }] } })
  try {
    Object.assign(state, { runs: [{}], claims: [claimed()] })
    await call({ token })
    assert.deepEqual([inserted('auto_sends').length, state.searches], [0, 0])
    assert.match(reports()[0].title, /En pause : votre CV n’est pas terminé/)
    // Son Gmail marche : elle le lit aussi dans sa boîte mail, jamais chez un recruteur.
    assert.equal(state.sent.length, 1)
    assert.match(state.sent[0], /^To: moi@example\.org/m)

    Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()] })
    await call({ token })
    assert.equal(state.sent.length, 0)
    assert.equal(sends().at(-1).status, 'failed')
    assert.match(sends().at(-1).note, /Au moins une formation/)

    const trial = await call({ action: 'trial' }, { user: 'u1' })
    assert.equal(trial.code, 409)
    assert.equal(state.sent.length, 0)
  } finally {
    Object.assign(state, { settings, ai, jobs: [], tables: {}, runs: [], claims: [] })
  }
})

test('déjà postulé à la main, ou recruteur déjà joint : écarté sans envoi', async () => {
  for (const tables of [{ applications: [{ id: 'a1', status: 'applied' }] }, { application_emails: [{ id: 'e1' }] }]) {
    Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()], tables })
    await call({ token })
    assert.equal(state.sent.length, 0)
    assert.equal(sends()[0].status, 'skipped')
    assert.equal(state.pushes.length, 0, 'rien n’est parti : rien à annoncer')
  }
  state.tables = {}
})

test('Gmail refuse ou ne confirme pas : jamais relancé, compté pour la pause', async () => {
  for (const [code, status] of [['GMAIL_QUOTA', 'failed'], ['GMAIL_UNAVAILABLE', 'unknown']]) {
    Object.assign(state, { runs: [{ kind: 'send' }], claims: [send()], refusal: Object.assign(new Error('x'), { code }) })
    assert.deepEqual((await call({ token })).data, { sent: 0, failed: 1 })
    assert.equal(sends()[0].status, status)
    assert.ok(!state.pushes.some(({ title }) => /envoyé/.test(title)))
    assert.equal(state.updates.at(-1).row.apply_failures, 1)
    assert.equal(state.inserts.length, 0)
  }
  state.refusal = null
})

const gmailOffer = { ...offer, id: 'o2', title: 'Comptable', company: 'Quincaillerie Mballa', url: 'https://cm.minajobs.net/emplois/x-2', description: 'CV à quincaillerie@gmail.com', contactEmails: ['quincaillerie@gmail.com'] }
const review = (fields) => send({ status: 'review', to_email: 'quincaillerie@gmail.com', offer_id: 'o2', url: gmailOffer.url, offer: gmailOffer, subject: 'Avant', body: 'Avant', ...fields })
const validate = (body = {}, user = 'u1') => call({ action: 'validate', id: token, subject: 'Ma candidature', body: 'Bonjour,\nmon texte.', ...body }, { user })

test('adresse gratuite à 7 h : message prêt, à valider, jamais mis dans la file d’envoi', async () => {
  const ai = async ({ json }) => { if (json === false) throw new Error('x'); return JSON.stringify({ r: [[0, 90, 'ok'], [1, 88, 'ok']] }) }
  Object.assign(state, { runs: [{ kind: 'report' }], claims: [claimed()], jobs: [offer, gmailOffer], ai, settings: { ...state.settings, apply_mode: 'live' } })
  await call({ token })
  const rows = inserted('auto_sends')
  assert.deepEqual(rows.map((row) => [row.to_email, row.status]), [['rh@wourifinance.cm', 'queued'], ['quincaillerie@gmail.com', 'review']])
  assert.equal(rows[0].body, '')
  assert.match(rows[1].body, /Quincaillerie Mballa/)
  assert.equal(state.sent.length, 1)
  assert.match(state.sent[0], /^To: moi@example\.org/m)
  assert.match(reports()[0].body, /À valider par vous.*- Comptable, Quincaillerie Mballa/s)
  state.jobs = []
})

test('« Envoyer » : le texte de la personne part une seule fois et rejoint le Suivi', async () => {
  state.reviews = review()
  const done = await validate()
  assert.deepEqual([done.code, done.data.status], [200, 'sent'])
  assert.equal(done.data.applicationId, inserted('applications')[0].id)
  assert.equal(state.sent.length, 1)
  assert.match(state.sent[0], /^To: quincaillerie@gmail\.com/m)
  assert.ok(state.sent[0].replace(/\s/g, '').includes(Buffer.from('Bonjour,\r\nmon texte.').toString('base64')))
  const [{ query }] = state.updates
  for (const part of ['user_id=eq.u1', 'status=eq.review', 'mode=eq.live', 'created_at=gte.']) assert.ok(query.includes(part), part)
  // Second clic : la ligne n'est plus « à valider ».
  assert.deepEqual([(await validate()).code, state.sent.length], [409, 0])
})

test('« Envoyer » refusé : sans connexion, texte vide, identifiant piégé, CV modifié, envois arrêtés', async () => {
  const saved = state.settings
  for (const [body, user, settings, code] of [
    [{}, null, {}, 401], [{ body: ' ' }, 'u1', {}, 400], [{ subject: '' }, 'u1', {}, 400], [{ body: 'x'.repeat(5001) }, 'u1', {}, 400],
    [{ id: 'x&user_id=neq.u1' }, 'u1', {}, 400], [{}, 'u1', { pdf_for: 'v0' }, 409], [{}, 'u1', { enabled: false }, 409]
  ]) {
    Object.assign(state, { reviews: review(), settings: { ...saved, ...settings } })
    assert.deepEqual([(await validate(body, user)).code, state.sent.length], [code, 0])
  }
  Object.assign(state, { settings: saved, reviews: [] })
})

test('« Envoyer » : Gmail refuse, la carte revient avec le texte ; pas de réponse de Gmail, elle n’est pas renvoyée', async () => {
  Object.assign(state, { reviews: review(), refusal: Object.assign(new Error('Quota d’envoi Gmail atteint.'), { code: 'GMAIL_QUOTA' }) })
  const refused = await validate()
  assert.deepEqual([refused.code, refused.data.error], [502, 'Quota d’envoi Gmail atteint.'])
  assert.deepEqual([sends().at(-1).status, sends().at(-1).body], ['review', 'Bonjour,\nmon texte.'])
  Object.assign(state, { reviews: review(), refusal: Object.assign(new Error('x'), { code: 'GMAIL_UNAVAILABLE' }) })
  assert.equal((await validate()).data.status, 'unknown')
  Object.assign(state, { refusal: null, reviews: review(), tables: { application_emails: [{ id: 'e1' }] } })
  assert.deepEqual([(await validate()).data.status, state.sent.length], ['skipped', 0])
  Object.assign(state, { tables: {}, settings: { ...state.settings, apply_mode: 'off' }, ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })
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

test('7 h : une notification part à qui a accepté ; sa panne ne fait pas échouer le rapport', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => { calls.push(url); throw new Error('réseau') })
  const settings = { user_id: 'u1', enabled: true, cv_id: 'c1', country: 'Cameroun', city: '', remote: false, apply_mode: 'off', last_seen_at: new Date().toISOString() }
  Object.assign(state, { settings, runs: [{}], claims: [claimed()], jobs: [offer], ai: async () => JSON.stringify({ r: [[0, 90, 'ok']] }) })
  state.tables.push_keys = [{ public_key: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', private_key: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }]
  state.tables.push_subscriptions = [{ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', user_id: 'u1', p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }]
  assert.deepEqual((await call({ token })).data, { served: 1, failed: 0 })
  assert.deepEqual(calls, ['https://fcm.googleapis.com/fcm/send/abc'])
  assert.deepEqual(reports().map((row) => row.email_status), ['sending', 'sent'])
  // Rien à dire ce matin : le téléphone reste silencieux.
  Object.assign(state, { runs: [{}], claims: [claimed()], jobs: [] })
  await call({ token })
  assert.equal(calls.length, 1)
  delete state.tables.push_subscriptions
})

test('matinée manquée : rattrapée dans la journée, une seule fois, et rien si une condition manque', async (t) => {
  const settings = { user_id: 'u1', enabled: true, cv_id: 'c1', country: 'Cameroun', city: '', remote: false, apply_mode: 'live', apply_max: 5, apply_failures: 0, last_seen_at: `${today}T14:00:00Z`, pdf_for: 'v1' }
  const search = (body = {}) => call({ action: 'search', ...body }, { user: 'u1' })
  const claims = () => state.updates.filter(({ table, row }) => table === 'auto_reports' && row.claimed_at)
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(`${today}T14:00:00Z`) })
  Object.assign(state, { settings, jobs: [offer], tables: {}, gmail: null, ai: async () => JSON.stringify({ r: [[0, 90, 'ok']] }), missed: claimed({ day: today }) })
  assert.deepEqual((await search()).data, { started: true })
  assert.deepEqual([inserted('auto_sends').length, state.sent.length], [1, 1])
  // Il est 15 h à Douala : on ne parle plus de « ce matin ».
  assert.match(reports().find((row) => row.title).title, /^Aujourd’hui : une offre/)
  assert.match(state.pushes[0]?.title || 'Une offre pour vous aujourd’hui', /aujourd’hui$/)
  // Sans demande particulière, seule une matinée en pause est refaite ; de nouveaux réglages remplacent le rapport du jour.
  assert.match(decodeURIComponent(claims()[0].query), /title\.like\.En pause\*/)
  state.missed = claimed({ day: today })
  await search({ isNew: true })
  assert.doesNotMatch(decodeURIComponent(claims()[0].query), /En pause/)
  // Déjà fait ou déjà en cours (deux onglets) : aucune recherche.
  assert.deepEqual([(await search()).data, state.searches, state.sent.length], [{ started: false }, 0, 0])
  // Gmail coupé : le rapport du jour n'est même pas touché.
  Object.assign(state, { gmail: gmailError('GMAIL_SCOPE_MISSING'), missed: claimed({ day: today }) })
  assert.deepEqual([(await search()).code, claims().length, state.searches], [409, 0, 0])
  state.gmail = null
  // Avant 7 h, le passage du matin arrive ; après 18 h, plus rien ne partirait aujourd'hui.
  for (const hour of ['05:59', '17:00']) {
    t.mock.timers.setTime(Date.parse(`${today}T${hour}:00Z`))
    assert.deepEqual([(await search()).data, claims().length], [{ started: false }, 0], hour)
  }
  t.mock.timers.setTime(Date.parse(`${today}T14:00:00Z`))
  // Toujours en pause (PDF du CV périmé) : refaire la recherche ne servirait à rien.
  state.settings = { ...settings, pdf_for: 'v0' }
  assert.deepEqual([(await search()).data, claims().length], [{ started: false }, 0])
  state.settings = { ...settings, enabled: false }
  assert.deepEqual([(await search()).data, claims().length], [{ started: false }, 0])
})

test('annonce sans e-mail : le message est écrit pour la personne, rien n’est envoyé ni enregistré', async () => {
  const prepare = (offerId, user = 'u1') => call({ action: 'prepare', offerId }, { user })
  Object.assign(state, { settings: { ...state.settings, enabled: true, cv_id: 'c1' }, tables: { job_offers: [{ ...offer, description: 'Postulez sur le site.' }] }, gmail: gmailError('GMAIL_NOT_CONNECTED'), ai: async () => { throw Object.assign(new Error('quota'), { status: 429 }) } })
  // Sans Gmail aussi : c'est la personne qui postule, sur le site de l'annonce.
  const { code, data } = await prepare('o1')
  assert.deepEqual([code, data.english], [200, false])
  assert.match(data.body, /Comptable au sein de Wouri Finance[^]*Awa Ngono/)
  assert.deepEqual([state.sent.length, state.updates.length, state.inserts.length], [0, 0, 0])
  assert.deepEqual([(await prepare('')).code, (await prepare({ a: 1 })).code, (await prepare('o1', '')).code], [400, 400, 401])
  state.tables.job_offers = []
  assert.equal((await prepare('disparue')).code, 404)
  Object.assign(state, { gmail: null, tables: { cvs: [{ updated_at: 'v1', content: { ...fullCv, skills: [] } }], job_offers: [offer] } })
  assert.equal((await prepare('o1')).code, 409) // CV pas rempli à 100 %
  state.tables = {}
})
