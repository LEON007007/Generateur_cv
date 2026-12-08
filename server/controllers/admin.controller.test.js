// Lancement : npm run test:server
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminController } from './admin.controller.js';

const ENV = { ADMIN_USER_IDS: 'user_admin,user_admin2', SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SECRET_KEY: 'service' };

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.setHeader = (key, value) => { res.headers[key] = value; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  res.end = () => res;
  return res;
}

function setup({ env = ENV, userId = 'user_admin', deleteData } = {}) {
  const order = [];
  const clerk = {
    users: {
      getUserList: async (params) => { order.push(['list', params]); return { totalCount: 1, data: [{ id: 'user_x', firstName: 'Awa', emailAddresses: [], createdAt: 1, banned: false }] }; },
      banUser: async (id) => { order.push(['ban', id]); return { id, banned: true, emailAddresses: [] }; },
      unbanUser: async (id) => { order.push(['unban', id]); return { id, banned: false, emailAddresses: [] }; },
      deleteUser: async (id) => { order.push(['deleteUser', id]); return { id }; }
    }
  };
  const controller = createAdminController({
    getUserId: async () => userId,
    clerk,
    env,
    deleteData: deleteData || (async (id) => { order.push(['deleteData', id]); })
  });
  const run = async (method, { query = {}, body } = {}) => {
    const res = fakeRes();
    await controller({ method, headers: { authorization: 'Bearer t' }, query, body, url: '/api/admin/users' }, res);
    return res;
  };
  return { run, order };
}

test('sans connexion : 401', async () => {
  const { run } = setup({ userId: null });
  assert.equal((await run('GET')).statusCode, 401);
});

test('compte non admin : 403, Clerk jamais appelé', async () => {
  const { run, order } = setup({ userId: 'user_x' });
  assert.equal((await run('GET')).statusCode, 403);
  assert.equal((await run('POST', { body: { action: 'ban', userId: 'user_y' } })).statusCode, 403);
  assert.deepEqual(order, []);
});

test('ADMIN_USER_IDS absente : personne n’est admin', async () => {
  const { run } = setup({ env: {} });
  assert.equal((await run('GET')).statusCode, 403);
});

test('liste des inscrits : total et utilisateurs, plus actifs d’abord', async () => {
  const { run, order } = setup();
  const res = await run('GET', { query: { offset: '100', query: 'awa' } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.total, 1);
  assert.equal(res.body.users[0].id, 'user_x');
  assert.deepEqual(order[0], ['list', { limit: 100, offset: 100, orderBy: '-last_active_at', query: 'awa' }]);
});

test('tri : seules les clés connues passent à Clerk', async () => {
  const { run, order } = setup();
  await run('GET', { query: { sort: 'signin' } });
  await run('GET', { query: { sort: '-password' } });
  await run('GET', { query: { sort: 'constructor' } });
  assert.deepEqual(order.map(([, params]) => params.orderBy), ['-last_sign_in_at', '-last_active_at', '-last_active_at']);
});

test('cibles interdites : soi-même, un autre admin, un identifiant invalide', async () => {
  const { run, order } = setup();
  for (const userId of ['user_admin', 'user_admin2', 'pas-un-id', '']) {
    assert.equal((await run('POST', { body: { action: 'ban', userId } })).statusCode, 400, userId);
  }
  assert.equal((await run('POST', { body: { action: 'pirater', userId: 'user_y' } })).statusCode, 400);
  assert.deepEqual(order, []);
});

test('bloquer et débloquer', async () => {
  const { run, order } = setup();
  assert.equal((await run('POST', { body: { action: 'ban', userId: 'user_y' } })).body.user.banned, true);
  assert.equal((await run('POST', { body: { action: 'unban', userId: 'user_y' } })).body.user.banned, false);
  assert.deepEqual(order, [['ban', 'user_y'], ['unban', 'user_y']]);
});

test('supprimer : données effacées avant le compte Clerk', async () => {
  const { run, order } = setup();
  const res = await run('POST', { body: { action: 'delete', userId: 'user_y' } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(order, [['deleteData', 'user_y'], ['deleteUser', 'user_y']]);
});

test('supprimer : si les données résistent, le compte Clerk reste', async () => {
  const { run, order } = setup({ deleteData: async () => { throw new Error('boom'); } });
  const res = await run('POST', { body: { action: 'delete', userId: 'user_y' } });
  assert.equal(res.statusCode, 500);
  assert.equal(order.some(([step]) => step === 'deleteUser'), false);
});

test('supprimer sans clé service : 503 clair ; bloquer reste possible', async () => {
  const { run, order } = setup({ env: { ADMIN_USER_IDS: 'user_admin', SUPABASE_URL: 'https://p.supabase.co' } });
  const res = await run('POST', { body: { action: 'delete', userId: 'user_y' } });
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /SUPABASE_SECRET_KEY/);
  assert.equal((await run('POST', { body: { action: 'ban', userId: 'user_y' } })).statusCode, 200);
  assert.deepEqual(order, [['ban', 'user_y']]);
});

test('probe : dit seulement si le compte est admin, sans rien lister', async () => {
  const user = setup({ userId: 'user_x' });
  const asUser = await user.run('GET', { query: { probe: '1' } });
  assert.equal(asUser.statusCode, 200);
  assert.deepEqual(asUser.body, { isAdmin: false });
  const admin = setup();
  assert.deepEqual((await admin.run('GET', { query: { probe: '1' } })).body, { isAdmin: true });
  assert.deepEqual([...user.order, ...admin.order], []);
});
