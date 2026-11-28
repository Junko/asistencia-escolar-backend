import { AppDataSource } from '../config/database';
import { Student } from '../entities/Student.entity';

export const StudentRepository = AppDataSource.getRepository(Student).extend({
  async findByDni(dni: string): Promise<Student | null> {
    return this.findOne({ where: { dni } });
  },

  async findByCourse(courseId: number): Promise<Student[]> {
    return this.find({ where: { course: { id: courseId } } });
  },
});

/* ejemplo del proyecto 
import { Repository } from "typeorm";
import { Rol } from "../entities/rol/rol.entity";
import { AppDataSource } from "../config/database";

export class RolRepositoryService {
    private repo: Repository<Rol>;

    constructor() {
        this.repo = AppDataSource.getRepository(Rol);
    }

    async findByNamePartial(name: string): Promise<Rol[]> {
        return this.repo.createQueryBuilder("rol")
            .where("rol.rol_name LIKE :name", { name: `%${name}%` })
            .getMany();
    }

    async findAdmins(): Promise<Rol[]> {
        return this.repo.find({ where: { rol_name: "ADMIN" } });
    }
}


*/
