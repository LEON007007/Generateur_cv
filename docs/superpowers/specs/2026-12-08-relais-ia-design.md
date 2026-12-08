# Relais d'IA quand le quota Gemini est épuisé — conception

## Pourquoi

L'assistant IA de douzCv (CV, lettres, compatibilité, adaptation) passe uniquement par Gemini,
sur l'offre gratuite. Quand le quota du jour est atteint, toutes les fonctions d'IA s'arrêtent pour
tous les utilisateurs jusqu'au lendemain. Il faut que d'autres fournisseurs gratuits prennent le
relais automatiquement.

## Objectifs

- Si Gemini échoue (quota atteint, panne, délai dépassé, clé absente ou refusée), le serveur
  essaie **Groq**, puis **OpenRouter** (modèles gratuits), dans cet ordre.
- Un fournisseur sans clé configurée est ignoré, sans erreur.
- L'app (le navigateur) ne change pas : même route `/api/gemini`, même réponse `{ text, model }`.
- Les réponses JSON (compatibilité, adaptation du CV) fonctionnent aussi avec le relais.

## Hors périmètre

- Aucun changement dans l'interface.
- Pas de fournisseur payant, pas d'OmniRoute (inaccessible depuis Vercel).
- Pas de nouveau dossier de configuration ni de bibliothèque : `fetch` suffit.

## À ne pas faire (même si ça « marche »)

- Mettre une clé d'API dans le dépôt.
- Journaliser le contenu des textes envoyés à l'IA (les CV sont des données personnelles).
- Masquer à l'utilisateur que le service est saturé : si tous les fournisseurs échouent, le message
  reste clair (quota atteint ou service indisponible).

## Approches étudiées

| Approche | Avantages | Inconvénients | Choix |
|---|---|---|---|
| A. Chaîne de fournisseurs dans le serveur | Rien à héberger, marche sur Vercel, un seul fichier | Liste de modèles à suivre | **Retenue** |
| B. OmniRoute comme passerelle | Des centaines de fournisseurs | Doit tourner sur un serveur allumé 24 h/24 : Vercel ne peut pas joindre le PC | Écartée |
| C. OpenRouter seul | Une seule clé | 50 requêtes par jour : trop peu | Écartée |

Fournisseurs choisis par l'utilisateur : **Groq et OpenRouter**. Cerebras et Mistral n'ont plus d'accès
gratuit permanent (décembre 2026).

## Conception

- **Où** : `server/models/gemini.model.js`. `generateText` garde sa logique Gemini ; en cas d'échec,
  elle essaie les fournisseurs de relais. Groq et OpenRouter utilisent le même format (API compatible
  OpenAI, `POST /chat/completions`) : une seule fonction `callOpenAiCompatible(provider, …)`.
- **Clés** (variables d'environnement, dans `.env` en local et dans Vercel) :
  `GROQ_API_KEY`, `OPENROUTER_API_KEY`. Modèle réglable : `GROQ_MODEL`, `OPENROUTER_MODEL`, avec une
  valeur par défaut choisie au moment du codage dans la liste actuelle de chaque fournisseur.
  `.env.example` liste ces noms, sans valeur.
- **Appel** : message système = la consigne actuelle ; `max_tokens` et `temperature` comme pour Gemini ;
  `response_format: { type: 'json_object' }` quand une réponse JSON est demandée. Délai maximal de
  20 s par fournisseur, comme Gemini.
- **Quand passer au suivant** : erreur 429, 5xx, délai dépassé, réponse vide, ou clé refusée (401/403).
- **Réponse** : `{ text, model, provider }`. Le navigateur ignore `provider`.
- **Si tout échoue** : un fournisseur au moins a répondu « quota » → statut 429 (« Quota de l'assistant
  IA atteint pour le moment ») ; sinon → 502 (« indisponible »). Messages en français, sans détail technique
  des fournisseurs.
- **Journal** : une ligne `ai_fallback` (fournisseur utilisé, raison de l'échec du précédent), jamais le texte.
- **Confidentialité** : la [politique de confidentialité](../../douzcv-react/public/legal/confidentialite.html)
  cite Groq et OpenRouter à côté de Google Gemini, et précise que l'IA ne reçoit le texte qu'à la demande
  de l'utilisateur.
- **Tests** (`node --test`, `fetch` simulé, sans réseau) :
  1. Gemini répond 429 → Groq est appelé, sa réponse est renvoyée.
  2. Pas de clé Groq → OpenRouter est appelé directement.
  3. Tous en quota → statut 429.
  4. Réponse JSON demandée → `response_format` est bien envoyé au relais.

## Laissé au développeur

- Les modèles par défaut de Groq et d'OpenRouter (vérifier la liste actuelle de chaque fournisseur).
- Le nombre de modèles OpenRouter essayés (un seul, ou deux si le premier est saturé).

## À faire par l'utilisateur

- Créer une clé sur https://console.groq.com et sur https://openrouter.ai, puis les ajouter dans le `.env`
  local et dans les variables d'environnement Vercel. Ne jamais les commiter.
- Sur OpenRouter, les modèles gratuits peuvent exiger d'autoriser la conservation des requêtes dans les
  réglages de confidentialité du compte : vérifier ce réglage en connaissance de cause.
