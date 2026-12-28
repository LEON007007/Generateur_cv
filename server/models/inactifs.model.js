/**
 * Comptes inactifs : après 30 jours sans connexion, les données sont effacées et le compte reste.
 * Les trois derniers jours, les personnes qui ont activé les notifications sont prévenues chaque jour.
 * Appelé une fois par jour par le minuteur Supabase (jeton « clean » de /api/matin).
 */
import { USER_TABLES } from '../../douzcv-react/src/models/userData.js';

const DAY = 86400000;
export const LIMIT_DAYS = 30;
const WARN_DAYS = 3;
// La règle ne remonte pas dans le passé : les 30 jours partent au plus tôt de son annonce.
const RULE_START = Date.parse('2026-12-28T00:00:00Z');
const PAGE = 500;
const GROUP = 100;

/** Dernière connexion connue de Clerk ; à défaut, l'inscription. */
const lastSeen = (user) => Math.max(user.lastActiveAt || 0, user.lastSignInAt || 0, user.createdAt || 0);

const warning = (left) => ({
  title: left > 1 ? `Vos données seront effacées dans ${left} jours` : 'Vos données seront effacées demain',
  body: 'CV, lettres et candidatures : ouvrez douzCv une fois pour tout garder.',
  url: '/mes-cv',
  tag: 'inactivite'
});

async function allUsers(clerk) {
  const users = [];
  for (;;) {
    const { data } = await clerk.users.getUserList({ limit: PAGE, offset: users.length, orderBy: '+created_at' });
    users.push(...data);
    if (data.length < PAGE) return users;
  }
}

/**
 * `clear(userId)` efface les données d'une personne ; `push(db, ids, message)` prévient et renvoie le nombre de personnes jointes.
 * Une étape en échec n'arrête pas les autres : la personne est reprise au passage du lendemain.
 */
export async function cleanInactive(db, { clerk, clear, push, now = Date.now(), start = RULE_START, budgetMs = 200000 }) {
  const startedAt = Date.now();
  // Date inconnue : on ne touche à rien.
  const seen = new Map((await allUsers(clerk)).filter(lastSeen).map((user) => [user.id, Math.max(start, lastSeen(user))]));
  const quiet = [...seen].filter(([, at]) => now - at >= (LIMIT_DAYS - WARN_DAYS) * DAY).map(([id]) => id);
  const withData = new Set();
  for (let i = 0; i < quiet.length; i += GROUP) {
    const ids = `(${quiet.slice(i, i + GROUP).map(encodeURIComponent).join(',')})`;
    const [cvs, settings, chats, ...others] = await Promise.all([
      db.rows('cvs', `select=user_id,updated_at&user_id=in.${ids}`),
      db.rows('auto_settings', `select=user_id,last_seen_at&user_id=in.${ids}`),
      db.rows('conversations', `select=seeker_id,candidate_id&or=(seeker_id.in.${ids},candidate_id.in.${ids})`),
      ...USER_TABLES.filter((table) => !['cvs', 'auto_settings'].includes(table)).map((table) => db.rows(table, `select=user_id&user_id=in.${ids}`))
    ]);
    // L'effacement est définitif : une activité vue dans nos propres données l'emporte sur la date de Clerk.
    for (const row of [...cvs, ...settings]) seen.set(row.user_id, Math.max(seen.get(row.user_id), Date.parse(row.updated_at || row.last_seen_at) || 0));
    for (const row of [cvs, settings, ...others].flat()) withData.add(row.user_id);
    for (const chat of chats) withData.add(chat.seeker_id).add(chat.candidate_id);
  }

  const result = { warned: 0, erased: 0, failed: 0 };
  const daysOf = (id) => Math.floor((now - seen.get(id)) / DAY);
  const concerned = quiet.filter((id) => withData.has(id));
  for (let left = WARN_DAYS; left > 0; left -= 1) {
    const ids = concerned.filter((id) => daysOf(id) === LIMIT_DAYS - left);
    if (ids.length) result.warned += await push(db, ids, warning(left)).catch((error) => { console.error('[inactifs] Rappel en échec :', error.message); return 0; });
  }
  for (const id of concerned.filter((user) => daysOf(user) >= LIMIT_DAYS)) {
    if (Date.now() - startedAt > budgetMs) break;
    try {
      await clear(id);
      result.erased += 1;
    } catch (error) {
      result.failed += 1;
      console.error('[inactifs] Effacement en échec :', error.message);
    }
  }
  return result;
}
