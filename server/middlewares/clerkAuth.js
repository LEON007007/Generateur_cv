import { verifyToken } from '@clerk/backend';

/**
 * Vérifie le jeton de session Clerk envoyé dans l'en-tête `Authorization: Bearer <jeton>`.
 * Renvoie l'identifiant Clerk de l'utilisateur, ou null si le jeton est absent ou invalide.
 */
export async function getClerkUserId(req) {
  const header = req.headers?.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    const error = new Error('Authentification non configurée sur le serveur (CLERK_SECRET_KEY manquante).');
    error.status = 503;
    throw error;
  }

  try {
    // verifyToken (export public de @clerk/backend) renvoie directement le contenu du jeton
    // et lève une erreur si le jeton est invalide. On accepte aussi l'ancienne forme { data, errors }.
    const result = await verifyToken(match[1], { secretKey });
    if (result?.errors) return null;
    const payload = result?.data ?? result;
    return payload?.sub || null;
  } catch (error) {
    console.warn('[clerkAuth] Jeton Clerk refusé :', error?.reason || error?.message);
    return null;
  }
}
