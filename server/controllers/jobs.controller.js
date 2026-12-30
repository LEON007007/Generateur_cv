import { searchJobOffers } from '../models/jobOffer.model.js';
import { getClerkUserId } from '../middlewares/clerkAuth.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit, IP_RATE, publicError, securityLog } from '../middlewares/security.js';

// La recherche lit des sites externes : 20 recherches par minute et par compte.
const RATE = { limit: 20, windowMs: 60 * 1000 };

const cleanText = (value, max = 100) => String(value || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max);

// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function jobsController(req, res) {
  applySecurityHeaders(res);
  if (applyCors(req, res, 'GET, POST, OPTIONS')) return;
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Méthode non autorisée', jobs: [] });
  }
  if (enforceRateLimit(req, res, `jobs-ip:${clientIp(req)}`, IP_RATE)) return;

  try {
    // Réservé aux comptes connectés : sinon n'importe qui ferait lire les sites d'emploi par le serveur.
    const userId = await getClerkUserId(req);
    if (!userId) {
      securityLog('auth_refused', { path: '/api/jobs', ip: clientIp(req) });
      return res.status(401).json({ success: false, error: 'Connectez-vous pour rechercher des offres.', jobs: [] });
    }
    if (enforceRateLimit(req, res, `jobs:${userId}`, RATE)) return;

    const params = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const query = cleanText(params.query);
    const city = cleanText(params.city, 60);
    // Périodes proposées : 24 h (1), 7, 21 et 30 jours.
    const days = [1, 7, 21, 30].includes(Number(params.days)) ? Number(params.days) : 30;

    // L'écran demande d'abord les offres gardées (immédiat), puis celles que les sites y ajoutent.
    const part = ['saved', 'new'].includes(params.part) ? params.part : undefined;

    const jobs = await searchJobOffers({ query, city, days, part });

    return res.status(200).json({ success: true, count: jobs.length, query, city, days, jobs });
  } catch (error) {
    const { status, message } = publicError(error, 'Impossible de récupérer les offres d’emploi pour le moment.');
    return res.status(status).json({ success: false, error: message, jobs: [] });
  }
}
