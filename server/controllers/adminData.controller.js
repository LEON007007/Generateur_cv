import { createClerkClient } from '@clerk/backend';
import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { adminIds, toAdminUser } from '../models/admin.model.js';
import { DAY, activeSince, activityBuckets, activityFeed, createSupabaseAdmin, signupsPerDay, sinceFilter, tally } from '../models/adminData.model.js';
import { POSTER_RECENT_DAYS, posterOffers } from '../models/posterOffers.model.js';
import { pushTo } from '../models/push.model.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, publicError, securityLog } from '../middlewares/security.js';

const RATE = { limit: 120, windowMs: 60 * 1000 };
const CLERK_USER_ID = /^user_[A-Za-z0-9]+$/;
const VIEWS = new Set(['overview', 'user', 'templates', 'applications', 'offers', 'poster', 'messages', 'reports', 'push']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RECIPIENTS = 500;
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const text = (value, max) => (value === null || value === undefined || String(value).trim() === '' ? null : String(value).trim().slice(0, max));

// Chargée à la demande : lire les sites d'emploi demande des modules lourds, inutiles aux autres rubriques.
const searchSites = async (query) => (await import('../models/jobOffer.model.js')).searchCameroon(query);

/**
 * GET  /api/admin/data?view=overview|user|templates|applications|offers|poster|messages|reports|push (&id=user_… pour view=user, &period=7d|30d pour view=overview, &q=chauffeur pour view=poster)
 * POST /api/admin/data { action: 'template', templateId, hidden, position, title, badge }
 *                      { action: 'deleteOffer', offerId }
 *                      { action: 'sendMessage', to: 'all' | ['user_…'], title, body }
 *                      { action: 'deleteMessage', messageIds: [uuid] }
 *                      { action: 'closeReport', reportId: uuid }
 *                      { action: 'unshareCvs', userId: 'user_…' }
 * Réservé aux comptes de ADMIN_USER_IDS, vérifié à chaque appel. Dépendances injectables pour les tests.
 */
export function createAdminDataController({ getUserId = getClerkUserId, clerk, db, env = process.env, now = () => Date.now(), search = searchSites } = {}) {
  const clerkClient = () => clerk || (clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY }));
  const database = () => {
    if (db) return db;
    if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) throw fail(503, 'NOT_CONFIGURED', 'Ajoutez SUPABASE_URL et SUPABASE_SECRET_KEY dans les variables du serveur.');
    return (db = createSupabaseAdmin({ url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SECRET_KEY }));
  };
  // shortcut: 500 inscrits lus au plus pour les statistiques, paginer au-delà.
  const allUsers = async (admins) => (await clerkClient().users.getUserList({ limit: 500, orderBy: '-created_at' })).data.map((user) => toAdminUser(user, admins));

  // Personnes qui ont accepté les notifications sur au moins un appareil.
  const pushUsers = async () => [...new Set((await database().rows('push_subscriptions', 'select=user_id')).map((row) => row.user_id))];

  const views = {
    async overview(admins, query) {
      const period = ['7d', '30d'].includes(query.period) ? query.period : 'all';
      const since = sinceFilter(period, now());
      const [users, counts, cvs, letters, applications, templateRows, statusRows, reports, reachable] = await Promise.all([
        allUsers(admins),
        Promise.all(['cvs', 'cover_letters', 'applications', 'job_offers'].map((table) => database().count(table)))
          .then(async ([cvsCount, lettersCount, applicationsCount, offersCount]) => ({
            cvs: cvsCount, letters: lettersCount, applications: applicationsCount, offers: offersCount,
            emails: await database().count('application_emails', 'status=eq.sent')
          })),
        database().rows('cvs', 'select=user_id,title,template,updated_at&order=updated_at.desc&limit=10'),
        database().rows('cover_letters', 'select=user_id,updated_at&order=updated_at.desc&limit=10'),
        database().rows('applications', 'select=user_id,title,company,status,updated_at&order=updated_at.desc&limit=10'),
        database().rows('cvs', `select=template${since}`),
        database().rows('applications', `select=status${since}`),
        database().count('chat_reports'),
        pushUsers()
      ]);
      const time = now();
      const names = new Map(users.map((user) => [user.id, user.name || user.email]));
      return {
        users: {
          total: users.length,
          new7d: users.filter((user) => time - user.createdAt <= 7 * DAY).length,
          active24h: activeSince(users, DAY, time),
          active7d: activeSince(users, 7 * DAY, time),
          banned: users.filter((user) => user.banned).length,
          activity: activityBuckets(users, time)
        },
        period,
        counts,
        reports,
        reachable: reachable.length,
        signups: signupsPerDay(users, { days: 30, now: time }),
        templates: tally(templateRows, 'template'),
        statuses: tally(statusRows, 'status'),
        activity: activityFeed({ cvs, letters, applications, names }),
        recentUsers: users.slice(0, 5)
      };
    },

    async user(admins, query) {
      const id = String(query.id || '');
      if (!CLERK_USER_ID.test(id)) throw fail(400, 'INVALID_TARGET', 'Utilisateur invalide.');
      const filter = `user_id=eq.${encodeURIComponent(id)}`;
      const [user, cvs, applications, letters, emails, devices] = await Promise.all([
        clerkClient().users.getUser(id).then((found) => toAdminUser(found, admins)),
        database().rows('cvs', `select=id,title,template,accent_color,is_application_cv,updated_at&${filter}&order=updated_at.desc`),
        database().rows('applications', `select=id,title,company,city,status,applied_at,updated_at&${filter}&order=updated_at.desc`),
        database().count('cover_letters', filter),
        database().count('application_emails', `${filter}&status=eq.sent`),
        database().rows('push_subscriptions', `select=device,created_at&${filter}&order=created_at.desc`)
      ]);
      return { user, cvs, applications, devices, counts: { cvs: cvs.length, applications: applications.length, letters, emails } };
    },

    async templates() {
      const [settings, cvs] = await Promise.all([
        database().rows('template_settings', 'select=template_id,hidden,position,title,badge,updated_at'),
        database().rows('cvs', 'select=template')
      ]);
      return { settings, usage: tally(cvs, 'template') };
    },

    async applications() {
      const [rows, emails] = await Promise.all([
        database().rows('applications', 'select=title,company,city,status,source,updated_at&order=updated_at.desc'),
        database().rows('application_emails', 'select=status,channel,created_at&order=created_at.desc')
      ]);
      return { total: rows.length, statuses: tally(rows, 'status'), sources: tally(rows, 'source'), recent: rows.slice(0, 30), emails: { total: emails.length, statuses: tally(emails, 'status'), channels: tally(emails, 'channel') } };
    },

    async offers() {
      const [offers, sources, total] = await Promise.all([
        database().rows('job_offers', 'select=id,source,title,company,city,country,contract_type,url,published_at,last_seen_at&order=last_seen_at.desc&limit=200'),
        database().rows('job_offers', 'select=source'),
        database().count('job_offers')
      ]);
      return { total, sources: tally(sources, 'source'), offers };
    },

    // Offres récentes au Cameroun, encore ouvertes : au choix pour l'affiche du jour. Avec `q`, les sites camerounais sont lus à l'instant.
    async poster(admins, query) {
      const wanted = text(query.q, 60);
      if (wanted) return { offers: posterOffers((await search(wanted)).map((offer) => ({ ...offer, published_at: offer.publishedAt, expires_at: offer.expiresAt })), now()) };
      const since = new Date(now() - POSTER_RECENT_DAYS * DAY).toISOString().slice(0, 10);
      const rows = await database().rows('job_offers', `select=id,title,company,city,source,url,description,published_at,expires_at&country=eq.Cameroun&published_at=gte.${since}&order=published_at.desc,id&limit=1000`);
      return { offers: posterOffers(rows, now()) };
    },

    async messages(admins) {
      const [messages, users, reachable] = await Promise.all([
        database().rows('notifications', 'select=id,user_id,title,body,created_at&order=created_at.desc&limit=200'),
        allUsers(admins),
        pushUsers()
      ]);
      return { messages, reachable, users: users.map(({ id, name, email, imageUrl }) => ({ id, name, email, imageUrl })) };
    },

    // Signalements de l'espace recrutement, avec le nombre de CV encore partagés par la personne signalée.
    async reports(admins) {
      const [reports, shared, users] = await Promise.all([
        database().rows('chat_reports', 'select=id,reporter_id,reported_id,reason,excerpt,created_at&order=created_at.desc&limit=200'),
        database().rows('public_cvs', 'select=user_id'),
        allUsers(admins)
      ]);
      return { reports, shared: tally(shared, 'user_id'), users: users.map(({ id, name, email, imageUrl, banned, isAdmin }) => ({ id, name, email, imageUrl, banned, isAdmin })) };
    },

    // Appareils qui reçoivent les notifications (sans leur adresse, qui reste secrète).
    async push() {
      return { devices: await database().rows('push_subscriptions', 'select=user_id,device,created_at&order=created_at') };
    }
  };

  async function act(body) {
    const { action } = body || {};
    if (action === 'template') {
      const templateId = text(body.templateId, 80);
      if (!templateId) throw fail(400, 'INVALID_TEMPLATE', 'Modèle invalide.');
      const position = body.position === null || body.position === undefined || body.position === '' ? null : Number(body.position);
      if (position !== null && (!Number.isInteger(position) || position < 0 || position > 999)) throw fail(400, 'INVALID_POSITION', 'Position invalide.');
      const row = { template_id: templateId, hidden: body.hidden === true, position, title: text(body.title, 80), badge: text(body.badge, 30) };
      await database().upsert('template_settings', row);
      return { setting: row };
    }
    if (action === 'deleteOffer') {
      const offerId = text(body.offerId, 120);
      if (!offerId) throw fail(400, 'INVALID_OFFER', 'Offre invalide.');
      await database().remove('job_offers', `id=eq.${encodeURIComponent(offerId)}`);
      return {};
    }
    if (action === 'sendMessage') {
      const title = text(body.title, 120);
      const message = text(body.body, 2000);
      if (!title || !message) throw fail(400, 'INVALID_MESSAGE', 'Ajoutez un titre et un message.');
      let recipients;
      if (body.to === 'all') recipients = [null];
      else {
        recipients = [...new Set(Array.isArray(body.to) ? body.to.map(String) : [])];
        if (!recipients.length || recipients.length > MAX_RECIPIENTS || !recipients.every((id) => CLERK_USER_ID.test(id))) throw fail(400, 'INVALID_TARGET', 'Choisissez au moins un destinataire valide.');
      }
      await database().upsert('notifications', recipients.map((userId) => ({ user_id: userId, title, body: message })));
      // Le message est dans la cloche ; ceux qui ont accepté sont aussi prévenus sur leur téléphone.
      const reached = await pushTo(database(), body.to === 'all' ? null : recipients, { title: `Admin douzCv : ${title}`, body: message, url: '/mes-cv?notifications=1' })
        .catch((error) => { console.warn('[admin] Notification non envoyée :', error.message); return 0; });
      return { sent: recipients.length, reached };
    }
    if (action === 'deleteMessage') {
      // Un envoi à plusieurs personnes = une ligne par personne, supprimées ensemble.
      const ids = Array.isArray(body.messageIds) ? body.messageIds.map(String) : [];
      if (!ids.length || ids.length > MAX_RECIPIENTS || !ids.every((id) => UUID.test(id))) throw fail(400, 'INVALID_MESSAGE', 'Message invalide.');
      await database().remove('notifications', `id=in.(${ids.join(',')})`);
      return {};
    }
    if (action === 'closeReport') {
      if (!UUID.test(String(body.reportId))) throw fail(400, 'INVALID_REPORT', 'Signalement invalide.');
      await database().remove('chat_reports', `id=eq.${body.reportId}`);
      return {};
    }
    if (action === 'unshareCvs') {
      if (!CLERK_USER_ID.test(String(body.userId))) throw fail(400, 'INVALID_TARGET', 'Utilisateur invalide.');
      await database().remove('public_cvs', `user_id=eq.${body.userId}`);
      return {};
    }
    throw fail(400, 'INVALID_ACTION', 'Action inconnue.');
  }

  return async function adminDataController(req, res) {
    applySecurityHeaders(res);
    if (applyCors(req, res, 'GET, POST, OPTIONS')) return;
    try {
      const userId = await getUserId(req);
      if (!userId) return res.status(401).json({ error: 'Connectez-vous.', code: 'UNAUTHENTICATED' });
      const admins = adminIds(env);
      if (!admins.has(userId)) {
        securityLog('admin_refused', { userId, ip: clientIp(req) });
        return res.status(403).json({ error: 'Page réservée à l’administration.', code: 'FORBIDDEN' });
      }
      if (enforceRateLimit(req, res, `admin-data:${userId}`, RATE)) return;

      if (req.method === 'GET') {
        const view = String(req.query?.view || 'overview');
        if (!VIEWS.has(view)) throw fail(400, 'INVALID_VIEW', 'Rubrique inconnue.');
        return res.status(200).json(await views[view](admins, req.query || {}));
      }
      if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée', code: 'METHOD_NOT_ALLOWED' });
      const result = await act(req.body);
      securityLog('admin_action', { adminId: userId, action: req.body?.action, target: req.body?.templateId || req.body?.offerId || req.body?.reportId || req.body?.userId || req.body?.messageIds?.length || (req.body?.to === 'all' ? 'all' : req.body?.to?.length) });
      return res.status(200).json({ ok: true, ...result });
    } catch (error) {
      const { status, message } = publicError(error, 'Action impossible pour le moment.');
      return res.status(status).json({ error: message, code: error?.code || 'ADMIN_ERROR' });
    }
  };
}

export default createAdminDataController();
