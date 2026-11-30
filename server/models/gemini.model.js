const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

const PREFERRED_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite'
];

const DEFAULT_SYSTEM_INSTRUCTION = `Tu es un expert mondial en recrutement et optimisation de CV.
Réponds directement avec le texte final prêt à être inséré dans le CV, sans introduction ni conclusion.
Utilise un français professionnel, précis et orienté résultats.`;

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

/** Lit la clé dans l'environnement (GEMINI_API_KEY, ou l'ancienne VITE_GEMINI_API_KEY). */
export function getGeminiApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

// Message clair quand Google refuse la clé (clé expirée, révoquée ou d'un autre type).
function keyErrorMessage(status, data) {
  const message = data?.error?.message || '';
  if (status === 401 || status === 403 || /api key/i.test(message)) {
    return `Google refuse la clé Gemini (« ${message || `HTTP ${status}`} »). `
      + 'Créez une nouvelle clé sur https://aistudio.google.com/apikey (elle commence par « AIza »), '
      + 'puis placez-la dans GEMINI_API_KEY (fichier .env à la racine et variables Vercel).';
  }
  return '';
}

async function listFlashModels(apiKey) {
  const response = await fetch(GEMINI_API_URL, { headers: { 'x-goog-api-key': apiKey } });
  const data = await response.json().catch(() => ({}));
  const keyError = keyErrorMessage(response.status, data);
  if (keyError) throw httpError(502, keyError);

  const available = (data.models || [])
    .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
    .map((model) => model.name.replace(/^models\//, ''))
    .filter((name) => name.includes('flash') && !/(tts|audio|voice|image|live)/i.test(name));

  return [
    ...PREFERRED_MODELS.filter((model) => available.includes(model)),
    ...available.filter((model) => !PREFERRED_MODELS.includes(model))
  ];
}

/**
 * Génère un texte avec le premier modèle Gemini Flash disponible.
 * @param {object} options
 * @param {string} options.prompt
 * @param {string} [options.systemInstruction]
 * @param {number} [options.maxOutputTokens] longueur maximale de la réponse (256 à 8192)
 * @param {boolean} [options.json] demande une réponse JSON stricte
 * @returns {Promise<{ text: string, model: string }>}
 * @throws {Error} avec une propriété `status` HTTP
 */
export async function generateText({ prompt, systemInstruction, maxOutputTokens = 2048, json = false }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw httpError(503, 'La variable GEMINI_API_KEY est absente. Configure-la dans le fichier .env à la racine (local) ou dans les variables Vercel.');
  }

  const models = await listFlashModels(apiKey);
  if (!models.length) {
    throw httpError(502, 'Aucun modèle Gemini Flash compatible disponible pour cette clé.');
  }

  let lastError = 'Aucun modèle compatible n’a réussi.';

  for (const model of models.slice(0, 4)) {
    try {
      const generationConfig = {
        temperature: 0.6,
        // Les modèles 2.5 « réfléchissent » avant de répondre et ces jetons comptent dans la limite :
        // avec l'ancienne limite de 800 jetons, une réponse longue (JSON d'analyse) était coupée.
        maxOutputTokens: Math.min(Math.max(Number(maxOutputTokens) || 2048, 256), 8192)
      };
      if (/^gemini-2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };
      if (json) generationConfig.responseMimeType = 'application/json';

      const response = await fetch(`${GEMINI_API_URL}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          systemInstruction: { parts: [{ text: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION }] },
          generationConfig
        })
      });

      const data = await response.json().catch(() => ({}));
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text)
        .join('');
      if (response.ok && text) {
        return { text: text.trim(), model };
      }

      const keyError = keyErrorMessage(response.status, data);
      if (keyError) throw httpError(502, keyError);
      const finishReason = data?.candidates?.[0]?.finishReason;
      lastError = data?.error?.message || (finishReason ? `Réponse vide (${finishReason})` : `HTTP ${response.status}`);
    } catch (error) {
      if (error.status) throw error;
      lastError = error.message || lastError;
    }
  }

  throw httpError(502, `Gemini n’a pas répondu : ${lastError}`);
}
