import { checkRateLimit, getMailStatus, sendApplicationMail, validateMailRequest } from '../models/mail.model.js';

function clientIp(req) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'inconnu';
}

// Compatible Express et fonctions serverless Vercel.
// GET  /api/mail → { configured, sender }
// POST /api/mail → envoie la candidature { to, subject, body, replyTo, fromName, copyToSender, attachments[] }
export default async function mailController(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json(getMailStatus());
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  try {
    const request = validateMailRequest(req.body || {});
    if (!getMailStatus().configured) {
      return res.status(503).json({ error: 'L’envoi d’e-mails n’est pas encore configuré sur le serveur (variables SMTP).' });
    }
    checkRateLimit(clientIp(req));
    const result = await sendApplicationMail(request);
    if (!result.accepted.length) {
      return res.status(502).json({ error: 'Le serveur de messagerie a refusé l’adresse du recruteur.' });
    }
    return res.status(200).json({ ok: true, sentAt: new Date().toISOString(), ...result });
  } catch (error) {
    const status = error.status || (error.code === 'EAUTH' ? 502 : 500);
    const message = error.code === 'EAUTH'
      ? 'Identifiants SMTP refusés. Pour Gmail, utilisez un « mot de passe d’application » (validation en 2 étapes requise).'
      : error.message || 'Échec de l’envoi.';
    return res.status(status).json({ error: message });
  }
}
