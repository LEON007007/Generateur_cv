import { searchJobOffers } from '../models/jobOffer.model.js';

// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function jobsController(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const params = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const query = String(params.query || '');
    const city = String(params.city || '');
    // Périodes proposées : 24 h (1), 7, 21 et 30 jours.
    const days = [1, 7, 21, 30].includes(Number(params.days)) ? Number(params.days) : 30;
    const source = String(params.source || 'all');

    const jobs = await searchJobOffers({ query, city, days, source });

    return res.status(200).json({ success: true, count: jobs.length, query, city, days, jobs });
  } catch (error) {
    console.error('[API /api/jobs] Erreur:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Impossible de récupérer les offres d’emploi pour le moment.',
      jobs: []
    });
  }
}
