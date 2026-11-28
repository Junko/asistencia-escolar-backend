import { Router } from 'express';
import { verificationController } from '../controllers/verification.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', verificationController.getVerifications.bind(verificationController));
router.post('/', verificationController.recordVerification.bind(verificationController));

export default router;
