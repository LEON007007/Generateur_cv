import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { applyCors, applySecurityHeaders, enforceRateLimit, publicError } from '../middlewares/security.js';
import { createSupabaseAdmin } from '../models/adminData.model.js';
import { pushKeys, pushTo, readSubscription } from '../models/push.model.js';

const RATE = { limit: 30, windowMs: 60 * 1000 };
const MAX_DEVICES = 10;
const JUST_SENT_MS = 2 * 60 * 1000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DEVICES = new Set(['iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'Linux']);
const httpError = (status, message) => Object.assign(new Error(message), { status });
const eq = (value) => `eq.${encodeURIComponent(value)}`;

function database() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: serviceKey } = process.env;
  if (!url || !serviceKey) throw httpError(503, 'Notifications non configurées sur le serveur.');
  return createSupabaseAdmin({ url, serviceKey });
}

const actions = {
  /** Clé publique que le navigateur demande pour accepter nos messages. */
  async key(db) {
    return { key: (await pushKeys(db)).public_key };
  },

  /** Garde l'appareil. Sur un appareil partagé, il passe au compte connecté en dernier. */
  async subscribe(db, userId, { subscription, device }) {
    const saved = readSubscription(subscription);
    if (!saved) throw httpError(400, 'Ce navigateur ne permet pas les notifications.');
    const others = await db.count('push_subscriptions', `user_id=${eq(userId)}&endpoint=neq.${encodeURIComponent(saved.endpoint)}`);
    if (others >= MAX_DEVICES) throw httpError(409, `${MAX_DEVICES} appareils reçoivent déjà vos notifications.`);
    await db.upsert('push_subscriptions', { ...saved, user_id: userId, device: DEVICES.has(device) ? device : '' });
    return {};
  },

  /** Un message vient de partir dans Recrutement : prévient l'autre personne. Tout est relu en base, rien n'est cru sur parole. */
  async message(db, userId, { conversationId }) {
    if (!UUID.test(String(conversationId))) throw httpError(400, 'Discussion invalide.');
    const [chat] = await db.rows('conversations', `select=seeker_id,candidate_id,seeker_name,candidate_name,subject&id=${eq(conversationId)}&last_sender=${eq(userId)}&last_message_at=gte.${encodeURIComponent(new Date(Date.now() - JUST_SENT_MS).toISOString())}`);
    if (!chat || ![chat.seeker_id, chat.candidate_id].includes(userId)) throw httpError(404, 'Discussion introuvable.');
    const [to, name] = chat.seeker_id === userId ? [chat.candidate_id, chat.seeker_name] : [chat.seeker_id, chat.candidate_name];
    await pushTo(db, [to], { title: `${name} vous a écrit`, body: `Au sujet de : ${chat.subject}. Touchez pour lire et répondre.`, url: `/recrutement/messages/${conversationId}`, tag: `message-${conversationId}` });
    return {};
  },

  /** Efface un de ses propres messages, pour les deux personnes. Si c'était le dernier, la liste des discussions montre le précédent. */
  async unsend(db, userId, { conversationId, messageId }) {
    if (!UUID.test(String(conversationId)) || !Number.isSafeInteger(messageId)) throw httpError(400, 'Message invalide.');
    const mine = `id=${eq(messageId)}&conversation_id=${eq(conversationId)}&sender_id=${eq(userId)}`;
    const [message] = await db.rows('messages', `select=created_at&${mine}`);
    if (!message) throw httpError(404, 'Ce message n’existe plus.');
    await db.remove('messages', mine);
    const [last] = await db.rows('messages', `select=sender_id,body,created_at&conversation_id=${eq(conversationId)}&order=id.desc&limit=1`);
    // Même heure que la discussion : c'était le dernier message. Un message arrivé entre-temps n'est donc jamais caché.
    await db.update('conversations', `id=${eq(conversationId)}&last_message_at=${eq(message.created_at)}`, last
      ? { last_body: last.body.slice(0, 160), last_sender: last.sender_id, last_message_at: last.created_at }
      : { last_body: '', last_sender: null });
    return {};
  }
};

// POST /api/push, personne connectée :
//  - { action: 'key' } ;
//  - { action: 'subscribe', subscription, device } : accord donné sur cet appareil ;
//  - { action: 'message', conversationId } : prévient l'autre personne d'une discussion ;
//  - { action: 'unsend', conversationId, messageId } : efface un de ses propres messages.
export default async function pushController(req, res) {
  applySecurityHeaders(res);
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });
  try {
    const userId = await getClerkUserId(req);
    if (!userId) return res.status(401).json({ error: 'Connectez-vous pour recevoir les notifications.' });
    if (enforceRateLimit(req, res, `push:${userId}`, RATE)) return;
    const action = Object.hasOwn(actions, req.body?.action) && actions[req.body.action];
    if (!action) throw httpError(400, 'Action inconnue.');
    return res.status(200).json(await action(database(), userId, req.body));
  } catch (error) {
    const { status, message } = publicError(error, 'Les notifications n’ont pas pu être activées. Réessayez dans un instant.');
    return res.status(status).json({ error: message });
  }
}
