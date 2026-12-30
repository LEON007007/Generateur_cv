import { CV_STYLE } from '../models/redaction.js'

/**
 * Assistant IA de douzCv.
 * Passe uniquement par le serveur (/api/gemini) : la clé Gemini (GEMINI_API_KEY) reste côté serveur
 * et n'est jamais envoyée au navigateur. Réservé aux utilisateurs connectés (jeton Clerk).
 */

const DEFAULT_SYSTEM_INSTRUCTION = `Tu écris des CV pour des candidats d'Afrique francophone, comme le ferait une excellente plume qui les connaît.
- Réponds UNIQUEMENT avec le texte à insérer dans le CV : un paragraphe, ou des lignes commençant par •. Aucune introduction, aucun commentaire, aucune mise en forme.
- Ne pose jamais de question. Si la consigne est brève, écris court avec ce que tu as.

${CV_STYLE}`

// Attend que Clerk ait fini de charger (sinon la session paraît absente juste après l'ouverture de la page).
async function waitForClerk(timeoutMs = 8000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (window.Clerk?.loaded) return window.Clerk
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  return window.Clerk || null
}

// Jeton de session Clerk, envoyé aux routes /api réservées aux comptes connectés.
export async function getSessionToken() {
  if (typeof window === 'undefined') return null
  const clerk = await waitForClerk()
  if (!clerk?.session) return null
  try {
    // skipCache : jeton tout neuf, pour éviter un jeton expiré (durée de vie 60 s).
    return await clerk.session.getToken({ skipCache: true })
  } catch {
    return null
  }
}

// maxOutputTokens : longueur de la réponse ; json : réponse JSON stricte (scores, analyses) ;
// audio : { mimeType, data } en base64, une voix à écouter ; name : le nom de la personne, pour le reconnaître dans sa voix ; reread : voix déjà écrite, à relire
export async function generateWithGemini({ prompt, systemInstruction, maxOutputTokens, json = false, audio, name, reread }) {
  const token = await getSessionToken()
  if (!token) {
    throw new Error('Connectez-vous à votre compte douzCv (bouton « Connexion ») pour utiliser l’assistant IA.')
  }

  let response
  try {
    response = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ prompt, systemInstruction: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION, maxOutputTokens, json, audio, name, reread })
    })
  } catch {
    throw new Error('Impossible de joindre l’assistant IA. Vérifiez votre connexion internet.')
  }

  const data = await response.json().catch(() => ({}))
  if (response.ok && data.text) return data.text.trim()

  if (response.status === 401) {
    throw new Error('Votre session n’a pas pu être vérifiée par le serveur. Déconnectez-vous puis reconnectez-vous.')
  }
  if (response.status === 404) {
    throw new Error('L’assistant IA n’est pas disponible sur ce déploiement (route /api/gemini introuvable).')
  }
  // Les messages du serveur sont déjà en français : clé absente, quota du jour atteint, service saturé…
  throw new Error(data.error || 'L’assistant IA est momentanément indisponible.')
}
