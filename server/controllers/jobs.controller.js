import { searchJobOffers, PERIODS } from '../models/jobOffer.model.js';

// Compatible Express et fonctions serverless Vercel (même API req/res).
// Paramètres : period ('24h' | '7d' | '21d'), query, city, source ; `days` reste accepté (ancien tableur).
export default async function jobsController(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const params = req.method === 'POST' ? (req.body || {}) : (req.query || {});
    const query = String(params.query || '').slice(0, 120);
    const city = String(params.city || '').slice(0, 60);
    const source = String(params.source || 'all').slice(0, 40);

    const result = await searchJobOffers({ period: params.period, days: params.days, query, city, source });

    // Les offres changent au plus toutes les heures : cache court côté CDN.
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({
      success: true,
      count: result.jobs.length,
      period: result.period,
      days: PERIODS[result.period],
      counts: result.counts,
      origin: result.origin,
      updatedAt: result.updatedAt,
      query,
      city,
      jobs: result.jobs
    });
  } catch (error) {
    console.error('[API /api/jobs] Erreur:', error);
    return res.status(500).json({
      success: false,
      error: 'Impossible de récupérer les offres d’emploi pour le moment.',
      jobs: []
    });
  }
}
