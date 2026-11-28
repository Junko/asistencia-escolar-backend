import { Request, Response, NextFunction } from 'express';
import { reportsService } from '../services/reports.service';

export class ReportsController {
  async getDashboardSummary(req: Request, res: Response, next: NextFunction) {
    try {
      const summary = await reportsService.getDashboardSummary();
      res.json(summary);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }
}

export const reportsController = new ReportsController();
