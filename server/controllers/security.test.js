// Tests d'attaque simulée sur l'API (sans réseau) : Clerk, Gmail et Gemini sont remplacés par des faux.
// Lancement : npm run test:server
import { describe, it, mock, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const sent = []
mock.module('../middlewares/clerkAuth.js', {
  namedExports: {
    getClerkUserId: async (req) => {
      const header = req.headers?.authorization || ''
      return header === 'Bearer valide' ? `user_${req.headers['x-test-user'] || 'a'}` : null
    }
  }
})
mock.module('../models/gmail.model.js', {
  namedExports: {
    getGoogleSender: async () => ({ email: 'moi@gmail.com', name: 'Moi', token: 'faux' }),
    sendGmailMessage: async (_token, mime) => { sent.push(mime); return { id: 'msg_1' } }
  }
})
mock.module('../models/gemini.model.js', {
  namedExports: { generateText: async () => ({ text: 'ok', model: 'faux' }), createVoiceToken: async (words) => ({ token: 'jeton', words }) }
})
mock.module('../models/jobOffer.model.js', {
  namedExports: { searchJobOffers: async () => [] }
})

const { default: mailController } = await import('./mail.controller.js')
const { default: geminiController } = await import('./gemini.controller.js')
const { default: jobsController } = await import('./jobs.controller.js')
const { isAllowedOrigin, publicError } = await import('../middlewares/security.js')

let ipCounter = 0
function call(controller, { method = 'POST', body = {}, headers = {}, query = {} } = {}) {
  ipCounter += 1
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(key, value) { this.headers[key.toLowerCase()] = value },
      status(code) { this.statusCode = code; return this },
      json(data) { resolve({ status: this.statusCode, body: data, headers: this.headers }) },
      end() { resolve({ status: this.statusCode, body: null, headers: this.headers }) }
    }
    const req = { method, body, query, url: '/test', headers: { 'x-forwarded-for': `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`, ...headers } }
    controller(req, res)
  })
}

const auth = (user = 'a') => ({ authorization: 'Bearer valide', 'x-test-user': user })
const pdf = { filename: 'cv.pdf', contentType: 'application/pdf', base64: Buffer.from('%PDF-1.4 test').toString('base64') }
const mail = (extra = {}) => ({ to: 'rh@entreprise.cm', subject: 'Candidature', text: 'Bonjour', ...extra })

describe('Attaque simulée : envoi d’e-mails', () => {
  beforeEach(() => { sent.length = 0 })

  it('refuse un visiteur non connecté', async () => {
    const result = await call(mailController, { body: mail() })
    assert.equal(result.status, 401)
  })

  it('refuse un faux jeton', async () => {
    const result = await call(mailController, { body: mail(), headers: { authorization: 'Bearer pirate' } })
    assert.equal(result.status, 401)
  })

  it('refuse un fichier exécutable déguisé', async () => {
    const exe = { filename: 'cv.pdf.exe', contentType: 'application/x-msdownload', base64: 'TVqQAAMAAAAEAAAA' }
    const result = await call(mailController, { body: mail({ attachments: [exe] }), headers: auth('exe') })
    assert.equal(result.status, 400)
    assert.equal(sent.length, 0)
  })

  it('refuse un faux PDF (extension .pdf mais contenu HTML)', async () => {
    const fake = { filename: 'cv.pdf', contentType: 'application/pdf', base64: Buffer.from('<script>alert(1)</script>').toString('base64') }
    const result = await call(mailController, { body: mail({ attachments: [fake] }), headers: auth('fake') })
    assert.equal(result.status, 400)
  })

  it('refuse des pièces jointes trop lourdes', async () => {
    const big = { ...pdf, base64: `JVBER${'A'.repeat(4_300_000)}` }
    const result = await call(mailController, { body: mail({ attachments: [big] }), headers: auth('big') })
    assert.equal(result.status, 413)
  })

  it('refuse l’injection d’en-têtes dans l’objet et le destinataire', async () => {
    const bad = await call(mailController, { body: mail({ to: 'a@b.cm\r\nBcc: victime@x.com' }), headers: auth('inj') })
    assert.equal(bad.status, 400)
    const ok = await call(mailController, { body: mail({ subject: 'Objet\r\nBcc: victime@x.com' }), headers: auth('inj2') })
    assert.equal(ok.status, 200)
    assert.ok(!/\r\nBcc:/i.test(sent[0]), 'aucun en-tête Bcc injecté')
  })

  it('accepte un vrai PDF', async () => {
    const result = await call(mailController, { body: mail({ attachments: [pdf] }), headers: auth('pdf') })
    assert.equal(result.status, 200)
  })

  it('limite les envois répétés (anti-spam)', async () => {
    const statuses = []
    for (let i = 0; i < 12; i += 1) statuses.push((await call(mailController, { body: mail(), headers: auth('spam') })).status)
    assert.equal(statuses.filter((status) => status === 200).length, 10)
    assert.equal(statuses.at(-1), 429)
  })
})

describe('Attaque simulée : assistant IA', () => {
  it('refuse un visiteur non connecté', async () => {
    const result = await call(geminiController, { body: { prompt: 'bonjour' } })
    assert.equal(result.status, 401)
  })

  it('refuse un texte démesuré (vol de quota)', async () => {
    const result = await call(geminiController, { body: { prompt: 'x'.repeat(50_000) }, headers: auth('long') })
    assert.equal(result.status, 413)
  })

  it('refuse une voix démesurée ou un faux fichier son', async () => {
    const live = (headers, name) => call(geminiController, { body: { live: true, name }, headers })
    assert.equal((await live({})).status, 401)
    const { body } = await live(auth('micro'), 'Leon <b>Atangana</b> ' + 'x'.repeat(500))
    assert.deepEqual([body.token, body.words.slice(0, 2)], ['jeton', ['Leon', 'b']])
    assert.ok(body.words.every((word) => word.length <= 80 && !/[<>]/.test(word)))
    assert.equal((await live(auth('micro'), { a: 1 })).status, 200)
    for (let i = 0; i < 28; i += 1) await live(auth('micro'))
    assert.equal((await live(auth('micro'))).status, 429)
    const send = async (audio) => (await call(geminiController, { body: { prompt: 'p', audio }, headers: auth('voix') })).status
    assert.equal(await send({ mimeType: 'audio/webm', data: 'x'.repeat(4_000_001) }), 413)
    for (const audio of [null, 'x', { mimeType: 'text/html', data: 'x' }, { mimeType: 'audio/webm', data: 5 }, { mimeType: ['audio/webm'], data: '' }]) assert.equal(await send(audio), 400)
  })

  it('limite les appels répétés', async () => {
    let last = 0
    for (let i = 0; i < 45; i += 1) last = (await call(geminiController, { body: { prompt: 'p' }, headers: auth('flood') })).status
    assert.equal(last, 429)
  })
})

describe('Attaque simulée : CORS et offres', () => {
  it('limite les recherches par compte : une adresse partagée (opérateur mobile, Cloudflare) ne bloque pas les autres', async () => {
    const search = (user) => call(jobsController, { method: 'GET', headers: { ...auth(user), 'x-forwarded-for': '10.9.9.9' } })
    for (let i = 0; i < 20; i += 1) assert.equal((await search('presse')).status, 200)
    assert.equal((await search('presse')).status, 429)
    assert.equal((await search('voisin')).status, 200)
  })

  it('refuse la recherche d’offres à un visiteur non connecté', async () => {
    const result = await call(jobsController, { method: 'GET', query: { query: 'comptable' } })
    assert.equal(result.status, 401)
  })

  it('refuse un domaine non autorisé', async () => {
    const result = await call(jobsController, { method: 'GET', headers: { origin: 'https://site-pirate.com', host: 'douzcv.vercel.app' } })
    assert.equal(result.status, 403)
    assert.equal(result.headers['access-control-allow-origin'], undefined)
  })

  it('autorise le domaine de l’application, jamais « * »', async () => {
    const result = await call(jobsController, { method: 'GET', headers: { origin: 'https://douzcv.vercel.app', host: 'douzcv.vercel.app', ...auth() } })
    assert.equal(result.status, 200)
    assert.equal(result.headers['access-control-allow-origin'], 'https://douzcv.vercel.app')
  })

  it('n’accepte pas localhost en production', () => {
    const previous = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    assert.equal(isAllowedOrigin('http://localhost:5173', 'douzcv.vercel.app'), false)
    process.env.NODE_ENV = previous
  })

  it('nettoie une injection dans la recherche', async () => {
    const result = await call(jobsController, { method: 'GET', headers: auth(), query: { query: '<script>alert(1)</script>\' OR 1=1--', source: '../../etc' } })
    assert.equal(result.status, 200)
    assert.ok(!result.body.query.includes('<'))
  })
})

describe('Messages d’erreur', () => {
  it('ne renvoie jamais la trace technique d’une erreur imprévue', () => {
    const original = console.error
    console.error = () => {}
    const { status, message } = publicError(new TypeError('Cannot read properties of undefined (reading \'token\') at /var/task/server.js:12'))
    console.error = original
    assert.equal(status, 500)
    assert.ok(!message.includes('/var/task'))
  })
})
