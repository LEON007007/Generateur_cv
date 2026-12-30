import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const day = new Date().toISOString().slice(0, 10)
const known = { id: 'x_1', source: 'X', url: 'https://example.com/1', title: 'Comptable', city: 'Douala', country: 'Cameroun', publishedAt: day, expiresAt: null }
const asked = []
mock.module('./jobCatalog.model.js', { namedExports: { getKnownOffers: async () => new Map(), getRecentOffers: async (options) => { asked.push(options); return [known] }, saveOffers: async () => {} } })
const { collectOffers, searchJobOffers } = await import('./jobOffer.model.js')

const remote = { id: 9, url: 'https://remotive.com/9', title: 'Support Agent', company_name: 'Y', candidate_required_location: 'Worldwide', publication_date: `${day}T08:00:00`, job_type: 'full_time', description: '<p>Aide</p>' }

test('recherche : le site trop lent n’est pas attendu, les offres gardées restent', async (t) => {
  let reads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    reads += 1
    if (String(url).includes('remotive')) return new Response(JSON.stringify({ jobs: [remote] }), { headers: { 'content-type': 'application/json' } })
    await new Promise((resolve) => { setTimeout(resolve, 600) })
    throw new Error('coupé')
  })
  const start = Date.now()
  const [all, same] = await Promise.all([1, 2].map(() => collectOffers('', ['Remotive', 'AfriqueEmplois'], 200)))
  assert.ok(Date.now() - start < 550, `${Date.now() - start} ms`)
  assert.equal(same, all) // deux demandes en même temps : une seule lecture
  assert.equal(reads, 2)
  assert.deepEqual(all.failed, ['AfriqueEmplois'])
  assert.deepEqual(all.jobs.map(({ source }) => source), ['X', 'Remotive'])
})

test('offres gardées : rendues sans lire aucun site', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('aucun site ne doit être lu') })
  assert.deepEqual((await searchJobOffers({ days: 7, saved: true })).map(({ id }) => id), ['x_1'])
  assert.deepEqual(asked.at(-1), { days: 7, light: true })
})
