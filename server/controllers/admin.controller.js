import { createClerkClient } from '@clerk/backend';
import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { adminIds, deleteUserData, toAdminUser } from '../models/admin.model.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, publicError, securityLog } from '../middlewares/security.js';

const PAGE_SIZE = 100;
const CLERK_USER_ID = /^user_[A-Za-z0-9]+$/;
const ACTIONS = new Set(['ban', 'unban', 'delete']);
const RATE = { limit: 60, windowMs: 60 * 1000 };
// Tris proposés par la page (clés courtes) → ordre Clerk. Toute autre valeur : activité récente.
const SORTS = {
  activity: '-last_active_at',
  signin: '-last_sign_in_at',
  newest: '-created_at',
  oldest: '+created_at',
  name: '+first_name'
};

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

/**
 * GET  /api/admin/users?offset=&query=&sort=  → { total, users }   (sort : clé de SORTS, activité récente par défaut)
 * POST /api/admin/users { action: 'ban' | 'unban' | 'delete', userId }
 * Réservé aux comptes de ADMIN_USER_IDS, vérifié ici à chaque appel. Dépendances injectables pour les tests.
 */
export function createAdminController({
  getUserId = getClerkUserId,
  clerk,
  env = process.env,
  deleteData = (userId) => deleteUserData(userId, { url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SECRET_KEY })
} = {}) {
  const clerkClient = () => clerk || (clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY }));

  return async function adminController(req, res) {
    applySecurityHeaders(res);
    if (applyCors(req, res, 'GET, POST, OPTIONS')) return;

    try {
      const userId = await getUserId(req);
      if (!userId) return res.status(401).json({ error: 'Connectez-vous.', code: 'UNAUTHENTICATED' });
      const admins = adminIds(env);
      // Paramètres demande seulement s'il faut afficher le lien : réponse oui/non, rien d'autre.
      if (req.method === 'GET' && req.query?.probe) return res.status(200).json({ isAdmin: admins.has(userId) });
      if (!admins.has(userId)) {
        securityLog('admin_refused', { userId, ip: clientIp(req) });
        return res.status(403).json({ error: 'Page réservée à l’administration.', code: 'FORBIDDEN' });
      }
      if (enforceRateLimit(req, res, `admin:${userId}`, RATE)) return;

      if (req.method === 'GET') {
        const offset = Math.max(0, Number.parseInt(req.query?.offset, 10) || 0);
        const query = String(req.query?.query || '').trim().slice(0, 100);
        const orderBy = Object.hasOwn(SORTS, req.query?.sort) ? SORTS[req.query.sort] : SORTS.activity;
        const params = { limit: PAGE_SIZE, offset, orderBy, ...(query ? { query } : {}) };
        const list = await clerkClient().users.getUserList(params);
        return res.status(200).json({ total: list.totalCount, users: list.data.map((user) => toAdminUser(user, admins)) });
      }

      if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée', code: 'METHOD_NOT_ALLOWED' });

      const { action, userId: target } = req.body || {};
      if (!ACTIONS.has(action)) throw fail(400, 'INVALID_ACTION', 'Action inconnue.');
      if (typeof target !== 'string' || !CLERK_USER_ID.test(target)) throw fail(400, 'INVALID_TARGET', 'Utilisateur invalide.');
      if (admins.has(target)) throw fail(400, 'FORBIDDEN_TARGET', 'Un compte administrateur ne peut pas être bloqué ni supprimé ici.');

      let user;
      if (action === 'ban') user = toAdminUser(await clerkClient().users.banUser(target), admins);
      if (action === 'unban') user = toAdminUser(await clerkClient().users.unbanUser(target), admins);
      if (action === 'delete') {
        if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
          throw fail(503, 'NOT_CONFIGURED', 'Suppression indisponible : ajoutez SUPABASE_SECRET_KEY dans les variables du serveur.');
        }
        // Données d'abord : si l'effacement échoue, le compte reste et la suppression peut être relancée.
        await deleteData(target);
        await clerkClient().users.deleteUser(target);
      }
      securityLog('admin_action', { adminId: userId, action, target });
      return res.status(200).json({ ok: true, ...(user ? { user } : {}) });
    } catch (error) {
      const { status, message } = publicError(error, 'Action impossible pour le moment.');
      return res.status(status).json({ error: message, code: error?.code || 'ADMIN_ERROR' });
    }
  };
}

export default createAdminController();
