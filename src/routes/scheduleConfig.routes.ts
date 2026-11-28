import { Router } from 'express';
import { scheduleConfigController } from '../controllers/scheduleConfig.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', scheduleConfigController.getAllSchedules.bind(scheduleConfigController));
router.get('/:shift', scheduleConfigController.getScheduleByShift.bind(scheduleConfigController));
router.put('/', scheduleConfigController.updateSchedule.bind(scheduleConfigController));

export default router;
