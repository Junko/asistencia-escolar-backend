import { Request, Response, NextFunction } from 'express';
import { attendanceService } from '../services/attendance.service';

export class AttendanceController {
  async recordAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      const record = await attendanceService.recordAttendance(req.body);
      res.status(201).json(record);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async recordBulkAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      const records = await attendanceService.recordBulkAttendance(req.body.attendances);
      res.status(201).json(records);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async getCourseAttendanceReport(req: Request, res: Response, next: NextFunction) {
    try {
      const courseId = parseInt(req.query.courseId as string, 10);
      const date = req.query.date as string;

      if (!courseId || !date) {
        res.status(400).json({ message: 'courseId y date son obligatorios' });
        return;
      }

      const report = await attendanceService.getCourseAttendanceReport(courseId, date);
      res.json(report);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async getStudentAttendanceHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = parseInt(req.params.studentId as string, 10);
      const history = await attendanceService.getStudentAttendanceHistory(studentId);
      res.json(history);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async deleteCourseAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      const courseId = parseInt(req.query.courseId as string, 10);
      const date = req.query.date as string;

      if (!courseId || !date) {
        res.status(400).json({ message: 'courseId y date son obligatorios' });
        return;
      }

      await attendanceService.deleteCourseAttendance(courseId, date);
      res.json({ message: 'Registros de asistencia eliminados correctamente' });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }
}
export const attendanceController = new AttendanceController();
