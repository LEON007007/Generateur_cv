// Fonction serverless Vercel : délègue au contrôleur partagé.
export { default } from '../server/controllers/matin.controller.js';

// Lecture des sites puis rapports : durée maximale du forfait gratuit.
export const config = { maxDuration: 300 };
