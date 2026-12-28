import test from 'node:test'
import assert from 'node:assert/strict'
import worker, { runHandler } from './worker.js'

const pages = []
const env = { ASSETS: { fetch: (request) => { pages.push(new URL(request.url).pathname); return new Response('page') } } }
const call = (path, init) => worker.fetch(new Request(`https://douzcv.test${path}`, init), env)

test('adresse de l’application : app.html ; /accueil : page d’accueil', async () => {
  await call('/modeles')
  await call('/accueil')
  assert.deepEqual(pages, ['/app', '/'])
})

test('fichier ou API inconnus : 404, jamais une page HTML', async () => {
  assert.equal((await call('/assets/ancien-123.js')).status, 404)
  assert.equal((await call('/api/inconnue')).status, 404)
})

test('vidéos et sons : servis par morceaux (iPhone)', async () => {
  const media = { ASSETS: { fetch: async () => new Response('0123456789', { headers: { 'Content-Type': 'video/mp4' } }) } }
  const get = (range) => worker.fetch(new Request('https://douzcv.test/videos/a.mp4', { headers: range ? { Range: range } : {} }), media)
  const cases = [['bytes=0-1', 206, '01', 'bytes 0-1/10'], ['bytes=8-', 206, '89', 'bytes 8-9/10'], ['bytes=-3', 206, '789', 'bytes 7-9/10'],
    ['bytes=5-999', 206, '56789', 'bytes 5-9/10'], ['bytes=10-', 416, '', 'bytes */10'], [null, 200, '0123456789', null]]
  for (const [range, status, body, contentRange] of cases) {
    const response = await get(range)
    assert.deepEqual([response.status, await response.text(), response.headers.get('Content-Range')], [status, body, contentRange])
  }
})

test('offres : confiées à JOBS_ORIGIN avec le seul jeton, sinon traitées ici', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => { calls.push([url, init]); return new Response('{}') })
  const jobs = (headers) => worker.fetch(new Request('https://douzcv.test/api/jobs?days=7', { headers }), { ...env, JOBS_ORIGIN: 'https://vercel.test' })
  await jobs({ Authorization: 'Bearer t', Cookie: 'secret=1' })
  assert.deepEqual(calls, [['https://vercel.test/api/jobs?days=7', { headers: { authorization: 'Bearer t' } }]])
  assert.equal((await jobs({})).status, 401)
  assert.equal(calls.length, 1)
})

for (const path of ['/api/matin', '/api/push']) test(`${path} : confié à JOBS_ORIGIN avec le seul jeton et la demande`, async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => { calls.push([url, init]); return new Response('{"sent":true}') })
  const request = new Request(`https://douzcv.test${path}`, { method: 'POST', body: '{"action":"trial"}', headers: { Authorization: 'Bearer t', Cookie: 'secret=1' } })
  const response = await worker.fetch(request, { ...env, JOBS_ORIGIN: 'https://vercel.test' })
  assert.deepEqual(await response.json(), { sent: true })
  assert.deepEqual(calls, [[`https://vercel.test${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', authorization: 'Bearer t' }, body: '{"action":"trial"}' }]])
})

test('les contrôleurs reçoivent req/res comme sur Vercel', async () => {
  const seen = {}
  const handler = async (req, res) => {
    Object.assign(seen, { method: req.method, query: req.query, body: req.body, ip: req.headers['x-forwarded-for'], auth: req.headers.authorization })
    res.setHeader('X-Test', 'ok')
    res.status(201).json({ ok: true })
  }
  const request = new Request('https://douzcv.test/api/x?days=7', {
    method: 'POST', body: '{"a":1}', headers: { 'CF-Connecting-IP': '1.2.3.4', Authorization: 'Bearer t' }
  })
  const response = await runHandler(handler, request, new URL(request.url))
  assert.deepEqual(seen, { method: 'POST', query: { days: '7' }, body: { a: 1 }, ip: '1.2.3.4', auth: 'Bearer t' })
  assert.equal(response.status, 201)
  assert.equal(response.headers.get('X-Test'), 'ok')
  assert.deepEqual(await response.json(), { ok: true })
})

test('vraie API sans connexion : 401 en JSON', async () => {
  const response = await call('/api/jobs?days=7')
  assert.equal(response.status, 401)
  assert.equal((await response.json()).success, false)
})
