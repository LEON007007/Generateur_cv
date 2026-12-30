import test from 'node:test'
import assert from 'node:assert/strict'

test('catalogue : des données qui n’arrivent jamais sont abandonnées', async (t) => {
  Object.assign(process.env, { SUPABASE_URL: 'https://example.com', SUPABASE_SECRET_KEY: 'essai' })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'warn', () => {})
  // La réponse commence, puis plus rien : seule la minuterie peut y mettre fin.
  t.mock.method(globalThis, 'fetch', async (_, { signal }) => ({ ok: true, json: () => new Promise((_resolve, reject) => { signal.addEventListener('abort', () => reject(signal.reason)) }) }))
  const { getRecentOffers } = await import('./jobCatalog.model.js')
  const reading = getRecentOffers()
  await new Promise((resolve) => { setImmediate(resolve) })
  t.mock.timers.tick(30000)
  assert.deepEqual(await reading, [])
})
