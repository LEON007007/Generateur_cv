// Lancement : npm run test:server
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminDataController } from './adminData.controller.js';
import { activityBuckets, activityFeed, signupsPerDay, sinceFilter, tally } from '../models/adminData.model.js';

const ENV = { ADMIN_USER_IDS: 'user_admin' };
const NOW = Date.parse('2026-12-12T12:00:00Z');
const DAY = 86400000;

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.setHeader = (key, value) => { res.headers[key] = value; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  res.end = () => res;
  return res;
}

function setup({ userId = 'user_admin', search } = {}) {
  const calls = [];
  const db = {
    rows: async (table, query) => { calls.push(['rows', table, query]); return table === 'cvs' ? [{ template: 'A', user_id: 'user_a', title: 'CV', updated_at: '2026-12-12T10:00:00Z' }, { template: 'A' }, { template: 'B' }] : []; },
    count: async (table) => { calls.push(['count', table]); return 3; },
    upsert: async (table, row) => { calls.push(['upsert', table, row]); },
    remove: async (table, query) => { calls.push(['remove', table, query]); }
  };
  const clerk = { users: { getUserList: async () => ({ data: [
    { id: 'user_a', firstName: 'Awa', emailAddresses: [], createdAt: NOW - 2 * DAY, lastActiveAt: NOW - 3600000 },
    { id: 'user_b', firstName: 'Ben', emailAddresses: [], createdAt: NOW - 20 * DAY, lastActiveAt: NOW - 10 * DAY, banned: true }
  ] }) } };
  const controller = createAdminDataController({ getUserId: async () => userId, clerk, db, env: ENV, now: () => NOW, search });
  const run = async (method, { query = {}, body } = {}) => {
    const res = fakeRes();
    await controller({ method, headers: {}, query, body, url: '/api/admin/data' }, res);
    return res;
  };
  return { run, calls };
}

test('données admin : 401 sans connexion, 403 hors admin, base jamais lue', async () => {
  assert.equal((await setup({ userId: null }).run('GET')).statusCode, 401);
  const { run, calls } = setup({ userId: 'user_x' });
  assert.equal((await run('GET')).statusCode, 403);
  assert.equal((await run('POST', { body: { action: 'deleteOffer', offerId: 'x' } })).statusCode, 403);
  assert.deepEqual(calls, []);
});

test('vue d’ensemble : inscrits, actifs, modèles utilisés, fil d’activité', async () => {
  const res = await setup().run('GET', { query: { view: 'overview' } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.users, { total: 2, new7d: 1, active24h: 1, active7d: 1, banned: 1, activity: { today: 1, week: 0, month: 1, idle: 0, never: 0 } });
  assert.deepEqual(res.body.templates, { A: 2, B: 1 });
  assert.equal(res.body.signups.length, 30);
  assert.equal(res.body.activity[0].user, 'Awa');
});

test('vue d’ensemble : la période filtre modèles et candidatures, valeur inconnue = tout', async () => {
  const { run, calls } = setup();
  assert.equal((await run('GET', { query: { view: 'overview', period: '7d' } })).body.period, '7d');
  const since = new Date(NOW - 7 * DAY).toISOString();
  assert.ok(calls.some(([, table, query]) => table === 'applications' && query === `select=status&created_at=gte.${since}`));
  assert.equal((await run('GET', { query: { view: 'overview', period: 'x;drop' } })).body.period, 'all');
  assert.equal(sinceFilter('all'), '');
  assert.deepEqual(activityBuckets([{ lastActiveAt: null }, { lastSignInAt: NOW - 40 * DAY }], NOW), { today: 0, week: 0, month: 0, idle: 1, never: 1 });
});

test('rubrique inconnue ou utilisateur invalide : 400', async () => {
  const { run } = setup();
  assert.equal((await run('GET', { query: { view: 'secrets' } })).statusCode, 400);
  assert.equal((await run('GET', { query: { view: 'user', id: 'x;drop' } })).statusCode, 400);
});

test('réglage d’un modèle : valeurs nettoyées puis enregistrées', async () => {
  const { run, calls } = setup();
  const res = await run('POST', { body: { action: 'template', templateId: "L'Exécutif", hidden: true, position: '2', title: '  ', badge: 'Top' } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.at(-1), ['upsert', 'template_settings', { template_id: "L'Exécutif", hidden: true, position: 2, title: null, badge: 'Top' }]);
  assert.equal((await run('POST', { body: { action: 'template', templateId: 'A', position: -1 } })).statusCode, 400);
  assert.equal((await run('POST', { body: { action: 'template', templateId: '' } })).statusCode, 400);
});

test('suppression d’une offre : identifiant encodé dans la requête', async () => {
  const { run, calls } = setup();
  assert.equal((await run('POST', { body: { action: 'deleteOffer', offerId: 'jic_1&x=1' } })).statusCode, 200);
  assert.deepEqual(calls.at(-1), ['remove', 'job_offers', 'id=eq.jic_1%26x%3D1']);
});

test('affiche du jour : offres récentes du Cameroun, ou un métier cherché sur les sites', async () => {
  const searched = [];
  const { run, calls } = setup({ search: async (query) => { searched.push(query); return [{ id: 'jc_1', title: 'Chauffeur', city: 'Douala', url: 'https://example.com/1', source: 'X', publishedAt: '2026-12-11', expiresAt: null }]; } });
  const { offers } = (await run('GET', { query: { view: 'poster', q: ' chauffeur ' } })).body;
  assert.deepEqual([searched, offers.map(({ title, small, published }) => [title, small, published])], [['chauffeur'], [['Chauffeur', true, '2026-12-11']]]);
  assert.deepEqual((await run('GET', { query: { view: 'poster' } })).body, { offers: [] });
  assert.match(calls.at(-1)[2], /country=eq\.Cameroun&published_at=gte\.2026-11-28&/);
});

test('messages : à tous, à plusieurs, refus des destinataires ou textes invalides', async () => {
  const { run, calls } = setup();
  assert.equal((await run('POST', { body: { action: 'sendMessage', to: 'all', title: ' Bonjour ', body: 'Nouveauté' } })).body.sent, 1);
  assert.deepEqual(calls.find(([name]) => name === 'upsert'), ['upsert', 'notifications', [{ user_id: null, title: 'Bonjour', body: 'Nouveauté' }]]);
  assert.equal((await run('POST', { body: { action: 'sendMessage', to: ['user_a', 'user_b', 'user_a'], title: 'T', body: 'B' } })).body.sent, 2);
  assert.equal((await run('POST', { body: { action: 'sendMessage', to: ['user_a&x'], title: 'T', body: 'B' } })).statusCode, 400);
  assert.equal((await run('POST', { body: { action: 'sendMessage', to: [], title: 'T', body: 'B' } })).statusCode, 400);
  assert.equal((await run('POST', { body: { action: 'sendMessage', to: 'all', title: '', body: 'B' } })).statusCode, 400);
  assert.equal((await run('POST', { body: { action: 'deleteMessage', messageIds: ['1 or 1=1'] } })).statusCode, 400);
  const id = '3f1c2a4e-1b2c-4d5e-8f90-123456789abc';
  assert.equal((await run('POST', { body: { action: 'deleteMessage', messageIds: [id, id] } })).statusCode, 200);
  assert.deepEqual(calls.at(-1), ['remove', 'notifications', `id=in.(${id},${id})`]);
});

test('signalements : liste, classement et retrait des CV partagés, identifiants vérifiés', async () => {
  const { run, calls } = setup();
  assert.equal((await run('GET', { query: { view: 'reports' } })).statusCode, 200);
  const id = '3f1c2a4e-1b2c-4d5e-8f90-123456789abc';
  assert.equal((await run('POST', { body: { action: 'closeReport', reportId: id } })).statusCode, 200);
  assert.deepEqual(calls.at(-1), ['remove', 'chat_reports', `id=eq.${id}`]);
  assert.equal((await run('POST', { body: { action: 'unshareCvs', userId: 'user_a' } })).statusCode, 200);
  assert.deepEqual(calls.at(-1), ['remove', 'public_cvs', 'user_id=eq.user_a']);
  assert.equal((await run('POST', { body: { action: 'closeReport' } })).statusCode, 400);
  assert.equal((await run('POST', { body: { action: 'unshareCvs', userId: 'user_a&or=1' } })).statusCode, 400);
});

test('calculs : tally, inscriptions par jour, fil trié', () => {
  assert.deepEqual(tally([{ s: 'a' }, { s: 'a' }, {}], 's'), { a: 2, '—': 1 });
  const series = signupsPerDay([{ createdAt: NOW }, { createdAt: NOW - DAY }, { createdAt: NOW - 40 * DAY }], { days: 30, now: NOW });
  assert.equal(series.at(-1).count, 1);
  assert.equal(series.at(-2).count, 1);
  assert.equal(series.reduce((sum, day) => sum + day.count, 0), 2);
  const feed = activityFeed({ cvs: [{ updated_at: '2026-01-01', title: 'a', template: 't' }], letters: [{ updated_at: '2026-02-01' }] });
  assert.equal(feed[0].type, 'letter');
});

test('notifications : l’admin voit qui a accepté, jamais l’adresse des appareils', async () => {
  const { run, calls } = setup();
  assert.equal((await run('GET', { query: { view: 'push' } })).statusCode, 200);
  assert.equal((await run('GET', { query: { view: 'overview' } })).body.reachable, 0);
  assert.deepEqual((await run('GET', { query: { view: 'messages' } })).body.reachable, []);
  assert.equal((await run('POST', { body: { action: 'sendMessage', to: ['user_a'], title: 'T', body: 'B' } })).body.reached, 0);
  const read = calls.filter(([, table]) => table === 'push_subscriptions').map(([, , query]) => query);
  assert.ok(read.slice(0, -1).every((query) => !/endpoint|auth|p256dh|\*/.test(query)));
  assert.match(read.at(-1), /user_id=in\.\(user_a\)$/);
});
