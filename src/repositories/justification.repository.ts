import { AppDataSource } from '../config/database';
import { Justification } from '../entities/Justification.entity';

export const JustificationRepository = AppDataSource.getRepository(Justification).extend({});
