import { Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity('CONFIGURACION_HORARIOS')
export class ScheduleConfig {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true })
  shift!: string; // 'mañana' o 'tarde'

  @Column({ default: '08:00' })
  entryTime!: string; // e.g. '08:00'

  @Column({ default: '08:30' })
  toleranceTime!: string; // e.g. '08:30'

  @Column({ nullable: true, default: 'AM' })
  period?: string; // 'AM' | 'PM'

  @Column({ default: '09:00' })
  cutoffTime!: string; // e.g. '09:00'

  @UpdateDateColumn()
  updatedAt!: Date;
}
