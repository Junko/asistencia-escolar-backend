import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { User } from './User.entity';

@Entity('ROLES')
export class Rol {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true })
  name!: string; // 'admin', 'docente', 'padre'

  @OneToMany(() => User, (user) => user.rol)
  users!: User[];
}
