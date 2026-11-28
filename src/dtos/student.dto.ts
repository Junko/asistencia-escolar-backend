import { IsNotEmpty, IsString, IsPhoneNumber, Length, IsOptional, IsNumber } from 'class-validator';

export class CreateStudentDto {
  @IsNotEmpty({ message: 'El nombre es requerido' })
  @IsString()
  firstName!: string;

  @IsNotEmpty({ message: 'El apellido es requerido' })
  @IsString()
  lastName!: string;

  @IsNotEmpty({ message: 'El DNI es requerido' })
  @IsString()
  @Length(8, 12, { message: 'El DNI debe tener entre 8 y 12 caracteres' })
  dni!: string;

  @IsNotEmpty({ message: 'El nombre del tutor es requerido' })
  @IsString()
  guardianName!: string;

  @IsNotEmpty({ message: 'El teléfono del tutor es requerido' })
  @IsString()
  guardianPhone!: string;

  @IsNotEmpty({ message: 'El curso es requerido' })
  courseId!: number;

  @IsOptional()
  @IsNumber({}, { message: 'El ID de usuario padre debe ser numérico' })
  parentUserId?: number;

  @IsOptional()
  @IsString()
  shift?: string;
}

