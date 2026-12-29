// Service worker de douzCv : rend l'application installable (écran d'accueil) et reçoit les notifications.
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

// Notification envoyée par le serveur (server/models/push.model.js), même quand douzCv est fermé.
self.addEventListener('push', (event) => {
  let message = {}
  try { message = event.data.json() } catch { /* message illisible : on affiche au moins le nom */ }
  event.waitUntil(self.registration.showNotification(message.title || 'douzCv', {
    body: message.body || '',
    lang: 'fr',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    // Même sujet : la nouvelle remplace l'ancienne, avec un nouveau signal.
    ...(message.tag && { tag: message.tag, renotify: true }),
    data: { url: message.url || '/candidatures' }
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { url = '/candidatures' } = event.notification.data || {}
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => {
    // douzCv est ouvert : il change de page sans recharger, un CV en cours d'écriture n'est pas perdu (NotificationAsk).
    const tab = tabs.find((item) => /^\/(modeles|templates|editeur|exporter|lettre-motivation|mes-lettres|candidatures|mes-cv|recrutement|parametres)(\/|$)/.test(new URL(item.url).pathname))
    return tab ? tab.focus().then((opened) => opened.postMessage({ open: url })) : self.clients.openWindow(url)
  }))
})
