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
