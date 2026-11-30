import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Charge le .env racine puis celui du frontend (les variables déjà définies sont conservées).
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
dotenv.config({ path: fileURLToPath(new URL('../../douzcv-react/.env', import.meta.url)) });
