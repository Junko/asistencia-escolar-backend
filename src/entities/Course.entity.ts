import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { Student } from './Student.entity';
import { User } from './User.entity';

@Entity('CURSOS')
export class Course {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  level!: string; // 'Primaria', 'Secundaria', etc.

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'teacher_user_id' })
  teacherUser?: User | null;

  @OneToMany(() => Student, (student) => student.course)
  students!: Student[];
}
