import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { buildMimeMessage } from '../models/mimeMessage.model.js';
import { getGoogleSender, sendGmailMessage } from '../models/gmail.model.js';

// POST /api/mail/send — envoie un e-mail avec le Gmail de l'utilisateur connecté.
// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function mailController(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée', code: 'METHOD_NOT_ALLOWED' });
  }

  try {
    const userId = await getClerkUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Connectez-vous pour envoyer un e-mail.', code: 'UNAUTHENTICATED' });
    }

    const { to, subject, text, attachments } = req.body || {};
    const sender = await getGoogleSender(userId);
    const mime = buildMimeMessage({ from: sender.email, fromName: sender.name, to, subject, text, attachments });
    const result = await sendGmailMessage(sender.token, mime);
    return res.status(200).json({ ...result, from: sender.email });
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error('[API /api/mail/send]', error.code || '', error.message);
    return res.status(status).json({ error: error.message || 'Envoi impossible.', code: error.code || 'MAIL_ERROR' });
  }
}
