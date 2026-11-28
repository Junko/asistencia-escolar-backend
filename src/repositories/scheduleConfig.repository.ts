import { AppDataSource } from '../config/database';
import { ScheduleConfig } from '../entities/ScheduleConfig.entity';

export const ScheduleConfigRepository = AppDataSource.getRepository(ScheduleConfig).extend({
  async findByShift(shift: string) {
    return this.findOne({ where: { shift } });
  }
});
