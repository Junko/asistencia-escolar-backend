import { Request, Response, NextFunction } from 'express';
import { scheduleConfigService } from '../services/scheduleConfig.service';

export class ScheduleConfigController {
  async getAllSchedules(req: Request, res: Response, next: NextFunction) {
    try {
      const list = await scheduleConfigService.getAllSchedules();
      res.json(list);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async getScheduleByShift(req: Request, res: Response, next: NextFunction) {
    try {
      const shift = String(req.params.shift || '');
      const config = await scheduleConfigService.getScheduleByShift(shift);
      res.json(config);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  async updateSchedule(req: Request, res: Response, next: NextFunction) {
    try {
      const { shift, entryTime, toleranceTime, cutoffTime, period } = req.body;
      if (!shift || !entryTime || !toleranceTime) {
        res.status(400).json({ message: 'shift, entryTime y toleranceTime son obligatorios' });
        return;
      }
      const updated = await scheduleConfigService.updateSchedule(shift, entryTime, toleranceTime, cutoffTime, period);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }
}

export const scheduleConfigController = new ScheduleConfigController();
