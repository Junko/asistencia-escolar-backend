import { Router } from 'express';
import { justificationController } from '../controllers/justification.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', justificationController.getAllJustifications.bind(justificationController));
router.post('/', justificationController.createJustification.bind(justificationController));
router.put('/:id', justificationController.updateJustification.bind(justificationController));
router.patch('/:id/status', justificationController.updateStatus.bind(justificationController));

export default router;
