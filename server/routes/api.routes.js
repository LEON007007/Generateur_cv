import { Router } from 'express';
import geminiController from '../controllers/gemini.controller.js';
import jobsController from '../controllers/jobs.controller.js';
import mailController from '../controllers/mail.controller.js';

const router = Router();

router.get('/health', (_req, res) => res.json({ ok: true, service: 'douzcv-backend' }));
router.post('/gemini', geminiController);
router.route('/jobs').get(jobsController).post(jobsController).options(jobsController);
router.route('/mail').get(mailController).post(mailController);

export default router;
