/**
 * Données du tableau de bord Administration : lectures Supabase avec la clé secrète
 * (serveur uniquement) et calculs des statistiques. Fonctions de calcul pures, testées.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Petit client REST Supabase (PostgREST) avec la clé secrète. */
export function createSupabaseAdmin({ url, serviceKey, fetchImpl = fetch }) {
  const root = String(url).replace(/\/+$/, '');
  const base = `${root}/rest/v1`;
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };

  async function call(path, { method = 'GET', body, prefer, range } = {}) {
    const response = await fetchImpl(`${base}/${path}`, {
      method,
      headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}), ...(range ? { Range: range } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`Lecture des données impossible (${response.status}).`);
    return response;
  }

  return {
    /** Lignes d'une table. shortcut: 5000 lignes au plus par lecture, paginer au-delà. */
    async rows(table, query = '') {
      const response = await call(`${table}?${query}`, { range: '0-4999' });
      return response.json();
    },
    /** Nombre de lignes, sans les lire. */
    async count(table, query = '') {
      const response = await call(`${table}?select=*${query ? `&${query}` : ''}`, { method: 'HEAD', prefer: 'count=exact' });
      return Number(String(response.headers.get('content-range') || '').split('/')[1]) || 0;
    },
    async upsert(table, row) {
      await call(table, { method: 'POST', body: row, prefer: 'resolution=merge-duplicates,return=minimal' });
    },
    /** Modifie les lignes visées et les renvoie. */
    async update(table, query, row) {
      const response = await call(`${table}?${query}`, { method: 'PATCH', body: row, prefer: 'return=representation' });
      return response.json();
    },
    async rpc(name, args) {
      const response = await call(`rpc/${name}`, { method: 'POST', body: args });
      return response.json();
    },
    /** Ajoute des lignes ; celles qui existent déjà (`onConflict`) sont laissées telles quelles. */
    async insert(table, rows, onConflict) {
      await call(`${table}${onConflict ? `?on_conflict=${onConflict}` : ''}`, { method: 'POST', body: rows, prefer: `${onConflict ? 'resolution=ignore-duplicates,' : ''}return=minimal` });
    },
    /** Fichier d'un espace privé (Buffer). */
    async file(bucket, path) {
      const response = await fetchImpl(`${root}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, { headers: { apikey: serviceKey, Authorization: headers.Authorization } });
      if (!response.ok) throw new Error(`Fichier introuvable (${response.status}).`);
      return Buffer.from(await response.arrayBuffer());
    },
    async remove(table, query) {
      await call(`${table}?${query}`, { method: 'DELETE', prefer: 'return=minimal' });
    }
  };
}

/** { valeur: nombre } pour une colonne d'une liste de lignes. */
export function tally(rows, key) {
  const counts = {};
  for (const row of rows) {
    const value = row?.[key] ?? '—';
    counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}

/** Inscriptions par jour sur `days` jours (le plus ancien d'abord), d'après createdAt (ms). */
export function signupsPerDay(users, { days = 30, now = Date.now() } = {}) {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const start = today.getTime() - (days - 1) * DAY;
  const series = Array.from({ length: days }, (_, i) => ({ date: new Date(start + i * DAY).toISOString().slice(0, 10), count: 0 }));
  for (const user of users) {
    const index = Math.floor((user.createdAt - start) / DAY);
    if (index >= 0 && index < days) series[index].count += 1;
  }
  return series;
}

/** Utilisateurs actifs depuis `ms` millisecondes (dernière activité Clerk). */
export function activeSince(users, ms, now = Date.now()) {
  return users.filter((user) => user.lastActiveAt && now - user.lastActiveAt <= ms).length;
}

/** Répartition des inscrits selon leur dernière activité (chaque compte dans une seule tranche). */
export function activityBuckets(users, now = Date.now()) {
  const buckets = { today: 0, week: 0, month: 0, idle: 0, never: 0 };
  for (const user of users) {
    const last = user.lastActiveAt || user.lastSignInAt;
    if (!last) buckets.never += 1;
    else if (now - last <= DAY) buckets.today += 1;
    else if (now - last <= 7 * DAY) buckets.week += 1;
    else if (now - last <= 30 * DAY) buckets.month += 1;
    else buckets.idle += 1;
  }
  return buckets;
}

/** Filtre PostgREST « créé depuis » pour une période (7d, 30d) ; '' pour tout. */
export function sinceFilter(period, now = Date.now()) {
  const days = { '7d': 7, '30d': 30 }[period];
  return days ? `&created_at=gte.${new Date(now - days * DAY).toISOString()}` : '';
}

/** Fil d'activité : les actions les plus récentes, tous types confondus. */
export function activityFeed({ cvs = [], letters = [], applications = [], names = new Map(), limit = 12 }) {
  const who = (id) => names.get(id) || 'Un utilisateur';
  const items = [
    ...cvs.map((cv) => ({ type: 'cv', at: cv.updated_at, userId: cv.user_id, user: who(cv.user_id), text: `CV « ${cv.title} » (${cv.template})` })),
    ...letters.map((letter) => ({ type: 'letter', at: letter.updated_at, userId: letter.user_id, user: who(letter.user_id), text: 'Lettre de motivation' })),
    ...applications.map((app) => ({ type: 'application', at: app.updated_at, userId: app.user_id, user: who(app.user_id), text: `Candidature ${app.title}${app.company ? ` · ${app.company}` : ''}`, status: app.status }))
  ];
  return items.filter((item) => item.at).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}

export { DAY };
