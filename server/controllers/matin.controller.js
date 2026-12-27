import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, publicError, securityLog } from '../middlewares/security.js';
import { createSupabaseAdmin } from '../models/adminData.model.js';
import { generateText } from '../models/gemini.model.js';
import { getGoogleSender, sendGmailMessage } from '../models/gmail.model.js';
import { collectOffers } from '../models/jobOffer.model.js';
import { buildMimeMessage } from '../models/mimeMessage.model.js';
import { buildReport, dayBefore, rankForReport, selectOffers } from '../models/matin.model.js';

const TOKEN_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const BATCH = 4;
// Marge avant la limite de Vercel (300 s) : les personnes restantes sont servies au passage suivant, 5 minutes après.
const WORK_BUDGET_MS = 200 * 1000;
// Exemple à l'écran : chaque demande lit les sites et appelle l'IA.
const PREVIEW_RATE = { limit: 5, windowMs: 60 * 60 * 1000 };

const httpError = (status, message) => Object.assign(new Error(message), { status });
const eq = (value) => `eq.${encodeURIComponent(value)}`;

function database() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: serviceKey } = process.env;
  if (!url || !serviceKey) throw httpError(503, 'Rapport du matin non configuré sur le serveur.');
  return createSupabaseAdmin({ url, serviceKey });
}

const appUrl = () => `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'generateur-cv-delta-coral.vercel.app'}`;

/** Prépare le rapport d'une personne, sans rien envoyer ni enregistrer. */
async function prepareReport(db, settings, collected, today) {
  const [cvRows, past] = await Promise.all([
    settings.cv_id ? db.rows('cvs', `select=content&id=${eq(settings.cv_id)}&user_id=${eq(settings.user_id)}`) : [],
    db.rows('auto_reports', `select=offers&user_id=${eq(settings.user_id)}&day=gte.${dayBefore(today, 3)}&day=lt.${today}`)
  ]);
  const cv = cvRows[0]?.content;
  const seen = new Set(past.flatMap((report) => report.offers.map((offer) => offer.id)));
  const generate = async (options) => (await generateText(options)).text;
  const { offers, ai } = cv
    ? await rankForReport({ cv, offers: selectOffers({ offers: collected.jobs, settings, seen, today }), generate })
    : { offers: [], ai: true };
  return {
    ...buildReport({ settings, cv, offers, ai, sites: collected.sites, failed: collected.failed, appUrl: appUrl() }),
    offers: offers.map(({ id, title, company, city, country, url, source, score }) => ({ id, title, company, city, country, url, source, score }))
  };
}

/** Envoie le rapport du Gmail de la personne vers elle-même. */
async function emailReport(userId, report) {
  const sender = await getGoogleSender(userId);
  await sendGmailMessage(sender.token, buildMimeMessage({ from: sender.email, fromName: 'douzCv', to: sender.email, subject: report.title, text: report.body }));
}

/** Sert une personne réservée par matin_claim. L'e-mail est marqué « sending » avant l'envoi : jamais deux fois. */
async function serve(db, row, collected) {
  const target = `id=${eq(row.id)}`;
  if (row.email_status !== 'none') return db.update('auto_reports', target, { status: 'done' });

  const [settings] = await db.rows('auto_settings', `select=*&user_id=${eq(row.user_id)}&enabled=is.true`);
  if (!settings) return db.remove('auto_reports', target); // arrêté entre-temps
  const report = await prepareReport(db, settings, collected, row.day);
  await db.update('auto_reports', target, { ...report, email_status: 'sending' });
  let emailStatus = 'sent';
  let body = report.body;
  try {
    await emailReport(row.user_id, report);
  } catch (error) {
    emailStatus = 'failed';
    console.warn('[matin] E-mail non envoyé :', error.code || error.message);
    body += '\n\nCe rapport n’a pas pu partir par e-mail : vérifiez la connexion à Gmail dans vos Paramètres.';
  }
  return db.update('auto_reports', target, { status: 'done', email_status: emailStatus, body });
}

async function runMorning(db) {
  const startedAt = Date.now();
  const day = new Date(startedAt).toISOString().slice(0, 10);
  let collected = null;
  let served = 0;
  let failed = 0;
  while (Date.now() - startedAt < WORK_BUDGET_MS) {
    const rows = await db.rpc('matin_claim', { p_day: day, p_limit: BATCH });
    if (!rows.length) break;
    collected ||= await collectOffers();
    // Une panne pour une personne n'empêche pas les autres : elle est reprise au passage suivant.
    const results = await Promise.allSettled(rows.map((row) => serve(db, row, collected)));
    for (const result of results) {
      if (result.status === 'fulfilled') served += 1;
      else { failed += 1; console.error('[matin] Rapport en échec :', result.reason?.message); }
    }
  }
  return { served, failed };
}

// POST /api/matin
//  - { token } : passage de 7 h, appelé par le minuteur Supabase (jeton à usage unique, valable 10 minutes) ;
//  - personne connectée : exemple de son rapport à l'écran, rien n'est envoyé.
export default async function matinController(req, res) {
  applySecurityHeaders(res);
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });
  if (enforceRateLimit(req, res, `matin-ip:${clientIp(req)}`, { limit: 20, windowMs: 60 * 1000 })) return;

  try {
    const token = req.body?.token;
    if (token !== undefined) {
      const db = database();
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const used = TOKEN_RE.test(String(token))
        ? await db.update('auto_runs', `id=${eq(token)}&used_at=is.null&created_at=gte.${encodeURIComponent(since)}`, { used_at: new Date().toISOString() })
        : [];
      if (used.length !== 1) {
        securityLog('auth_refused', { path: '/api/matin', ip: clientIp(req) });
        return res.status(401).json({ error: 'Jeton refusé.' });
      }
      return res.status(200).json(await runMorning(db));
    }

    const userId = await getClerkUserId(req);
    if (!userId) return res.status(401).json({ error: 'Connectez-vous pour voir un exemple de rapport.' });
    const db = database();
    const [settings] = await db.rows('auto_settings', `select=*&user_id=${eq(userId)}`);
    if (!settings) return res.status(403).json({ error: 'Le rapport du matin n’est pas encore ouvert à votre compte.' });
    if (enforceRateLimit(req, res, `matin:${userId}`, PREVIEW_RATE)) return;
    return res.status(200).json(await prepareReport(db, settings, await collectOffers(), new Date().toISOString().slice(0, 10)));
  } catch (error) {
    const { status, message } = publicError(error, 'Le rapport n’a pas pu être préparé. Réessayez dans un instant.');
    return res.status(status).json({ error: message });
  }
}
