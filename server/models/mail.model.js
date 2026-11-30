import nodemailer from 'nodemailer';

// Envoi des candidatures par SMTP (Gmail avec mot de passe d'application, Brevo, Zoho, OVH…).
// Variables : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM_NAME (facultatif).

export const MAIL_LIMITS = {
  maxAttachments: 3,
  maxAttachmentBytes: 3 * 1024 * 1024,
  maxTotalBytes: 3.5 * 1024 * 1024, // Vercel refuse les requêtes de plus de 4,5 Mo (base64 compris)
  maxBodyChars: 8000,
  maxSubjectChars: 200,
  perHour: 15 // envois par adresse IP et par heure
};

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function isValidEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value.trim());
}

function readConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, ''); // les mots de passe Gmail s'affichent par blocs de 4
  const port = Number(process.env.SMTP_PORT) || 465;
  const fromAddress = (process.env.MAIL_FROM_ADDRESS || user).trim(); // Brevo : l'identifiant SMTP n'est pas l'expéditeur
  return { host, user, pass, port, fromAddress, fromName: (process.env.MAIL_FROM_NAME || 'douzCv').trim() };
}

export function getMailStatus() {
  const { host, user, pass } = readConfig();
  const { fromAddress } = readConfig();
  return { configured: Boolean(host && user && pass), sender: host && user ? fromAddress : '' };
}

let transporter = null;
let transporterKey = '';

function getTransporter() {
  const config = readConfig();
  if (!config.host || !config.user || !config.pass) {
    throw httpError(503, 'L’envoi d’e-mails n’est pas configuré : renseignez SMTP_HOST, SMTP_USER et SMTP_PASS sur le serveur.');
  }
  const key = `${config.host}|${config.port}|${config.user}`;
  if (!transporter || transporterKey !== key) {
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      socketTimeout: 30000
    });
    transporterKey = key;
  }
  return { transporter, config };
}

// Limite simple en mémoire : évite qu'un script n'utilise le serveur pour envoyer en masse.
const sentLog = new Map();
export function checkRateLimit(ip, now = Date.now()) {
  const windowStart = now - 3600 * 1000;
  const recent = (sentLog.get(ip) || []).filter((time) => time > windowStart);
  if (recent.length >= MAIL_LIMITS.perHour) {
    throw httpError(429, `Limite atteinte : ${MAIL_LIMITS.perHour} envois par heure. Réessayez plus tard.`);
  }
  recent.push(now);
  sentLog.set(ip, recent);
}

function sanitizeFilename(name, fallback) {
  const cleaned = String(name || '').normalize('NFKD').replace(/[^\w.\- ]+/g, '').trim().slice(0, 80);
  const base = cleaned || fallback;
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

/** Vérifie et normalise la demande d'envoi venue du navigateur. */
export function validateMailRequest(payload = {}) {
  const to = String(payload.to || '').trim();
  if (!isValidEmail(to)) throw httpError(400, 'Adresse du recruteur invalide.');

  const subject = String(payload.subject || '').replace(/[\r\n]+/g, ' ').trim();
  if (!subject) throw httpError(400, 'L’objet du message est obligatoire.');
  if (subject.length > MAIL_LIMITS.maxSubjectChars) throw httpError(400, 'Objet trop long.');

  const body = String(payload.body || '').trim();
  if (body.length < 20) throw httpError(400, 'Le message est trop court.');
  if (body.length > MAIL_LIMITS.maxBodyChars) throw httpError(400, 'Message trop long.');

  const replyTo = String(payload.replyTo || '').trim();
  if (!isValidEmail(replyTo)) {
    throw httpError(400, 'Ajoutez votre propre adresse e-mail dans votre CV : le recruteur doit pouvoir vous répondre.');
  }

  const fromName = String(payload.fromName || '').replace(/[\r\n"<>]+/g, ' ').trim().slice(0, 80);

  const rawAttachments = Array.isArray(payload.attachments) ? payload.attachments : [];
  if (!rawAttachments.length) throw httpError(400, 'Joignez au moins votre CV.');
  if (rawAttachments.length > MAIL_LIMITS.maxAttachments) throw httpError(400, `Maximum ${MAIL_LIMITS.maxAttachments} pièces jointes.`);

  let total = 0;
  const attachments = rawAttachments.map((item, index) => {
    const base64 = String(item?.content || '').replace(/^data:[^;]+;base64,/, '');
    const content = Buffer.from(base64, 'base64');
    if (!content.length) throw httpError(400, 'Pièce jointe vide.');
    // Seuls les PDF sont acceptés : signature « %PDF » au début du fichier.
    if (content.subarray(0, 4).toString('latin1') !== '%PDF') throw httpError(400, 'Seuls les fichiers PDF peuvent être joints.');
    if (content.length > MAIL_LIMITS.maxAttachmentBytes) throw httpError(413, 'Une pièce jointe dépasse 3 Mo.');
    total += content.length;
    return { filename: sanitizeFilename(item?.filename, `piece-jointe-${index + 1}`), content, contentType: 'application/pdf' };
  });
  if (total > MAIL_LIMITS.maxTotalBytes) throw httpError(413, 'Les pièces jointes dépassent 3,5 Mo au total.');

  return { to, subject, body, replyTo, fromName, copyToSender: payload.copyToSender === true, attachments };
}

const escapeHtml = (text) => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

/** Envoie la candidature. Le recruteur répond directement au candidat (Reply-To). */
export async function sendApplicationMail(request) {
  const { transporter: smtp, config } = getTransporter();
  const senderName = request.fromName ? `${request.fromName} via ${config.fromName}` : config.fromName;

  const info = await smtp.sendMail({
    from: { name: senderName, address: config.fromAddress },
    to: request.to,
    cc: request.copyToSender ? request.replyTo : undefined,
    replyTo: request.fromName ? { name: request.fromName, address: request.replyTo } : request.replyTo,
    subject: request.subject,
    text: request.body,
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#1a1a1a">${escapeHtml(request.body).replace(/\n/g, '<br>')}</div>`,
    attachments: request.attachments
  });

  return { messageId: info.messageId, accepted: info.accepted || [], rejected: info.rejected || [] };
}
