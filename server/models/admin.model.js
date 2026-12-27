/**
 * Administration : qui est admin, forme des utilisateurs renvoyée à la page, effacement des données.
 * Les données d'un autre compte ne peuvent être effacées qu'avec la clé secrète Supabase (SUPABASE_SECRET_KEY, serveur uniquement).
 */

const IMAGE_BUCKETS = ['avatars', 'signatures', 'auto-cv'];

export function adminIds(env = process.env) {
  return new Set(String(env.ADMIN_USER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean));
}

export function isAdmin(userId, env = process.env) {
  return Boolean(userId) && adminIds(env).has(userId);
}

/** Utilisateur Clerk → ce que la page Administration affiche (rien d'autre ne sort du serveur). */
export function toAdminUser(user, admins) {
  const primary = user.emailAddresses?.find((email) => email.id === user.primaryEmailAddressId) || user.emailAddresses?.[0];
  return {
    id: user.id,
    name: [user.firstName, user.lastName].filter(Boolean).join(' '),
    email: primary?.emailAddress || '',
    imageUrl: user.imageUrl || '',
    createdAt: user.createdAt,
    lastSignInAt: user.lastSignInAt ?? null,
    lastActiveAt: user.lastActiveAt ?? null,
    banned: Boolean(user.banned),
    isAdmin: admins.has(user.id)
  };
}

async function call(fetchImpl, url, serviceKey, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetchImpl(url, {
    method,
    headers: { apikey: serviceKey, 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`Effacement des données impossible (${response.status}).`);
  return response;
}

/**
 * Efface les images du compte (dossier `<userId>/` des espaces de stockage) puis son profil :
 * CV, lettres, candidatures et e-mails suivent par cascade (clés étrangères `on delete cascade`).
 */
export async function deleteUserData(userId, { url, serviceKey, fetchImpl = fetch }) {
  const base = String(url).replace(/\/+$/, '');
  for (const bucket of IMAGE_BUCKETS) {
    // shortcut: 1000 fichiers par dossier au plus (un compte en a quelques-uns), paginer si cela change.
    const listed = await call(fetchImpl, `${base}/storage/v1/object/list/${bucket}`, serviceKey, {
      method: 'POST', body: { prefix: userId, limit: 1000, offset: 0 }
    });
    const files = (await listed.json()) || [];
    if (files.length) {
      await call(fetchImpl, `${base}/storage/v1/object/${bucket}`, serviceKey, {
        method: 'DELETE', body: { prefixes: files.map((file) => `${userId}/${file.name}`) }
      });
    }
  }
  await call(fetchImpl, `${base}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, serviceKey, {
    method: 'DELETE', headers: { Prefer: 'return=minimal' }
  });
}
