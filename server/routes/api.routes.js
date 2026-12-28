import { Router } from 'express';
import geminiController from '../controllers/gemini.controller.js';
import jobsController from '../controllers/jobs.controller.js';
import mailController from '../controllers/mail.controller.js';
import matinController from '../controllers/matin.controller.js';
import pushController from '../controllers/push.controller.js';
import adminController from '../controllers/admin.controller.js';
import adminDataController from '../controllers/adminData.controller.js';

const router = Router();

router.get('/health', (_req, res) => res.json({ ok: true, service: 'douzcv-backend' }));
router.post('/gemini', geminiController);
router.post('/mail/send', mailController);
router.route('/jobs').get(jobsController).post(jobsController).options(jobsController);
router.route('/matin').post(matinController).options(matinController);
router.route('/push').post(pushController).options(pushController);
router.route('/admin/users').get(adminController).post(adminController).options(adminController);
router.route('/admin/data').get(adminDataController).post(adminDataController).options(adminDataController);

export default router;
