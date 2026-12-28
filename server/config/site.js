// Adresse publique donnée dans les e-mails (Cloudflare). SITE_URL la remplace le jour où un nom de domaine est branché.
export const SITE_URL = (process.env.SITE_URL || 'https://douzcv.olivieratangana3.workers.dev').replace(/\/$/, '');
