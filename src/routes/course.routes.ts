import { Router } from 'express';
import { courseController } from '../controllers/course.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', courseController.getAllCourses.bind(courseController));
router.post('/', courseController.createCourse.bind(courseController));
router.put('/:id', courseController.updateCourse.bind(courseController));
router.delete('/:id', courseController.deleteCourse.bind(courseController));

export default router;
