import { Request, Response, NextFunction } from 'express';
import { justificationService } from '../services/justification.service';

export class JustificationController {
  async getAllJustifications(req: Request, res: Response, next: NextFunction) {
    try {
      const justifications = await justificationService.getAllJustifications();
      res.json(justifications);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async createJustification(req: Request, res: Response, next: NextFunction) {
    try {
      const { studentId, absenceDate, reason, channel, documentUrl, status } = req.body;
      if (!studentId || !absenceDate || !reason) {
        res.status(400).json({ message: 'studentId, absenceDate y reason son obligatorios' });
        return;
      }
      const newJustification = await justificationService.createJustification(studentId, absenceDate, reason, channel, documentUrl, status);
      res.status(201).json(newJustification);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async updateJustification(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await justificationService.updateJustification(id, req.body);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const { status } = req.body;
      if (!status) {
        res.status(400).json({ message: 'status es requerido' });
        return;
      }
      const updated = await justificationService.updateJustificationStatus(id, status);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }
}

export const justificationController = new JustificationController();

