import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, OneToMany } from 'typeorm';
import { Course } from './Course.entity';
import { Attendance } from './Attendance.entity';
import { User } from './User.entity';

@Entity('ESTUDIANTES')
export class Student {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ unique: true })
  dni!: string;

  @Column()
  guardianName!: string;

  @Column()
  guardianPhone!: string; // Número de teléfono del padre/tutor para el chatbot

  @Column({ default: 'mañana' })
  shift!: string; // 'mañana', 'tarde'

  @ManyToOne(() => Course, (course) => course.students, { eager: true })
  @JoinColumn({ name: 'course_id' })
  course!: Course;

  @ManyToOne(() => User, { eager: true, nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_user_id' })
  parentUser?: User;

  @OneToMany(() => Attendance, (attendance) => attendance.student)
  attendances!: Attendance[];
}

