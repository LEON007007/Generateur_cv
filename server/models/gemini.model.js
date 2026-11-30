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

async function listFlashModels(apiKey) {
  const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`);
  const data = await response.json().catch(() => ({}));

  const available = (data.models || [])
    .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
    .map((model) => model.name.replace(/^models\//, ''))
    .filter((name) => name.includes('flash') && !/(tts|audio|voice|image)/i.test(name));

  return [
    ...PREFERRED_MODELS.filter((model) => available.includes(model)),
    ...available.filter((model) => !PREFERRED_MODELS.includes(model))
  ];
}

/**
 * Génère un texte avec le premier modèle Gemini Flash disponible.
 * @returns {Promise<{ text: string, model: string }>}
 * @throws {Error} avec une propriété `status` HTTP
 */
export async function generateText({ prompt, systemInstruction }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw httpError(503, 'La variable GEMINI_API_KEY est absente. Configure-la dans le backend local ou Vercel.');
  }

  const models = await listFlashModels(apiKey);
  if (!models.length) {
    throw httpError(502, 'Aucun modèle Gemini Flash compatible disponible pour cette clé.');
  }

  let lastError = 'Aucun modèle compatible n’a réussi.';

  for (const model of models) {
    try {
      const response = await fetch(`${GEMINI_API_URL}/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          systemInstruction: { parts: [{ text: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION }] },
          generationConfig: { temperature: 0.6, maxOutputTokens: 800 }
        })
      });

      const data = await response.json().catch(() => ({}));
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (response.ok && text) {
        return { text: text.trim(), model };
      }

      lastError = data?.error?.message || `HTTP ${response.status}`;
      if ([400, 401, 403].includes(response.status)) break;
    } catch (error) {
      lastError = error.message || lastError;
    }
  }

  throw httpError(502, lastError);
}
