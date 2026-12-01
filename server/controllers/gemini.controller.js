import { generateText } from '../models/gemini.model.js';
import { getClerkUserId } from '../middlewares/clerkAuth.js';

// Compatible Express et fonctions serverless Vercel (même API req/res).
export default async function geminiController(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { prompt, systemInstruction, maxOutputTokens, json } = req.body || {};
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Le prompt Gemini est obligatoire.' });
  }

  try {
    // L'assistant IA est réservé aux utilisateurs connectés (protège le quota Gemini).
    const userId = await getClerkUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Connectez-vous pour utiliser l’assistant IA.' });
    }

    const result = await generateText({ prompt, systemInstruction, maxOutputTokens, json: json === true });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || 'Erreur interne du backend Gemini.' });
  }
}
