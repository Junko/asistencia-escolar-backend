import { VerificationRepository } from '../repositories/verification.repository';
import { AttendanceRepository } from '../repositories/attendance.repository';
import { Verification } from '../entities/Verification.entity';

export class VerificationService {
  async getVerificationsByDate(date: string): Promise<any[]> {
    const attendances = await AttendanceRepository.find({
      where: { date },
      relations: ['student', 'student.course'],
    });

    const verifications = await VerificationRepository.find({
      relations: ['attendance', 'attendance.student', 'attendance.student.course'],
    });

    // Map attendances with existing verification info
    return attendances.map((att) => {
      const ver = verifications.find((v) => v.attendance && v.attendance.id === att.id);
      return {
        attendanceId: att.id,
        date: att.date,
        studentId: att.student.id,
        studentName: `${att.student.firstName} ${att.student.lastName}`,
        courseName: att.student.course?.name || 'Sin Aula',
        reportedStatus: att.status,
        verificationId: ver?.id || null,
        isCoincident: ver ? ver.isCoincident : true,
        observation: ver?.observation || '',
        verified: !!ver,
      };
    });
  }

  async recordVerification(attendanceId: number, isCoincident: boolean, observation?: string): Promise<Verification> {
    const attendance = await AttendanceRepository.findOne({ where: { id: attendanceId } });
    if (!attendance) {
      throw new Error('Registro de asistencia no encontrado');
    }

    let verification = await VerificationRepository.findOne({
      where: { attendance: { id: attendanceId } },
    });

    if (verification) {
      verification.isCoincident = isCoincident;
      verification.observation = observation;
    } else {
      verification = VerificationRepository.create({
        attendance,
        isCoincident,
        observation,
      });
    }

    return VerificationRepository.save(verification);
  }
}

export const verificationService = new VerificationService();
