import { AppDataSource } from '../config/database';
import { Course } from '../entities/Course.entity';
import { User } from '../entities/User.entity';

export class CourseService {
  async getAllCourses(): Promise<Course[]> {
    const repo = AppDataSource.getRepository(Course);
    return repo.find({ relations: ['teacherUser'], order: { id: 'ASC' } });
  }

  async createCourse(data: { name: string; level: string; teacherUserId?: number | null }): Promise<Course> {
    const repo = AppDataSource.getRepository(Course);
    const userRepo = AppDataSource.getRepository(User);

    let teacherUser: User | null = null;
    if (data.teacherUserId) {
      teacherUser = await userRepo.findOne({ where: { id: data.teacherUserId } });
    }

    const course = repo.create({
      name: data.name,
      level: data.level || 'Secundaria',
      teacherUser: teacherUser || undefined,
    });
    return repo.save(course);
  }

  async updateCourse(id: number, data: { name?: string; level?: string; teacherUserId?: number | null }): Promise<Course> {
    const repo = AppDataSource.getRepository(Course);
    const userRepo = AppDataSource.getRepository(User);

    const course = await repo.findOne({ where: { id }, relations: ['teacherUser'] });
    if (!course) {
      throw new Error('Curso/Aula no encontrado');
    }

    if (data.name !== undefined) course.name = data.name;
    if (data.level !== undefined) course.level = data.level;

    if (data.teacherUserId !== undefined) {
      if (data.teacherUserId === null) {
        course.teacherUser = null;
      } else {
        const teacher = await userRepo.findOne({ where: { id: data.teacherUserId } });
        course.teacherUser = teacher || null;
      }
    }

    return repo.save(course);
  }

  async deleteCourse(id: number): Promise<void> {
    const repo = AppDataSource.getRepository(Course);
    await repo.delete(id);
  }
}

export const courseService = new CourseService();
