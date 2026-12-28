/**
 * Notifications sur le téléphone ou l'ordinateur (Web Push) : le message est chiffré pour l'appareil (RFC 8291)
 * et signé avec nos clés (RFC 8292), puis remis au service du navigateur (Google, Apple, Mozilla, Microsoft).
 */
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';

const SITE = 'https://generateur-cv-delta-coral.vercel.app';
const TTL_S = 24 * 3600; // téléphone éteint : le message attend un jour
const TIMEOUT_MS = 8000;
const BATCH = 50;
const MAX_BODY = 300; // le chiffré doit tenir dans 4 Ko
// Seules adresses auxquelles le serveur accepte d'écrire : celles des navigateurs.
const PUSH_HOST = /(^|\.)(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

const b64 = (value) => Buffer.from(value).toString('base64url');
const raw = (value) => Buffer.from(value, 'base64url');

/** Abonnement envoyé par un navigateur, vérifié. null s'il est invalide. */
export function readSubscription(value) {
  const { endpoint, keys: { p256dh, auth } = {} } = value || {};
  if (![endpoint, p256dh, auth].every((item) => typeof item === 'string') || endpoint.length > 1000) return null;
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.port || url.username || !PUSH_HOST.test(url.hostname)) return null;
  if (raw(p256dh).length !== 65 || raw(auth).length !== 16) return null;
  return { endpoint: url.href, p256dh: b64(raw(p256dh)), auth: b64(raw(auth)) };
}

/** Chiffre `text` pour un appareil. `salt` et `privateKey` ne sont donnés que par le test de la norme. */
export function encryptPush(text, { p256dh, auth }, { salt = randomBytes(16), privateKey } = {}) {
  const ecdh = createECDH('prime256v1');
  if (privateKey) ecdh.setPrivateKey(privateKey); else ecdh.generateKeys();
  const device = raw(p256dh);
  const mine = ecdh.getPublicKey();
  const derive = (secret, from, info, size) => Buffer.from(hkdfSync('sha256', secret, from, info, size));
  const secret = derive(ecdh.computeSecret(device), raw(auth), Buffer.concat([Buffer.from('WebPush: info\0'), device, mine]), 32);
  const cipher = createCipheriv('aes-128-gcm', derive(secret, salt, 'Content-Encoding: aes128gcm\0', 16), derive(secret, salt, 'Content-Encoding: nonce\0', 12));
  // En-tête : sel, taille d'un bloc (4096), longueur puis clé publique. Le 2 final marque le dernier bloc.
  return Buffer.concat([salt, Buffer.from([0, 0, 16, 0, mine.length]), mine, cipher.update(text), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

/** Signature demandée par les services d'envoi, valable 12 h pour un seul service. */
export function vapidHeader(endpoint, { public_key: publicKey, private_key: privateKey }, now = Date.now()) {
  const point = raw(publicKey);
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)), d: privateKey } });
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE };
  const content = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify(claims))}`;
  return `vapid t=${content}.${b64(sign('sha256', Buffer.from(content), { key, dsaEncoding: 'ieee-p1363' }))}, k=${publicKey}`;
}

/** Nos clés, créées au premier besoin. Deux créations en même temps : la base garde la première. */
export async function pushKeys(db) {
  const read = async () => (await db.rows('push_keys', 'select=public_key,private_key'))[0];
  const known = await read();
  if (known) return known;
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  // La clé privée peut commencer par des zéros : toujours 32 octets.
  await db.insert('push_keys', [{ id: true, public_key: b64(ecdh.getPublicKey()), private_key: b64(Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32)) }], 'id');
  return read();
}

/**
 * Prévient les appareils de `users` (identifiants), ou de tout le monde si `users` est null.
 * Renvoie le nombre de personnes prévenues. Un appareil qui a retiré son accord est oublié.
 */
export async function pushTo(db, users, { title, body, url, tag }, { fetchImpl = fetch } = {}) {
  // shortcut: 1000 appareils au plus par envoi (limite de lecture de Supabase), paginer au-delà.
  const devices = [];
  for (let i = 0; i < (users ? users.length : 1); i += 100) {
    const filter = users ? `&user_id=in.(${users.slice(i, i + 100).map(encodeURIComponent).join(',')})` : '';
    devices.push(...await db.rows('push_subscriptions', `select=endpoint,user_id,p256dh,auth${filter}`));
  }
  if (!devices.length) return 0;
  const keys = await pushKeys(db);
  const text = JSON.stringify({ title, body: body.length > MAX_BODY ? `${body.slice(0, MAX_BODY - 1).trimEnd()}…` : body, url, tag });
  const reached = new Set();
  const send = async (device) => {
    const response = await fetchImpl(device.endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Authorization: vapidHeader(device.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(TTL_S), Urgency: 'high' },
      body: encryptPush(text, device)
    });
    if (response.ok) reached.add(device.user_id);
    else if (response.status === 404 || response.status === 410) await db.remove('push_subscriptions', `endpoint=eq.${encodeURIComponent(device.endpoint)}`);
    else throw new Error(`refus ${response.status} de ${new URL(device.endpoint).hostname}`);
  };
  for (let i = 0; i < devices.length; i += BATCH) {
    for (const result of await Promise.allSettled(devices.slice(i, i + BATCH).map(send))) {
      if (result.status === 'rejected') console.warn('[notifications]', result.reason?.message);
    }
  }
  return reached.size;
}
