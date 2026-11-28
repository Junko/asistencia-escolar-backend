import { Request, Response, NextFunction } from 'express';
import { courseService } from '../services/course.service';

export class CourseController {
  async getAllCourses(req: Request, res: Response, next: NextFunction) {
    try {
      const courses = await courseService.getAllCourses();
      res.json(courses);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async createCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, level, teacherUserId } = req.body;
      if (!name) {
        res.status(400).json({ message: 'El nombre del aula es obligatorio' });
        return;
      }
      const course = await courseService.createCourse({ name, level, teacherUserId });
      res.status(201).json(course);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async updateCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await courseService.updateCourse(id, req.body);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async deleteCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      await courseService.deleteCourse(id);
      res.json({ message: 'Aula eliminada' });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }
}

export const courseController = new CourseController();

