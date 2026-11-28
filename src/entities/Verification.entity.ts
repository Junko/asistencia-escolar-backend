import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Attendance } from './Attendance.entity';

@Entity('VERIFICACIONES')
export class Verification {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ default: true })
  isCoincident!: boolean;

  @Column({ type: 'text', nullable: true })
  observation?: string;

  @CreateDateColumn()
  verificationDate!: Date;

  @ManyToOne(() => Attendance, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attendance_id' })
  attendance!: Attendance;
}
