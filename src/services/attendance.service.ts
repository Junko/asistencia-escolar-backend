import { AttendanceRepository } from '../repositories/attendance.repository';
import { StudentRepository } from '../repositories/student.repository';
import { RecordAttendanceDto } from '../dtos/attendance.dto';
import { Attendance } from '../entities/Attendance.entity';
import { scheduleConfigService } from './scheduleConfig.service';

export class AttendanceService {
  async recordAttendance(dto: RecordAttendanceDto): Promise<Attendance> {
    const sId = Number(dto.studentId);
    const student = await StudentRepository.findOne({ where: { id: sId } });
    if (!student) {
      throw new Error(`Estudiante con ID ${dto.studentId} no encontrado en la base de datos`);
    }

    const now = new Date();
    const todayDate = now.toISOString().split('T')[0];
    const currentHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const timeStr = dto.checkInTime || `${currentHHmm}:${String(now.getSeconds()).padStart(2, '0')}`;
    const hour = parseInt(timeStr.split(':')[0], 10);
    const calculatedShift = dto.shift || (hour < 12 ? 'mañana' : 'tarde');

    // 1. Validar que no sea fin de semana (Sábado o Domingo)
    if (dto.date) {
      const parts = dto.date.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        const dow = d.getDay();
        if (dow === 0 || dow === 6) {
          throw new Error(`No se puede registrar asistencia en fin de semana (${dow === 0 ? 'Domingo' : 'Sábado'}). Seleccione un día hábil (Lunes a Viernes).`);
        }
      }

      // 2. Validar que no sea fecha futura
      if (dto.date > todayDate) {
        throw new Error(`No se puede registrar asistencia en fecha futura (${dto.date}). La fecha máxima permitida es hoy (${todayDate}).`);
      }

      // 3. Validar ventana de horario escolar (hora puntual, tardanza y cierre final de falta)
      const allowAdminBypass = Boolean((dto as any).isAdminOverride);

      if (!allowAdminBypass && dto.status !== 'justificado') {
        if (dto.date === todayDate) {
          const config = await scheduleConfigService.getScheduleByShift(calculatedShift);
          const cutoffTime = config?.cutoffTime || (calculatedShift === 'tarde' ? '14:30' : '09:00');
          const entryTime = config?.entryTime || (calculatedShift === 'tarde' ? '13:30' : '08:00');
          const earliestOpen = calculatedShift === 'tarde' ? '12:00' : '06:30';

          if (currentHHmm < earliestOpen) {
            throw new Error(`⏰ Fuera de horario escolar: El Turno ${calculatedShift} inicia a las ${entryTime}. No se permite registrar asistencias antes del horario escolar (Hora actual: ${currentHHmm}).`);
          }

          if (currentHHmm > cutoffTime) {
            throw new Error(`⏰ Fuera de horario escolar: La ventana de asistencia para el Turno ${calculatedShift} cerró a las ${cutoffTime} (Cierre final de falta). No se permiten registrar asistencias fuera de hora (Hora actual: ${currentHHmm}).`);
          }
        } else if (dto.date < todayDate) {
          // En fechas pasadas el horario escolar y cierre final de falta ya concluyeron
          throw new Error(`No se permite registrar asistencias en fechas pasadas (${dto.date}). El horario escolar y cierre final de falta ya concluyeron.`);
        }
      }
    }

    // Buscar si ya existe un registro de asistencia para este estudiante en esta fecha
    let attendance = await AttendanceRepository.findByStudentAndDate(sId, dto.date);

    if (attendance) {
      // Actualizar el estado, turno y motivo
      attendance.status = dto.status;
      attendance.shift = calculatedShift;
      attendance.justificationReason = dto.justificationReason;
      if (dto.sessionDurationSeconds !== undefined) {
        attendance.sessionDurationSeconds = dto.sessionDurationSeconds;
      }

      // REGLA CLAVE: Preservar checkInTime existente si se justifica o ausenta.
      // Solo actualizar checkInTime si viene un checkInTime explícito y no es una justificación que sobreescriba una marcación real previa.
      if (dto.status === 'justificado' || dto.status === 'ausente') {
        // Mantener checkInTime previo si existía (ej: llegó tarde a las 08:14 y luego se justificó)
        // O dejarlo nulo si no hubo ingreso físico
        if (!attendance.checkInTime && dto.status === 'ausente') {
          attendance.checkInTime = undefined;
        }
      } else if (dto.checkInTime) {
        attendance.checkInTime = dto.checkInTime;
      }
    } else {
      // Crear uno nuevo: Si es 'ausente' o 'justificado' sin escaneo previo, no asignar hora de ingreso
      const finalCheckIn = (dto.status === 'ausente' || (dto.status === 'justificado' && !dto.checkInTime))
        ? undefined
        : timeStr;

      attendance = AttendanceRepository.create({
        date: dto.date,
        shift: calculatedShift,
        checkInTime: finalCheckIn,
        status: dto.status,
        justificationReason: dto.justificationReason,
        sessionDurationSeconds: dto.sessionDurationSeconds,
        student,
      });
    }

    const saved = await AttendanceRepository.save(attendance);

    // MOCK: Si el estado es 'ausente', simulamos notificar al chatbot/padre
    if (dto.status === 'ausente') {
      this.notifyGuardianOfAbsence(student.guardianName, student.guardianPhone, student.firstName, dto.date);
    }

    return saved;
  }

  private validateSchoolHours(checkInTime?: string) {
    // Permite cualquier horario en entorno de desarrollo/pruebas para evitar bloqueos
    return true;
  }

  async recordBulkAttendance(dtos: RecordAttendanceDto[]): Promise<Attendance[]> {
    const results: Attendance[] = [];
    for (const dto of dtos) {
      const record = await this.recordAttendance(dto);
      results.push(record);
    }
    return results;
  }

  async getCourseAttendanceReport(courseId: number, date: string): Promise<Attendance[]> {
    return AttendanceRepository.findCourseAttendanceByDate(courseId, date);
  }

  async getStudentAttendanceHistory(studentId: number): Promise<Attendance[]> {
    return AttendanceRepository.find({
      where: { student: { id: studentId } },
      order: { date: 'DESC' },
    });
  }

  async deleteCourseAttendance(courseId: number, date: string): Promise<void> {
    return AttendanceRepository.deleteCourseAttendanceByDate(courseId, date);
  }

  // Simulación de envío de alerta/notificación al padre (Integración chatbot)
  private notifyGuardianOfAbsence(
    guardianName: string,
    guardianPhone: string,
    studentName: string,
    date: string
  ) {
    console.log(
      `[MOCK NOTIFICATION CHATBOT] Enviando mensaje a ${guardianName} (${guardianPhone}): ` +
        `Estimado(a) tutor(a), le informamos que el estudiante ${studentName} registró AUSENCIA en la fecha ${date}.`
    );
  }
}
export const attendanceService = new AttendanceService();
