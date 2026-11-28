import { IsEmail, IsNotEmpty, MinLength, IsString, Matches } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'El correo electrónico no es válido' })
  @IsNotEmpty({ message: 'El correo electrónico es requerido' })
  email!: string;

  @IsNotEmpty({ message: 'La contraseña es requerida' })
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
  password!: string;
}

export class RegisterDto {
  @IsEmail({}, { message: 'El correo electrónico no es válido' })
  @IsNotEmpty({ message: 'El correo electrónico es requerido' })
  email!: string;

  @IsNotEmpty({ message: 'La contraseña es requerida' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9_!@#$%^&*()\-+=]).{8,}$/, {
    message: 'La contraseña debe contener al menos una letra mayúscula, una minúscula y un número o carácter especial (ej. admin_123)',
  })
  password!: string;

  @IsNotEmpty({ message: 'El nombre es requerido' })
  @IsString()
  firstName!: string;

  @IsNotEmpty({ message: 'El apellido es requerido' })
  @IsString()
  lastName!: string;

  @IsNotEmpty({ message: 'El ID de rol es requerido' })
  rolId!: number;
}
