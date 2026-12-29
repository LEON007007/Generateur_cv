import { randomUUID } from 'node:crypto';
import { createClerkClient } from '@clerk/backend';
import { getCvCompleteness, requireCompleteCv } from '../../douzcv-react/src/controllers/cvCompletenessController.js';
import { documentName } from '../../douzcv-react/src/models/documentName.js';
import { isMorning, isSearchTime } from '../../douzcv-react/src/models/morningReport.js';
import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, publicError, securityLog } from '../middlewares/security.js';
import { clearUserData } from '../models/admin.model.js';
import { createSupabaseAdmin } from '../models/adminData.model.js';
import { generateText } from '../models/gemini.model.js';
import { getGoogleSender, getReadySender, NEEDS_GMAIL, sendGmailMessage } from '../models/gmail.model.js';
import { cleanInactive } from '../models/inactifs.model.js';
import { collectOffers } from '../models/jobOffer.model.js';
import { buildMimeMessage } from '../models/mimeMessage.model.js';
import { isEnglish, isSpontaneous, selectSpontaneous, selectToApply, SPONTANEOUS, writeApplication } from '../models/candidature.model.js';
import { pushTo } from '../models/push.model.js';
import { applyPause, buildReport, dayBefore, morningPush, PAUSES, pickOffers, rankForReport, reportHtml, SEEN_DAYS, selectOffers } from '../models/matin.model.js';
import { SITE_URL } from '../config/site.js';

const TOKEN_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const BATCH = 4;
// À partir de 2 refus de Gmail, envoi_claim (base) n'envoie plus rien.
const STOPPED = 2;
// Marge avant la limite de Vercel (300 s) : les personnes restantes sont servies au passage suivant, 5 minutes après.
const WORK_BUDGET_MS = 200 * 1000;
// Exemple à l'écran : chaque demande lit les sites et appelle l'IA.
const PREVIEW_RATE = { limit: 15, windowMs: 60 * 60 * 1000 };
const REVIEW_RATE = { limit: 20, windowMs: 60 * 60 * 1000 };
const GMAIL_RATE = { limit: 60, windowMs: 60 * 60 * 1000 };
const PREPARE_RATE = { limit: 40, windowMs: 60 * 60 * 1000 };
const SEARCH_RATE = { limit: 10, windowMs: 60 * 60 * 1000 };
// Un rapport commencé depuis plus de 6 minutes a été interrompu (même délai que matin_claim).
const STUCK_MS = 6 * 60 * 1000;
// Candidatures à valider préparées par matin : chacune demande un message à l'IA.
const MAX_REVIEW = 3;
const REVIEW_HOURS = 48;
// Candidatures spontanées qu'une même entreprise peut recevoir en 24 h, tous comptes douzCv réunis.
const MAX_SPONTANEOUS = 3;

const httpError = (status, message) => Object.assign(new Error(message), { status });
const eq = (value) => `eq.${encodeURIComponent(value)}`;

function database() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: serviceKey } = process.env;
  if (!url || !serviceKey) throw httpError(503, 'Rapport du matin non configuré sur le serveur.');
  return createSupabaseAdmin({ url, serviceKey });
}

const generate = async (options) => (await generateText(options)).text;
/**
 * Ce que la personne a déjà fait : offres candidatées et recruteurs joints depuis 30 jours, à la main ou automatiquement.
 * Une offre déjà mise en file dans ce mode ne peut pas y revenir (clé unique) : elle compte comme faite, même en échec.
 */
async function pastApplications(db, userId, mode) {
  const mine = `user_id=${eq(userId)}`;
  const since = encodeURIComponent(new Date(Date.now() - 30 * 86400000).toISOString());
  // Les candidatures spontanées, même anciennes : une seule par entreprise.
  const recent = encodeURIComponent(`(created_at.gte."${new Date(Date.now() - 30 * 86400000).toISOString()}",offer_id.like.${SPONTANEOUS}*)`);
  const [applications, emails, sends] = await Promise.all([
    db.rows('applications', `select=url&${mine}&status=neq.interested&url=not.is.null`),
    db.rows('application_emails', `select=to_email,applications(job_offer_id)&${mine}&status=eq.sent&created_at=gte.${since}`),
    db.rows('auto_sends', `select=offer_id,mode,url,to_email,status,created_at,sent_at&${mine}&mode=in.(live,${mode})&or=${recent}`)
  ]);
  const written = [...emails.map((row) => ({ to: row.to_email, id: row.applications?.job_offer_id })),
    ...sends.filter((row) => !['failed', 'skipped'].includes(row.status)).map((row) => ({ to: row.to_email, id: row.offer_id }))];
  const addresses = (rows) => new Set(rows.map(({ to }) => to.toLowerCase()));
  const today = new Date().toISOString().slice(0, 10);
  return {
    applied: new Set([...applications, ...sends].map((row) => row.url)),
    // Une candidature spontanée n'empêche pas de répondre ensuite à une vraie offre de la même entreprise.
    contacted: addresses(written.filter(({ id }) => !isSpontaneous(id))),
    written: addresses(written),
    // Places déjà prises aujourd'hui : messages partis, et ceux qui attendent leur tour (2 jours au plus, voir envoi_claim).
    taken: sends.filter((row) => row.mode === mode && (row.sent_at ? row.sent_at >= today : row.status === 'queued' && Date.parse(row.created_at) > Date.now() - 2 * 86400000)).length
  };
}

const forReport = ({ id, title, company, city, country, url, source, score, near, plan, reason, publishedAt }) => ({ id, title, company, city, country, url, source, score, near, plan, reason, publishedAt });

/** CV choisi pour l'envoi automatique : { content, updated_at }, ou undefined s'il n'existe plus. */
async function chosenCv(db, settings) {
  return settings.cv_id ? (await db.rows('cvs', `select=content,updated_at&id=${eq(settings.cv_id)}&user_id=${eq(settings.user_id)}`))[0] : undefined;
}

/** CV choisi, pour une demande faite à l'écran : absent ou inachevé, la demande est refusée. */
async function requireChosenCv(db, settings) {
  const saved = await chosenCv(db, settings);
  if (!saved) throw httpError(400, 'Choisissez d’abord un CV, puis enregistrez.');
  if (!getCvCompleteness(saved.content).complete) throw httpError(409, 'Votre CV n’est pas rempli à 100 %. Terminez-le dans l’éditeur, puis réessayez.');
  return saved;
}

/** Recherche faite dans la journée (rattrapage) : « ce matin » devient « aujourd'hui ». */
const sayWhen = (title) => (isMorning() ? title : title.replace(/^Ce matin/, 'Aujourd’hui').replace(/ce matin$/, 'aujourd’hui'));

/** Prépare le rapport d'une personne et ses candidatures du jour, sans rien envoyer ni enregistrer. `saved` : son CV, complet. */
async function prepareReport(db, settings, { content: cv, updated_at: cvUpdatedAt }, collected, today) {
  const mine = `user_id=${eq(settings.user_id)}`;
  const mode = settings.apply_mode;
  const [past, sent, done] = await Promise.all([
    db.rows('auto_reports', `select=offers&${mine}&day=gte.${dayBefore(today, SEEN_DAYS)}&day=lt.${today}`),
    mode === 'off' ? [] : db.rows('auto_sends', `select=offer&${mine}&mode=${eq(mode)}&status=eq.sent&sent_at=gte.${dayBefore(today)}T06:00:00Z&order=sent_at`),
    mode === 'off' ? {} : pastApplications(db, settings.user_id, mode)
  ]);
  const seen = new Set(past.flatMap((report) => report.offers.map((offer) => offer.id)));
  const open = selectOffers({ offers: collected.jobs, settings, today });
  const { offers: ranked, scored, ai } = await rankForReport({ cv, offers: open, generate });
  const pause = mode === 'off' ? '' : applyPause(settings, cvUpdatedAt);
  // Sans note de l'IA, pas de candidature : le tri par mots-clés n'est pas assez sûr.
  const canApply = mode !== 'off' && !pause && ai;
  const matched = canApply ? selectToApply(ranked, { ...done, max: settings.apply_max }) : [];
  // Les vraies offres d'abord ; les places qui restent vont aux candidatures spontanées, si la personne les a activées.
  const spontaneous = canApply && settings.apply_open
    ? selectSpontaneous(scored, { applied: done.applied, contacted: new Set([...done.written, ...matched.map((offer) => offer.to)]), max: settings.apply_max - matched.length - done.taken })
    : [];
  const planned = [...matched, ...spontaneous];
  const review = canApply ? selectToApply(ranked, { ...done, max: MAX_REVIEW, review: true }) : [];
  const offers = pickOffers({ ranked, seen, planned: matched, review, ...done, canApply });
  const apply = { mode, pause, planned, review, sent: sent.map((row) => row.offer) };
  const { sites, failed } = collected;
  const built = buildReport({ settings, offers, open: open.length, matching: ranked.length, ai, sites, failed, appUrl: SITE_URL, apply });
  const report = { ...built, title: sayWhen(built.title), offers: offers.map(forReport) };
  const push = morningPush({ offers, review, applying: mode !== 'off', pause, settings });
  return {
    report,
    html: reportHtml({ report, offers, spontaneous, sent: apply.sent, mode, pause, stats: { read: sites - failed.length, sites, open: open.length }, today, appUrl: SITE_URL }),
    planned,
    review,
    push: push && { ...push, title: sayWhen(push.title) }
  };
}

/** Envoie le rapport du Gmail de la personne vers elle-même. */
async function emailReport(sender, report, html) {
  await sendGmailMessage(sender.token, buildMimeMessage({ from: sender.email, fromName: 'douzCv', to: sender.email, subject: report.title, text: report.body, html }));
}

const pushSafely = (db, userId, push) => pushTo(db, [userId], { url: '/candidatures?onglet=matin', tag: 'matin', ...push })
  .catch((error) => console.warn('[matin] Notification non envoyée :', error.message));

/** Gmail refuse à coup sûr : plus rien ne part tant que la personne ne l'a pas connecté de nouveau. Elle est prévenue tout de suite. */
async function stopForGmail(db, userId) {
  await db.update('auto_settings', `user_id=${eq(userId)}`, { apply_failures: STOPPED });
  await pushSafely(db, userId, { title: PAUSES.gmail.title, body: PAUSES.gmail.push });
}

/** Il manque une condition : rien n'est cherché ni envoyé, et le rapport du jour dit quoi faire. Téléphone et e-mail : le premier matin seulement. */
async function reportPause(db, row, kind, sender) {
  const { title, body, push } = PAUSES[kind];
  const target = `id=${eq(row.id)}`;
  const [yesterday] = await db.rows('auto_reports', `select=title&user_id=${eq(row.user_id)}&day=eq.${dayBefore(row.day)}`);
  const isNew = yesterday?.title !== title;
  await db.update('auto_reports', target, { title, body, offers: [], email_status: 'sending' });
  let emailStatus = 'none';
  if (kind === 'gmail') {
    await db.update('auto_settings', `user_id=${eq(row.user_id)}`, { apply_failures: STOPPED });
    emailStatus = 'failed';
  } else if (isNew) {
    emailStatus = await emailReport(sender, { title, body: `${body}\n\n${SITE_URL}/candidatures?onglet=matin` }).then(() => 'sent', () => 'failed');
  }
  await db.update('auto_reports', target, { status: 'done', email_status: emailStatus });
  if (isNew) await pushSafely(db, row.user_id, { title, body: push });
}

/** Sert une personne réservée par matin_claim. L'e-mail est marqué « sending » avant l'envoi : jamais deux fois. */
async function serve(db, row, collected) {
  const target = `id=${eq(row.id)}`;
  if (row.email_status !== 'none') return db.update('auto_reports', target, { status: 'done' });

  const [settings] = await db.rows('auto_settings', `select=*&user_id=${eq(row.user_id)}&enabled=is.true`);
  if (!settings) return db.remove('auto_reports', target); // arrêté entre-temps
  // Conditions d'abord : sans CV complet ni Gmail connecté, on ne cherche rien et on ne prépare rien.
  const [saved, sender] = await Promise.all([chosenCv(db, settings), getReadySender(row.user_id).catch((error) => error)]);
  const missing = NEEDS_GMAIL.has(sender.code) ? 'gmail' : !saved ? 'noCv' : !getCvCompleteness(saved.content).complete ? 'cv' : '';
  if (missing) return reportPause(db, row, missing, sender);
  // Gmail répond de nouveau : la pause due à ses refus est levée. (Une panne passagère laisse tout en l'état.)
  if (sender.token && settings.apply_failures) {
    await db.update('auto_settings', `user_id=${eq(row.user_id)}`, { apply_failures: 0 });
    settings.apply_failures = 0;
  }
  const cv = saved.content;
  const { report, planned, review, html, push } = await prepareReport(db, settings, saved, collected, row.day);
  const sendRow = ({ to, ...offer }, status, { subject = '', body = '' } = {}) => ({
    user_id: row.user_id, mode: settings.apply_mode, offer_id: offer.id, url: offer.url, to_email: to, score: offer.score, status, subject, body,
    offer: { ...forReport(offer), description: String(offer.description || '').slice(0, 4000), publishedAt: offer.publishedAt }
  });
  const sends = [
    ...planned.map((offer) => sendRow(offer, 'queued')),
    // Le message est écrit maintenant : la personne le lit avant de valider.
    ...await Promise.all(review.map(async (offer) => sendRow(offer, 'review', await writeApplication({ cv, offer, generate }))))
  ];
  if (sends.length) await db.insert('auto_sends', sends, 'user_id,offer_id,mode');
  await db.update('auto_reports', target, { ...report, email_status: 'sending' });
  let emailStatus = 'sent';
  let body = report.body;
  let isStopped = false;
  try {
    if (!sender.token) throw sender;
    await emailReport(sender, report, html);
  } catch (error) {
    emailStatus = 'failed';
    console.warn('[matin] E-mail non envoyé :', error.code || error.message);
    body += '\n\nCe rapport n’a pas pu partir par e-mail : vérifiez la connexion à Gmail dans vos Paramètres.';
    isStopped = NEEDS_GMAIL.has(error.code);
  }
  await db.update('auto_reports', target, { status: 'done', email_status: emailStatus, body });
  // Le rapport est déjà enregistré : un téléphone injoignable ne le fait pas recommencer.
  if (isStopped) await stopForGmail(db, row.user_id);
  else if (push) await pushSafely(db, row.user_id, push);
}

/**
 * Rattrapage : la recherche de 7 h n'a pas eu lieu (Gmail coupé, CV inachevé, envoi démarré plus tard) et tout est prêt maintenant.
 * `isNew` : la personne vient de choisir un autre envoi, le rapport du jour est refait pour lui.
 */
async function searchNow(db, settings, isNew) {
  const now = new Date();
  if (!settings.enabled || !isSearchTime(now)) return { started: false };
  const [saved] = await Promise.all([requireChosenCv(db, settings), getReadySender(settings.user_id)]);
  if (settings.apply_mode !== 'off' && applyPause(settings, saved.updated_at)) return { started: false };
  const day = now.toISOString().slice(0, 10);
  // Ligne du jour créée « interrompue », puis réservée en une seule requête : deux onglets, ou le passage de 7 h, ne servent jamais deux fois.
  await db.insert('auto_reports', [{ user_id: settings.user_id, day, claimed_at: new Date(0).toISOString() }], 'user_id,day');
  const done = isNew ? 'status.eq.done' : 'and(status.eq.done,or(title.like.En pause*,body.like.*Candidatures automatiques en pause*))';
  const stuck = `and(status.eq.running,claimed_at.lt."${new Date(now - STUCK_MS).toISOString()}")`;
  const [row] = await db.update('auto_reports', `user_id=${eq(settings.user_id)}&day=eq.${day}&or=(${encodeURIComponent(`${done},${stuck}`)})`, {
    status: 'running', email_status: 'none', claimed_at: now.toISOString(), created_at: now.toISOString()
  });
  if (!row) return { started: false };
  await serve(db, row, await collectOffers());
  return { started: true };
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

const CLEAR_REFUSAL = new Set(['GMAIL_NOT_CONNECTED', 'GMAIL_SCOPE_MISSING', 'GMAIL_QUOTA', 'INVALID_RECIPIENT', 'PAYLOAD_TOO_LARGE', 'CV_INCOMPLETE']);

/**
 * Envoie une candidature réservée (statut « sending ») par envoi_claim ou par le clic de la personne. En essai, l'e-mail arrive à la personne.
 * Renvoie l'identifiant de la candidature ajoutée au Suivi, ou false si elle a été écartée.
 */
async function sendOne(db, row) {
  const target = `id=${eq(row.id)}`;
  const mine = `user_id=${eq(row.user_id)}`;
  // La ligne en cours est elle-même « sending » : seules les démarches antérieures comptent.
  const others = await db.rows('auto_sends', `select=offer_id&${mine}&mode=eq.live&status=in.(sent,unknown)&to_email=${eq(row.to_email)}`);
  const manual = await db.rows('applications', `select=id,status&${mine}&url=${eq(row.url)}`);
  const emailed = await db.rows('application_emails', `select=id,applications(job_offer_id)&${mine}&status=eq.sent&to_email=${eq(row.to_email)}&created_at=gte.${encodeURIComponent(new Date(Date.now() - 30 * 86400000).toISOString())}`);
  const skip = async (note) => { await db.update('auto_sends', target, { status: 'skipped', sent_at: null, note }); return false; };
  const spontaneous = isSpontaneous(row.offer_id);
  // Une vraie offre peut suivre une candidature spontanée, jamais l'inverse.
  const counts = (offerId) => spontaneous || !isSpontaneous(offerId);
  if (others.some((item) => counts(item.offer_id)) || emailed.some((item) => counts(item.applications?.job_offer_id)) || manual.some((item) => item.status !== 'interested')) {
    return skip('Vous aviez déjà postulé ou écrit à ce recruteur.');
  }
  if (spontaneous && row.mode === 'live') {
    const since = encodeURIComponent(new Date(Date.now() - 86400000).toISOString());
    const received = await db.rows('auto_sends', `select=id&mode=eq.live&status=eq.sent&offer_id=like.${SPONTANEOUS}*&to_email=${eq(row.to_email)}&sent_at=gte.${since}`);
    if (received.length >= MAX_SPONTANEOUS) return skip('Cette entreprise a déjà reçu plusieurs candidatures spontanées aujourd’hui.');
  }

  let message;
  let mime;
  let sender;
  const test = row.mode === 'test';
  try {
    const [settings] = await db.rows('auto_settings', `select=cv_id&${mine}`);
    const [saved] = await db.rows('cvs', `select=content&id=${eq(settings.cv_id)}&${mine}`);
    const cv = saved.content;
    requireCompleteCv(cv);
    const [pdf, account] = await Promise.all([db.file('auto-cv', `${row.user_id}/cv.pdf`), getGoogleSender(row.user_id)]);
    if (pdf.toString('latin1', 0, 4) !== '%PDF') throw new Error('PDF du CV illisible.');
    sender = account;
    message = row.body ? { subject: row.subject, body: row.body, ai: true } : await writeApplication({ cv, offer: row.offer, generate });
    const fullName = [cv.personalInfo?.firstName, cv.personalInfo?.lastName].filter(Boolean).join(' ');
    mime = buildMimeMessage({
      from: sender.email,
      fromName: fullName || sender.name,
      to: test ? sender.email : row.to_email,
      subject: test ? `[Essai douzCv] ${message.subject}`.slice(0, 200) : message.subject,
      text: test ? `ESSAI : ce message serait parti à ${row.to_email}. Rien n'a été envoyé au recruteur.\n\n----------\n\n${message.body}` : message.body,
      attachments: [{ filename: `${documentName('CV', { personalInfo: cv.personalInfo })}.pdf`, contentType: 'application/pdf', base64: pdf.toString('base64') }]
    });
  } catch (error) {
    await refuse(db, row, error);
    throw error;
  }

  try {
    await sendGmailMessage(sender.token, mime);
  } catch (error) {
    await refuse(db, row, error, message);
    throw error;
  }
  const sentAt = new Date().toISOString();
  await db.update('auto_sends', target, { status: 'sent', sent_at: sentAt, subject: message.subject, body: message.body, note: message.ai ? '' : 'Message simple : l’IA était indisponible.' });
  await db.update('auto_settings', mine, { apply_failures: 0 });
  // L'e-mail est parti : une panne de l'historique ne doit pas le faire passer pour un échec.
  return test ? null : recordApplication(db, row, message, sentAt, manual[0]?.id).catch((error) => console.warn('[candidature] Historique non enregistré :', error.message));
}

/** Échec : jamais relancé tout seul. Gmail déconnecté, ou deux refus de suite, mettent les envois en pause (envoi_claim). */
async function refuse(db, row, error, message = {}) {
  const uncertain = error.code === 'GMAIL_UNAVAILABLE';
  await db.update('auto_sends', `id=${eq(row.id)}`, {
    status: uncertain ? 'unknown' : 'failed',
    subject: message.subject || '',
    body: message.body || '',
    note: uncertain ? 'Gmail n’a pas confirmé : vérifiez vos messages envoyés.' : CLEAR_REFUSAL.has(error.code) ? error.message : 'La candidature n’a pas pu être préparée.'
  });
  if (/^GMAIL_/.test(error.code || '')) {
    const [settings] = await db.rows('auto_settings', `select=apply_failures&user_id=${eq(row.user_id)}`);
    await db.update('auto_settings', `user_id=${eq(row.user_id)}`, { apply_failures: NEEDS_GMAIL.has(error.code) ? STOPPED : (settings?.apply_failures || 0) + 1 });
  }
}

/** Ajoute la candidature au Suivi (ou met à jour l'offre déjà suivie) et l'e-mail à l'historique. */
async function recordApplication(db, row, message, sentAt, trackedId) {
  const id = trackedId || randomUUID();
  const [settings] = await db.rows('auto_settings', `select=cv_id&user_id=${eq(row.user_id)}`);
  const cvId = settings?.cv_id || null;
  if (trackedId) await db.update('applications', `id=${eq(id)}`, { status: 'applied', applied_at: sentAt, contact_email: row.to_email });
  else {
    const { offer } = row;
    await db.insert('applications', [{
      id, user_id: row.user_id, cv_id: cvId, status: 'applied', title: offer.title, company: offer.company || '', city: offer.city || '', url: row.url,
      source: offer.source, description: offer.description || offer.title, published_at: offer.publishedAt || null, job_offer_id: row.offer_id, contact_email: row.to_email, applied_at: sentAt
    }]);
  }
  await db.insert('application_emails', [{
    user_id: row.user_id, application_id: id, cv_id: cvId, to_email: row.to_email, subject: message.subject, body: message.body,
    channel: 'gmail_api', status: 'sent', sent_at: sentAt, attachments: [{ name: 'CV.pdf' }]
  }]);
  return id;
}

/** « Envoyer » d'une candidature à valider : elle part tout de suite, une seule fois même après deux clics. */
async function sendReviewed(db, settings, { id, subject, body }) {
  const text = { subject: String(subject ?? '').replace(/\s+/g, ' ').trim(), body: String(body ?? '').trim() };
  if (!TOKEN_RE.test(String(id)) || !text.subject || text.subject.length > 180 || !text.body || text.body.length > 5000) {
    throw httpError(400, 'Écrivez un objet (180 caractères au plus) et un message (5 000 au plus).');
  }
  const mine = `user_id=${eq(settings.user_id)}`;
  const target = `id=${eq(id)}&${mine}`;
  const [cv] = settings.cv_id ? await db.rows('cvs', `select=updated_at&id=${eq(settings.cv_id)}&${mine}`) : [];
  if (!cv || cv.updated_at !== settings.pdf_for) throw httpError(409, 'Votre CV a changé et son PDF n’est pas encore prêt. Rechargez la page, puis réessayez.');
  // Réservée en une seule requête : un second clic, un autre onglet ou une carte trop ancienne ne trouvent plus rien.
  const since = encodeURIComponent(new Date(Date.now() - REVIEW_HOURS * 3600000).toISOString());
  const [row] = settings.enabled
    ? await db.update('auto_sends', `${target}&status=eq.review&mode=${eq(settings.apply_mode)}&created_at=gte.${since}`, { ...text, status: 'sending', sent_at: new Date().toISOString() })
    : [];
  if (!row) throw httpError(409, 'Cette candidature est déjà partie ou n’est plus disponible.');
  const applicationId = await sendOne(db, row).catch((error) => { console.error('[candidature] Envoi validé en échec :', error.code || error.message); return null; });
  const [done = {}] = await db.rows('auto_sends', `select=status,note&${target}`);
  if (done.status === 'failed') {
    // Rien n'est parti : la carte revient, avec le texte de la personne.
    await db.update('auto_sends', target, { ...text, status: 'review', sent_at: null, note: '' });
    throw httpError(502, done.note);
  }
  return { ...done, applicationId };
}

/** Annonce sans e-mail : le message que la personne collera elle-même sur le site. Rien n'est envoyé ni enregistré. */
async function prepareMessage(db, settings, offerId) {
  if (typeof offerId !== 'string' || !offerId || offerId.length > 300) throw httpError(400, 'Annonce inconnue.');
  const { content: cv } = await requireChosenCv(db, settings);
  const [offer] = await db.rows('job_offers', `select=title,company,city,url,description&id=${eq(offerId)}`);
  if (!offer) throw httpError(404, 'Cette annonce n’est plus dans notre liste. Ouvrez-la pour voir si elle existe encore.');
  const english = isEnglish(offer);
  return { body: (await writeApplication({ cv, offer, generate, english })).body, english };
}

// Aucune offre ne convient aujourd'hui : l'essai montre quand même un vrai message, avec une annonce inventée.
const SAMPLE_OFFER = {
  title: 'Poste d’exemple', company: 'Entreprise Exemple', city: 'Douala', country: 'Cameroun', source: 'douzCv', url: 'https://example.com/annonce', score: 100,
  description: 'Annonce inventée pour l’essai. L’entreprise cherche une personne sérieuse, avec une expérience proche de celle du CV.'
};

/** Essai demandé à l'écran : une vraie candidature, envoyée tout de suite à la personne et jamais à un recruteur. */
async function sendTrial(db, settings) {
  const saved = await requireChosenCv(db, settings);
  await getReadySender(settings.user_id);
  const { planned } = await prepareReport(db, settings, saved, await collectOffers(), new Date().toISOString().slice(0, 10));
  const { to, ...offer } = planned[0] || { ...SAMPLE_OFFER, title: saved.content.personalInfo?.title || SAMPLE_OFFER.title, to: 'recruteur@example.com' };
  const row = {
    id: randomUUID(), user_id: settings.user_id, mode: 'test', offer_id: `essai-${randomUUID()}`, url: offer.url, to_email: to, score: offer.score,
    offer: { ...forReport(offer), description: String(offer.description || '').slice(0, 4000) }, status: 'sending', sent_at: new Date().toISOString()
  };
  await db.insert('auto_sends', [row]);
  await sendOne(db, row).catch((error) => {
    throw httpError(502, /^GMAIL_/.test(error.code || '') ? error.message : 'L’e-mail d’essai n’a pas pu partir. Réessayez dans un instant.');
  });
  return { sent: true, title: offer.title, sample: !planned.length };
}

/** Prévient la personne : un message vient de partir. */
const tellSent = (db, { id, user_id: userId, mode, offer }) => pushSafely(db, userId, {
  title: mode === 'test' ? 'Essai : un message est dans votre boîte mail' : `Message envoyé à ${offer.company || 'un recruteur'}`,
  body: `${offer.title}. Votre CV est joint.`,
  tag: `envoi-${id}`
});

async function runSends(db) {
  const startedAt = Date.now();
  let sent = 0;
  let failed = 0;
  while (Date.now() - startedAt < WORK_BUDGET_MS) {
    const rows = await db.rpc('envoi_claim', { p_limit: BATCH });
    if (!rows.length) break;
    const results = await Promise.allSettled(rows.map((row) => sendOne(db, row)));
    await Promise.all(rows.filter((_, index) => results[index].status === 'fulfilled' && results[index].value !== false).map((row) => tellSent(db, row)));
    for (const [index, { status, reason }] of results.entries()) {
      if (status === 'fulfilled') { sent += 1; continue; }
      failed += 1;
      console.error('[candidature] Envoi en échec :', reason?.code || reason?.message);
      if (NEEDS_GMAIL.has(reason?.code)) await stopForGmail(db, rows[index].user_id);
    }
  }
  return { sent, failed };
}

const runCleaning = (db) => {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: serviceKey, CLERK_SECRET_KEY: secretKey } = process.env;
  return cleanInactive(db, { clerk: createClerkClient({ secretKey }), clear: (userId) => clearUserData(userId, { url, serviceKey }), push: pushTo });
};

const FAILURES = { validate: 'L’envoi n’a pas abouti', prepare: 'Le message n’a pas pu être écrit' };
const RUNS = { report: runMorning, send: runSends, clean: runCleaning };

// POST /api/matin
//  - { token } : passage de 7 h, envoi de l'heure ou comptes inactifs, appelé par le minuteur Supabase (jeton à usage unique, valable 10 minutes) ;
//  - personne connectée : exemple de son rapport et d'un message de candidature à l'écran, rien n'est envoyé ;
//    { action: 'gmail' } : dit si son Gmail peut vraiment envoyer (demandé avant de démarrer l'envoi automatique) ;
//    { action: 'search', isNew } : rattrape la recherche de 7 h quand elle a manqué, ou la refait pour un nouvel envoi ;
//    { action: 'prepare', offerId } : écrit le message d'une annonce sans e-mail, que la personne enverra elle-même ;
//    { action: 'trial' } : une candidature d'essai, envoyée à elle-même ;
//    { action: 'validate', id, subject, body } : envoie une candidature à valider.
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
      return res.status(200).json(await (RUNS[used[0].kind] || runMorning)(db));
    }

    const userId = await getClerkUserId(req);
    if (!userId) return res.status(401).json({ error: 'Connectez-vous pour voir un exemple de rapport.' });
    if (req.body?.action === 'gmail') {
      if (enforceRateLimit(req, res, `matin-gmail:${userId}`, GMAIL_RATE)) return;
      const { email } = await getReadySender(userId);
      return res.status(200).json({ email });
    }
    const db = database();
    const [settings] = await db.rows('auto_settings', `select=*&user_id=${eq(userId)}`);
    if (!settings) return res.status(403).json({ error: 'Le rapport du matin n’est pas encore ouvert à votre compte.' });
    if (req.body?.action === 'validate') {
      if (enforceRateLimit(req, res, `matin-valider:${userId}`, REVIEW_RATE)) return;
      return res.status(200).json(await sendReviewed(db, settings, req.body));
    }
    if (req.body?.action === 'prepare') {
      if (enforceRateLimit(req, res, `matin-preparer:${userId}`, PREPARE_RATE)) return;
      return res.status(200).json(await prepareMessage(db, settings, req.body.offerId));
    }
    if (req.body?.action === 'search') {
      if (enforceRateLimit(req, res, `matin-chercher:${userId}`, SEARCH_RATE)) return;
      return res.status(200).json(await searchNow(db, settings, req.body.isNew === true));
    }
    if (enforceRateLimit(req, res, `matin:${userId}`, PREVIEW_RATE)) return;
    if (req.body?.action === 'trial') return res.status(200).json(await sendTrial(db, settings));
    const saved = await requireChosenCv(db, settings);
    const { report, planned, review } = await prepareReport(db, settings, saved, await collectOffers(), new Date().toISOString().slice(0, 10));
    const [first] = [...planned, ...review];
    const message = first ? { to: first.to, ...(await writeApplication({ cv: saved.content, offer: first, generate })) } : null;
    return res.status(200).json({ ...report, message });
  } catch (error) {
    const { status, message } = publicError(error, `${FAILURES[req.body?.action] || 'Le rapport n’a pas pu être préparé'}. Réessayez dans un instant.`);
    return res.status(status).json({ error: message, ...(NEEDS_GMAIL.has(error?.code) && { code: error.code }) });
  }
}
