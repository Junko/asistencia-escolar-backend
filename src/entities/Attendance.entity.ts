import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Student } from './Student.entity';

@Entity('ASISTENCIAS')
export class Attendance {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'date' })
  date!: string; // Formato YYYY-MM-DD

  @Column({ default: 'mañana' })
  shift!: string; // 'mañana', 'tarde'

  @Column({ type: 'time', nullable: true })
  checkInTime?: string; // Formato HH:mm:ss (ej. 07:55:00)

  @Column()
  status!: string; // 'presente', 'ausente', 'tarde', 'justificado'

  @Column({ nullable: true })
  justificationReason?: string;

  @Column({ type: 'int', nullable: true })
  sessionDurationSeconds?: number; // Tiempo (en segundos) desde que inició la sesión hasta que se guardó

  @Column({ type: 'int', nullable: true })
  durationSeconds?: number;

  @ManyToOne(() => Student, (student) => student.attendances, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student!: Student;
}
