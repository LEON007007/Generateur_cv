/**
 * Données du tableau de bord Administration : lectures Supabase avec la clé secrète
 * (serveur uniquement) et calculs des statistiques. Fonctions de calcul pures, testées.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Petit client REST Supabase (PostgREST) avec la clé secrète. */
export function createSupabaseAdmin({ url, serviceKey, fetchImpl = fetch }) {
  const base = `${String(url).replace(/\/+$/, '')}/rest/v1`;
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
