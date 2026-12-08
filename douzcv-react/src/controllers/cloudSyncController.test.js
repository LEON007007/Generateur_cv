// Lancer : npm test (dans douzcv-react)
import test from 'node:test'
import assert from 'node:assert/strict'
import { saveCloudData } from './cloudSyncController.js'

const USER = 'user_test'
const IDS = { cvId: '11111111-1111-4111-8111-111111111111', coverLetterId: '22222222-2222-4222-8222-222222222222' }
const ORANGE = '33333333-3333-4333-8333-333333333333'
const MTN = '44444444-4444-4444-8444-444444444444'

// Fausse base Supabase : enregistre chaque appel (table, méthode, arguments).
// cvsRows : lignes renvoyées par l'écriture du brouillon (aucune = brouillon modifié ailleurs).
function fakeSupabase({ cvsRows = [{ updated_at: 'v2' }] } = {}) {
  const calls = []
  return {
    calls,
    from(table) {
      const query = {
        then: (resolve) => resolve({ data: table === 'cvs' ? cvsRows : null, error: null })
      }
      for (const method of ['upsert', 'update', 'delete', 'eq', 'in', 'not', 'select']) {
        query[method] = (...args) => { calls.push({ table, method, args }); return query }
      }
      return query
    }
  }
}

const state = (extra) => ({
  personalInfo: {}, experiences: [], education: [], skills: [], languages: [], coverLetter: {},
  applications: [{ id: ORANGE, title: 'Orange' }],
  ...extra
})

test('une candidature absente de cet onglet n’est jamais supprimée', async () => {
  // MTN a été ajoutée sur un autre appareil : cet onglet ne la connaît pas.
  const supabase = fakeSupabase()
  const { deletedIds } = await saveCloudData(supabase, state({ deletedApplicationIds: [] }), IDS, USER)

  assert.deepEqual(deletedIds, [])
  assert.equal(supabase.calls.some((call) => call.method === 'delete'), false)
})

test('seule la candidature supprimée ici est supprimée sur le serveur', async () => {
  const supabase = fakeSupabase()
  const { deletedIds } = await saveCloudData(supabase, state({ deletedApplicationIds: [MTN] }), IDS, USER)

  assert.deepEqual(deletedIds, [MTN])
  const deletion = supabase.calls.filter((call) => call.table === 'applications' && call.method !== 'upsert')
  assert.deepEqual(deletion.map((call) => call.method), ['delete', 'eq', 'in'])
  assert.deepEqual(deletion.find((call) => call.method === 'in').args, ['id', [MTN]])
  assert.deepEqual(deletion.find((call) => call.method === 'eq').args, ['user_id', USER])
})

test('le brouillon n’est écrasé que s’il n’a pas changé depuis son chargement', async () => {
  const supabase = fakeSupabase()
  const { draftVersion } = await saveCloudData(supabase, state(), { ...IDS, draftVersion: 'v1' }, USER)

  assert.equal(draftVersion, 'v2')
  const cvCalls = supabase.calls.filter((call) => call.table === 'cvs')
  assert.equal(cvCalls[0].method, 'update')
  assert.deepEqual(cvCalls.find((call) => call.method === 'eq' && call.args[0] === 'updated_at').args, ['updated_at', 'v1'])
})

test('brouillon modifié dans un autre onglet : rien n’est écrit, conflit signalé', async () => {
  const supabase = fakeSupabase({ cvsRows: [] })
  await assert.rejects(
    saveCloudData(supabase, state(), { ...IDS, draftVersion: 'v1' }, USER),
    (error) => error.code === 'draft-conflict'
  )
  assert.equal(supabase.calls.some((call) => call.table !== 'cvs'), false)
})
