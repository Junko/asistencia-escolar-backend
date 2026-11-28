import { StudentRepository } from '../repositories/student.repository';
import { CreateStudentDto } from '../dtos/student.dto';
import { AppDataSource } from '../config/database';
import { Course } from '../entities/Course.entity';
import { User } from '../entities/User.entity';

export class StudentService {
  async getAllStudents() {
    return StudentRepository.find({ relations: ['course', 'parentUser'] });
  }

  async getStudentById(id: number) {
    const student = await StudentRepository.findOne({
      where: { id },
      relations: ['course', 'parentUser', 'attendances'],
    });
    if (!student) {
      throw new Error('Estudiante no encontrado');
    }
    return student;
  }

  async createStudent(dto: CreateStudentDto) {
    const existing = await StudentRepository.findByDni(dto.dni);
    if (existing) {
      throw new Error('El DNI ya se encuentra registrado');
    }

    const courseRepository = AppDataSource.getRepository(Course);
    const course = await courseRepository.findOne({ where: { id: dto.courseId } });
    if (!course) {
      throw new Error('El curso especificado no existe');
    }

    let parentUser: User | undefined = undefined;
    if (dto.parentUserId) {
      const userRepository = AppDataSource.getRepository(User);
      const user = await userRepository.findOne({ where: { id: dto.parentUserId } });
      if (user) {
        parentUser = user;
      }
    }

    const student = StudentRepository.create({
      firstName: dto.firstName,
      lastName: dto.lastName,
      dni: dto.dni,
      guardianName: dto.guardianName,
      guardianPhone: dto.guardianPhone,
      shift: dto.shift || 'mañana',
      course,
      parentUser,
    });

    return StudentRepository.save(student);
  }

  async updateStudent(id: number, dto: any) {
    const student = await StudentRepository.findOne({ where: { id }, relations: ['course', 'parentUser'] });
    if (!student) {
      throw new Error('Estudiante no encontrado');
    }

    if (dto.dni && dto.dni !== student.dni) {
      const existing = await StudentRepository.findByDni(dto.dni);
      if (existing) {
        throw new Error('El DNI ya pertenece a otro estudiante');
      }
      student.dni = dto.dni;
    }

    if (dto.firstName) student.firstName = dto.firstName;
    if (dto.lastName) student.lastName = dto.lastName;
    if (dto.guardianName) student.guardianName = dto.guardianName;
    if (dto.guardianPhone) student.guardianPhone = dto.guardianPhone;
    if (dto.shift) student.shift = dto.shift;

    if (dto.courseId) {
      const courseRepository = AppDataSource.getRepository(Course);
      const course = await courseRepository.findOne({ where: { id: dto.courseId } });
      if (course) {
        student.course = course;
      }
    }

    if (dto.parentUserId !== undefined) {
      if (dto.parentUserId) {
        const userRepository = AppDataSource.getRepository(User);
        const user = await userRepository.findOne({ where: { id: dto.parentUserId } });
        if (user) {
          student.parentUser = user;
        }
      } else {
        student.parentUser = undefined;
      }
    }

    return StudentRepository.save(student);
  }

  async deleteStudent(id: number) {
    const student = await StudentRepository.findOne({ where: { id } });
    if (!student) {
      throw new Error('Estudiante no encontrado');
    }
    await StudentRepository.remove(student);
    return { message: 'Estudiante eliminado exitosamente' };
  }
}
export const studentService = new StudentService();


