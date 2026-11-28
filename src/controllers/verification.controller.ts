import { Request, Response, NextFunction } from 'express';
import { verificationService } from '../services/verification.service';

export class VerificationController {
  async getVerifications(req: Request, res: Response, next: NextFunction) {
    try {
      const date = (req.query.date as string) || new Date().toISOString().split('T')[0];
      const data = await verificationService.getVerificationsByDate(date);
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async recordVerification(req: Request, res: Response, next: NextFunction) {
    try {
      const { attendanceId, isCoincident, observation } = req.body;
      if (!attendanceId) {
        res.status(400).json({ message: 'attendanceId es requerido' });
        return;
      }
      const result = await verificationService.recordVerification(attendanceId, isCoincident, observation);
      res.status(201).json(result);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }
}

export const verificationController = new VerificationController();
