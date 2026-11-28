import { Request, Response, NextFunction } from 'express';
import { studentService } from '../services/student.service';

export class StudentController {
  async getAllStudents(req: Request, res: Response, next: NextFunction) {
    try {
      const students = await studentService.getAllStudents();
      res.json(students);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async getStudentById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const student = await studentService.getStudentById(id);
      res.json(student);
    } catch (error: any) {
      res.status(404).json({ message: error.message });
    }
  }

  async createStudent(req: Request, res: Response, next: NextFunction) {
    try {
      const student = await studentService.createStudent(req.body);
      res.status(201).json(student);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async updateStudent(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const student = await studentService.updateStudent(id, req.body);
      res.json(student);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async deleteStudent(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const result = await studentService.deleteStudent(id);
      res.json(result);
    } catch (error: any) {
      res.status(404).json({ message: error.message });
    }
  }
}
export const studentController = new StudentController();

