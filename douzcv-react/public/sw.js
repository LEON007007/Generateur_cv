// Service worker de douzCv : rend l'application installable (écran d'accueil).
// Il ne met rien en cache : chaque page vient toujours du réseau, donc un nouveau déploiement
// est visible tout de suite. Hors connexion, une page simple l'indique.
const OFFLINE_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>douzCv</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#F6F1E7;color:#0B1320;font-family:system-ui,sans-serif;text-align:center;padding:24px">
<div><h1 style="font-size:22px">Pas de connexion</h1><p>Vérifie ta connexion Internet puis réessaie.</p>
<button onclick="location.reload()" style="margin-top:12px;padding:10px 20px;border-radius:999px;border:2px solid #0B1320;background:#FFE14D;font-weight:800">Réessayer</button></div></body></html>`

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(() => new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
  )
})
