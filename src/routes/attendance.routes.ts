import { Router } from 'express';
import { attendanceController } from '../controllers/attendance.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.post('/record', attendanceController.recordAttendance.bind(attendanceController));
router.post('/record-bulk', attendanceController.recordBulkAttendance.bind(attendanceController));
router.get('/report', attendanceController.getCourseAttendanceReport.bind(attendanceController));
router.delete('/course', attendanceController.deleteCourseAttendance.bind(attendanceController));
router.get('/student/:studentId', attendanceController.getStudentAttendanceHistory.bind(attendanceController));

export default router;
