import './config/env.js';
import express from 'express';
import apiRoutes from './routes/api.routes.js';
import { applySecurityHeaders, publicError } from './middlewares/security.js';

// Application API montée sous /api, par le serveur Node (server/index.js) et par Vite en développement.
const apiApp = express();
apiApp.disable('x-powered-by');
apiApp.use((_req, res, next) => { applySecurityHeaders(res); next(); });
// 6 Mo : les PDF joints aux candidatures arrivent encodés en base64.
apiApp.use(express.json({ limit: '6mb' }));
apiApp.use(apiRoutes);
apiApp.use((_req, res) => res.status(404).json({ error: 'Route API introuvable.' }));
// Express identifie un gestionnaire d'erreurs par ses 4 paramètres.
apiApp.use((error, _req, res, _next) => {
  // JSON illisible ou trop lourd : erreurs de la requête, pas du serveur.
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Requête invalide.' });
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'Requête trop volumineuse.' });
  const { status, message } = publicError(error);
  return res.status(status).json({ error: message });
});

export default apiApp;
