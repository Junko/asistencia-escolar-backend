import { AppDataSource } from '../config/database';
import { User } from '../entities/User.entity';

export const UserRepository = AppDataSource.getRepository(User).extend({
  async findByEmail(email: string): Promise<User | null> {
    return this.findOne({ where: { email }, relations: ['rol'] });
  },
});

/* ejemplo del proyecto 
import { Repository } from "typeorm";
import { User } from "../entities/user/user.entity";
import { AppDataSource } from "../config/database";

export class UserRepositoryService {
    private repo: Repository<User>;

    constructor() {
        this.repo = AppDataSource.getRepository(User);
    }

    // Buscar usuarios por email parcial
    async findByEmailPartial(email: string): Promise<User[]> {
        return this.repo.createQueryBuilder("user")
            .where("user.email LIKE :email", { email: `%${email}%` })
            .getMany();
    }

    // Buscar usuarios activos
    async findActiveUsers(): Promise<User[]> {
        return this.repo.find({ where: { is_active: true } });
    }

    // Buscar usuarios por nombre completo parcial
    async findByFullNamePartial(name: string): Promise<User[]> {
        return this.repo.createQueryBuilder("user")
            .where("user.full_name LIKE :name", { name: `%${name}%` })
            .getMany();
    }
}

*/