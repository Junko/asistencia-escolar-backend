import { AppDataSource } from '../config/database';
import { Attendance } from '../entities/Attendance.entity';

export const AttendanceRepository = AppDataSource.getRepository(Attendance).extend({
  async findByStudentAndDate(studentId: number, date: string): Promise<Attendance | null> {
    return this.findOne({
      where: {
        student: { id: studentId },
        date: date,
      },
    });
  },

  async findCourseAttendanceByDate(courseId: number, date: string): Promise<Attendance[]> {
    return this.find({
      where: {
        student: { course: { id: courseId } },
        date: date,
      },
      relations: ['student'],
    });
  },

  async deleteCourseAttendanceByDate(courseId: number, date: string): Promise<void> {
    const records = await this.findCourseAttendanceByDate(courseId, date);
    if (records.length > 0) {
      await this.remove(records);
    }
  },
});
