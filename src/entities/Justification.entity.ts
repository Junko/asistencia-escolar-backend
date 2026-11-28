import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Student } from './Student.entity';

@Entity('JUSTIFICACIONES')
export class Justification {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'date' })
  absenceDate!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'longtext', nullable: true })
  documentUrl?: string; // URL / Base64 / Nombre de imagen o documento adjunto (LONGTEXT)

  @Column({ default: 'web' })
  channel!: string; // 'web', 'whatsapp', 'presencial'

  @Column({ default: 'pendiente' })
  status!: string; // 'pendiente', 'aprobado', 'rechazado'

  @CreateDateColumn()
  registeredAt!: Date;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student!: Student;
}
