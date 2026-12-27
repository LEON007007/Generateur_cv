import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteUserData, isAdmin, toAdminUser } from './admin.model.js';

test('isAdmin lit ADMIN_USER_IDS (espaces tolérés)', () => {
  const env = { ADMIN_USER_IDS: ' user_a , user_b ' };
  assert.equal(isAdmin('user_a', env), true);
  assert.equal(isAdmin('user_b', env), true);
  assert.equal(isAdmin('user_c', env), false);
});

test('isAdmin : liste vide ou absente → personne n’est admin', () => {
  assert.equal(isAdmin('user_a', {}), false);
  assert.equal(isAdmin('', { ADMIN_USER_IDS: '' }), false);
  assert.equal(isAdmin('', { ADMIN_USER_IDS: ',' }), false);
});

test('toAdminUser garde l’e-mail principal et marque les admins', () => {
  const user = toAdminUser({
    id: 'user_a', firstName: 'Awa', lastName: 'Ndi', imageUrl: 'https://img',
    primaryEmailAddressId: 'e2',
    emailAddresses: [{ id: 'e1', emailAddress: 'old@x.cm' }, { id: 'e2', emailAddress: 'awa@x.cm' }],
    createdAt: 1, lastSignInAt: 2, lastActiveAt: 3, banned: false
  }, new Set(['user_a']));
  assert.deepEqual(user, {
    id: 'user_a', name: 'Awa Ndi', email: 'awa@x.cm', imageUrl: 'https://img',
    createdAt: 1, lastSignInAt: 2, lastActiveAt: 3, banned: false, isAdmin: true
  });
});

// Faux Supabase : répond selon l'URL et garde la trace des appels.
function fakeFetch(answers = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers, body: init.body });
    const key = Object.keys(answers).find((part) => url.includes(part));
    const { status = 200, json = [] } = key ? answers[key] : {};
    return { ok: status < 400, status, json: async () => json, text: async () => JSON.stringify(json) };
  };
  return { calls, fetchImpl };
}

const config = (fetchImpl) => ({ url: 'https://p.supabase.co', serviceKey: 'service', fetchImpl });

test('deleteUserData efface les images puis le profil (cascade), avec la clé secrète', async () => {
  const { calls, fetchImpl } = fakeFetch({
    'list/avatars': { json: [{ name: 'photo-1.jpg' }] },
    'list/signatures': { json: [] },
    'list/auto-cv': { json: [{ name: 'cv.pdf' }] }
  });
  await deleteUserData('user_a', config(fetchImpl));

  assert.deepEqual(calls.map((call) => `${call.method} ${call.url.replace('https://p.supabase.co', '')}`), [
    'POST /storage/v1/object/list/avatars',
    'DELETE /storage/v1/object/avatars',
    'POST /storage/v1/object/list/signatures',
    'POST /storage/v1/object/list/auto-cv',
    'DELETE /storage/v1/object/auto-cv',
    'DELETE /rest/v1/profiles?id=eq.user_a'
  ]);
  assert.deepEqual(JSON.parse(calls[1].body), { prefixes: ['user_a/photo-1.jpg'] });
  assert.equal(calls[0].headers.apikey, 'service');
  assert.equal(calls[0].headers.Authorization, undefined);
});

test('deleteUserData échoue si le profil ne peut pas être effacé', async () => {
  const { fetchImpl } = fakeFetch({ 'rest/v1/profiles': { status: 500, json: { message: 'boom' } } });
  await assert.rejects(deleteUserData('user_a', config(fetchImpl)), /données/);
});
