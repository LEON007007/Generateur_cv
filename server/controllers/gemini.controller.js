import { SPOKEN_WORDS } from '../../douzcv-react/src/models/tellCv.js';
import { createVoiceToken, generateText } from '../models/gemini.model.js';
import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, IP_RATE, publicError, securityLog } from '../middlewares/security.js';

// Limites : protègent le quota Gemini et le serveur contre des requêtes démesurées.
const MAX_PROMPT = 40000;
const MAX_SYSTEM = 4000;
// Voix à écrire (« Raconte-toi ») : 3 Mo de son en base64, sous la limite de Vercel (4,5 Mo).
const MAX_AUDIO = 4_000_000;
const AUDIO_TYPE = /^audio\/(webm|mp4|ogg)$/;
const RATE = { limit: 40, windowMs: 60 * 1000 };
const LIVE_RATE = { limit: 30, windowMs: 10 * 60 * 1000 };

// Mots à reconnaître dans la voix : le nom de la personne, puis ceux d'ici.
const vocabularyFor = (name) => [
  ...(typeof name === 'string' ? name.replace(/[^\p{L}\s'’-]/gu, ' ').slice(0, 80).split(/\s+/).filter(Boolean) : []),
  ...SPOKEN_WORDS
];

/** { live: true, name } : jeton pour l'écoute en direct de la voix (voir createVoiceToken). */
async function openVoice(req, res) {
  try {
    const userId = await getClerkUserId(req);
    if (!userId) return res.status(401).json({ error: 'Connectez-vous pour utiliser le micro.' });
    if (enforceRateLimit(req, res, `voix:${userId}`, LIVE_RATE)) return;
    return res.status(200).json(await createVoiceToken(vocabularyFor(req.body.name)));
  } catch (error) {
    const { status, message } = publicError(error, 'Écoute en direct indisponible.');
    return res.status(status).json({ error: message });
  }
}

// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function geminiController(req, res) {
  applySecurityHeaders(res);
  if (applyCors(req, res, 'POST, OPTIONS')) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }
  if (enforceRateLimit(req, res, `gemini-ip:${clientIp(req)}`, IP_RATE)) return;

  if (req.body?.live === true) return openVoice(req, res);

  const { prompt, systemInstruction, maxOutputTokens, json, audio, reread } = req.body || {};
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'La demande à l’assistant IA est vide.' });
  }
  if (prompt.length > MAX_PROMPT) {
    return res.status(413).json({ error: 'Le texte envoyé à l’IA est trop long.' });
  }
  if (systemInstruction !== undefined && (typeof systemInstruction !== 'string' || systemInstruction.length > MAX_SYSTEM)) {
    return res.status(400).json({ error: 'Consigne IA invalide.' });
  }
  if (maxOutputTokens !== undefined && !Number.isFinite(Number(maxOutputTokens))) {
    return res.status(400).json({ error: 'Paramètre maxOutputTokens invalide.' });
  }
  if (audio !== undefined && (typeof audio?.data !== 'string' || !audio.data || !AUDIO_TYPE.test(audio.mimeType))) {
    return res.status(400).json({ error: 'Enregistrement invalide.' });
  }
  if (audio?.data.length > MAX_AUDIO) {
    return res.status(413).json({ error: 'L’enregistrement est trop long. Racontez en plusieurs fois.' });
  }

  try {
    // L'assistant IA est réservé aux utilisateurs connectés (protège le quota Gemini).
    const userId = await getClerkUserId(req);
    if (!userId) {
      securityLog('auth_refused', { path: '/api/gemini', ip: clientIp(req) });
      return res.status(401).json({ error: 'Connectez-vous pour utiliser l’assistant IA.' });
    }
    if (enforceRateLimit(req, res, `gemini:${userId}`, RATE)) return;

    const result = await generateText({
      prompt,
      systemInstruction,
      maxOutputTokens: maxOutputTokens === undefined ? undefined : Number(maxOutputTokens),
      json: json === true,
      audio: audio && { mimeType: audio.mimeType, data: audio.data },
      vocabulary: audio && vocabularyFor(req.body.name),
      reread: reread === true
    });
    return res.status(200).json(result);
  } catch (error) {
    const { status, message } = publicError(error, 'L’assistant IA est indisponible pour le moment.');
    return res.status(status).json({ error: message });
  }
}
