import { UserRepository } from '../repositories/user.repository';
import { User } from '../entities/User.entity';
import bcrypt from 'bcryptjs';

export class UserService {
  async getAllUsers(): Promise<User[]> {
    return UserRepository.find({
      relations: ['rol'],
      order: { id: 'ASC' },
    });
  }

  async createUser(data: any): Promise<User> {
    const existing = await UserRepository.findOne({ where: { email: data.email } });
    if (existing) {
      throw new Error('El correo ya se encuentra registrado');
    }

    const hashedPassword = await bcrypt.hash(data.password || '123456', 10);
    const user = UserRepository.create({
      email: data.email,
      password: hashedPassword,
      firstName: data.firstName,
      lastName: data.lastName,
      isActive: true,
      rol: { id: data.rolId || 2 } as any,
    });

    return UserRepository.save(user);
  }

  async updateUser(id: number, data: any): Promise<User> {
    const user = await UserRepository.findOne({ where: { id }, relations: ['rol'] });
    if (!user) {
      throw new Error('Usuario no encontrado');
    }

    if (data.email && data.email !== user.email) {
      const existing = await UserRepository.findOne({ where: { email: data.email } });
      if (existing) {
        throw new Error('El correo ya se encuentra registrado por otro usuario');
      }
      user.email = data.email;
    }

    if (data.firstName) user.firstName = data.firstName;
    if (data.lastName) user.lastName = data.lastName;
    if (data.isActive !== undefined) user.isActive = data.isActive;
    if (data.rolId) user.rol = { id: data.rolId } as any;
    if (data.password) {
      user.password = await bcrypt.hash(data.password, 10);
    }

    return UserRepository.save(user);
  }

  async deleteUser(id: number): Promise<void> {
    await UserRepository.delete(id);
  }
}

export const userService = new UserService();

