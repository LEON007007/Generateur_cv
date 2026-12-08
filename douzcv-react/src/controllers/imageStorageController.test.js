// Lancer : npm test (dans douzcv-react)
import test from 'node:test'
import assert from 'node:assert/strict'
import { signImageOrForget } from './imageStorageController.js'

const storageAnswering = (answer) => ({
  storage: { from: () => ({ createSignedUrl: async () => answer }) }
})

test('une image absente du Storage est oubliée au lieu de bloquer le chargement', async () => {
  const supabase = storageAnswering({ data: null, error: { message: 'Object not found' } })
  assert.deepEqual(await signImageOrForget(supabase, 'avatars', 'u/photo-1.jpg'), { url: '', path: '' })
})

test('une image présente reçoit son URL signée et garde son chemin', async () => {
  const supabase = storageAnswering({ data: { signedUrl: 'https://x/signed' }, error: null })
  assert.deepEqual(await signImageOrForget(supabase, 'avatars', 'u/photo-1.jpg'), { url: 'https://x/signed', path: 'u/photo-1.jpg' })
})

test('une autre erreur (réseau) reste une erreur : le chemin n’est jamais effacé à tort', async () => {
  const supabase = storageAnswering({ data: null, error: { message: 'Failed to fetch' } })
  await assert.rejects(signImageOrForget(supabase, 'avatars', 'u/photo-1.jpg'), /Failed to fetch/)
})
