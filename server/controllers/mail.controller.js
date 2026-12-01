import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { buildMimeMessage } from '../models/mimeMessage.model.js';
import { getGoogleSender, sendGmailMessage } from '../models/gmail.model.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, publicError, securityLog } from '../middlewares/security.js';

// Pièces jointes : uniquement des PDF (le CV et la lettre), 3 au maximum.
const ALLOWED_ATTACHMENT_TYPES = new Set(['application/pdf']);
const MAX_ATTACHMENTS = 3;
const MAX_TEXT = 20000;
// Anti-spam : 10 e-mails par tranche de 10 minutes et par compte.
const RATE = { limit: 10, windowMs: 10 * 60 * 1000 };

function validationError(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}

// POST /api/mail/send — envoie un e-mail avec le Gmail de l'utilisateur connecté.
// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function mailController(req, res) {
  applySecurityHeaders(res);
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée', code: 'METHOD_NOT_ALLOWED' });
  }

  try {
    const userId = await getClerkUserId(req);
    if (!userId) {
      securityLog('auth_refused', { path: '/api/mail/send', ip: clientIp(req) });
      return res.status(401).json({ error: 'Connectez-vous pour envoyer un e-mail.', code: 'UNAUTHENTICATED' });
    }
    if (enforceRateLimit(req, res, `mail:${userId}`, RATE)) return;

    const { to, subject, text, attachments } = req.body || {};
    if (typeof text !== 'string' || text.length > MAX_TEXT) {
      throw validationError('INVALID_BODY', 'Le message est vide ou trop long.');
    }
    const files = Array.isArray(attachments) ? attachments : [];
    if (attachments !== undefined && !Array.isArray(attachments)) {
      throw validationError('INVALID_ATTACHMENT', 'Pièces jointes invalides.');
    }
    if (files.length > MAX_ATTACHMENTS) {
      throw validationError('INVALID_ATTACHMENT', `${MAX_ATTACHMENTS} pièces jointes au maximum.`);
    }
    for (const file of files) {
      if (!ALLOWED_ATTACHMENT_TYPES.has(file?.contentType) || !/\.pdf$/i.test(String(file?.filename || ''))) {
        securityLog('attachment_refused', { userId, contentType: String(file?.contentType || '').slice(0, 60) });
        throw validationError('INVALID_ATTACHMENT', 'Seuls les fichiers PDF peuvent être joints.');
      }
      // Un vrai PDF commence par « %PDF » (JVBER en base64).
      if (!String(file.base64 || '').replace(/\s+/g, '').startsWith('JVBER')) {
        securityLog('attachment_refused', { userId, reason: 'not_pdf' });
        throw validationError('INVALID_ATTACHMENT', 'Une pièce jointe n’est pas un PDF valide.');
      }
    }

    const sender = await getGoogleSender(userId);
    const mime = buildMimeMessage({ from: sender.email, fromName: sender.name, to, subject, text, attachments: files });
    const result = await sendGmailMessage(sender.token, mime);
    // Trace de l'envoi : ni adresse complète, ni contenu.
    securityLog('mail_sent', { userId, toDomain: String(to).split('@')[1] || '', attachments: files.length });
    return res.status(200).json({ ...result, from: sender.email });
  } catch (error) {
    const { status, message } = publicError(error, 'Envoi impossible pour le moment.');
    return res.status(status).json({ error: message, code: status >= 500 && !error?.status ? 'MAIL_ERROR' : (error?.code || 'MAIL_ERROR') });
  }
}
