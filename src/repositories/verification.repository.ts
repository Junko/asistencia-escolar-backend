import { AppDataSource } from '../config/database';
import { Verification } from '../entities/Verification.entity';

export const VerificationRepository = AppDataSource.getRepository(Verification).extend({});
