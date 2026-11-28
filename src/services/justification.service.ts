import { JustificationRepository } from '../repositories/justification.repository';
import { StudentRepository } from '../repositories/student.repository';
import { AttendanceRepository } from '../repositories/attendance.repository';
import { Justification } from '../entities/Justification.entity';

export class JustificationService {
  async getAllJustifications(): Promise<Justification[]> {
    return JustificationRepository.find({
      relations: ['student', 'student.course'],
      order: { registeredAt: 'DESC' },
    });
  }

  async createJustification(
    studentId: number,
    absenceDate: string,
    reason: string,
    channel: string = 'web',
    documentUrl?: string,
    status: string = 'pendiente'
  ): Promise<Justification> {
    const student = await StudentRepository.findOne({ where: { id: studentId } });
    if (!student) {
      throw new Error('Estudiante no encontrado');
    }

    // Buscar si ya existe una justificación para ese estudiante y fecha
    let justification = await JustificationRepository.findOne({
      where: {
        student: { id: studentId },
        absenceDate: absenceDate
      },
      relations: ['student']
    });

    if (justification) {
      // Si ya existía:
      // 1. Si estaba rechazada, el padre subsana con nuevo motivo/evidencia y vuelve a estar 'pendiente'
      // 2. Si estaba pendiente, se actualiza el motivo o se agrega el documento faltante (sin duplicar)
      justification.reason = reason;
      if (documentUrl) {
        justification.documentUrl = documentUrl;
      }
      justification.channel = channel;
      justification.status = status || 'pendiente';
      justification.registeredAt = new Date();

      const updated = await JustificationRepository.save(justification);
      if (status === 'aprobado') {
        await this.updateJustificationStatus(updated.id, 'aprobado');
      }
      return updated;
    }

    justification = JustificationRepository.create({
      student,
      absenceDate,
      reason,
      channel,
      documentUrl,
      status: status || 'pendiente',
    });

    const saved = await JustificationRepository.save(justification);
    if (status === 'aprobado') {
      await this.updateJustificationStatus(saved.id, 'aprobado');
    }
    return saved;
  }

  async updateJustification(id: number, data: any): Promise<Justification> {
    const justification = await JustificationRepository.findOne({
      where: { id },
      relations: ['student'],
    });

    if (!justification) {
      throw new Error('Justificación no encontrada');
    }

    if (data.reason !== undefined) justification.reason = data.reason;
    if (data.absenceDate !== undefined) justification.absenceDate = data.absenceDate;
    if (data.documentUrl !== undefined) justification.documentUrl = data.documentUrl;
    if (data.status !== undefined) {
      justification.status = data.status;
      await this.updateJustificationStatus(id, data.status);
    }

    return JustificationRepository.save(justification);
  }

  async updateJustificationStatus(id: number, status: string): Promise<Justification> {
    const justification = await JustificationRepository.findOne({
      where: { id },
      relations: ['student'],
    });

    if (!justification) {
      throw new Error('Justificación no encontrada');
    }

    justification.status = status;
    const saved = await JustificationRepository.save(justification);

    // Si la justificación es aprobada, actualizar/crear el registro de asistencia a 'justificado'
    if (status === 'aprobado' && justification.student) {
      let attendance = await AttendanceRepository.findByStudentAndDate(
        justification.student.id,
        justification.absenceDate
      );

      if (attendance) {
        attendance.status = 'justificado';
        attendance.justificationReason = justification.reason;
        // Preservar attendance.checkInTime original si ya tenía marcación (ej. llegó tarde a las 08:14)
        await AttendanceRepository.save(attendance);
      } else {
        const newAttendance = AttendanceRepository.create({
          student: justification.student,
          date: justification.absenceDate,
          status: 'justificado',
          justificationReason: justification.reason,
          checkInTime: undefined, // Sin marcación física de ingreso
        });
        await AttendanceRepository.save(newAttendance);
      }
    }

    return saved;
  }
}

export const justificationService = new JustificationService();

