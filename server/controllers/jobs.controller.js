import { searchJobOffers } from '../models/jobOffer.model.js';
import { applyCors, applySecurityHeaders, clientIp, enforceRateLimit } from '../middlewares/security.js';

const SOURCES = new Set(['all', 'jobinfocamer', 'emploicm', 'offreemploicm', 'jobincamer', 'cameroonjobs', 'minajobs', 'cameroondesks', 'remotive', 'educarriere', 'jobberman']);
// La recherche lit des sites externes : 20 recherches par minute et par adresse IP.
const RATE = { limit: 20, windowMs: 60 * 1000 };

const cleanText = (value, max = 100) => String(value || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max);

// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function jobsController(req, res) {
  applySecurityHeaders(res);
  if (applyCors(req, res, 'GET, POST, OPTIONS')) return;
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Méthode non autorisée', jobs: [] });
  }
  if (enforceRateLimit(req, res, `jobs:${clientIp(req)}`, RATE)) return;

  try {
    const params = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const query = cleanText(params.query);
    const city = cleanText(params.city, 60);
    // Périodes proposées : 24 h (1), 7, 21 et 30 jours.
    const days = [1, 7, 21, 30].includes(Number(params.days)) ? Number(params.days) : 30;
    const source = SOURCES.has(String(params.source || 'all')) ? String(params.source || 'all') : 'all';

    const jobs = await searchJobOffers({ query, city, days, source });

    return res.status(200).json({ success: true, count: jobs.length, query, city, days, jobs });
  } catch (error) {
    console.error('[API /api/jobs] Erreur:', error);
    return res.status(500).json({
      success: false,
      error: 'Impossible de récupérer les offres d’emploi pour le moment.',
      jobs: []
    });
  }
}
