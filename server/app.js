import './config/env.js';
import express from 'express';
import apiRoutes from './routes/api.routes.js';

// Application API montée sous /api, par le serveur Node (server/index.js) et par Vite en développement.
const apiApp = express();
apiApp.disable('x-powered-by');
// 6 Mo : les PDF joints aux candidatures arrivent encodés en base64.
apiApp.use(express.json({ limit: '6mb' }));
apiApp.use(apiRoutes);
apiApp.use((_req, res) => res.status(404).json({ error: 'Route API introuvable.' }));
// Express identifie un gestionnaire d'erreurs par ses 4 paramètres.
apiApp.use((error, _req, res, _next) => {
  res.status(error.status || 500).json({ error: error.message || 'Erreur interne du serveur.' });
});

export default apiApp;
