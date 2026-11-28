import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRepository } from '../repositories/user.repository';
import { env } from '../config/env';
import { LoginDto, RegisterDto } from '../dtos/auth.dto';
import { AppDataSource } from '../config/database';
import { Rol } from '../entities/Rol.entity';

export class AuthService {
  async login(loginDto: LoginDto) {
    if (!loginDto.email || !loginDto.password) {
      throw new Error('Debe ingresar su correo y contraseña');
    }

    const user = await UserRepository.findByEmail(loginDto.email);
    if (!user) {
      throw new Error('El correo electrónico no se encuentra registrado en el sistema');
    }

    if (user.isActive === false) {
      throw new Error('El usuario se encuentra inactivo. Contacte a la administración');
    }

    const isMatch = await bcrypt.compare(loginDto.password, user.password);
    if (!isMatch) {
      throw new Error('La contraseña ingresada es incorrecta');
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        rolId: user.rol.id,
        rolName: user.rol.name,
      },
      env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        rol: user.rol.name,
      },
    };
  }

  async register(registerDto: RegisterDto) {
    this.validatePasswordSecurity(registerDto.password);

    const existing = await UserRepository.findByEmail(registerDto.email);
    if (existing) {
      throw new Error('El correo electrónico ya está registrado');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);
    const rolRepository = AppDataSource.getRepository(Rol);
    const rol = await rolRepository.findOne({ where: { id: registerDto.rolId } });

    if (!rol) {
      throw new Error('El rol especificado no existe');
    }

    const user = UserRepository.create({
      email: registerDto.email,
      password: hashedPassword,
      firstName: registerDto.firstName,
      lastName: registerDto.lastName,
      rol,
    });

    await UserRepository.save(user);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      rol: rol.name,
    };
  }

  validatePasswordSecurity(password: string) {
    if (!password || password.length < 8) {
      throw new Error('La contraseña debe tener al menos 8 caracteres');
    }
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasDigitOrSymbol = /[0-9_!@#$%^&*()\-+=]/.test(password);

    if (!hasUpperCase || !hasLowerCase || !hasDigitOrSymbol) {
      throw new Error(
        'La contraseña debe incluir al menos una letra mayúscula, una letra minúscula y un número o carácter especial (ej. admin_123)'
      );
    }
  }
}
export const authService = new AuthService();
