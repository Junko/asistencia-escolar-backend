import { AttendanceRepository } from '../repositories/attendance.repository';
import { JustificationRepository } from '../repositories/justification.repository';
import { VerificationRepository } from '../repositories/verification.repository';
import { StudentRepository } from '../repositories/student.repository';

export class ReportsService {
  async getDashboardSummary() {
    const totalStudents = await StudentRepository.count();
    const totalAttendances = await AttendanceRepository.count();
    const totalJustifications = await JustificationRepository.count();
    const totalVerifications = await VerificationRepository.count();

    const coincidencesCount = await VerificationRepository.count({ where: { isCoincident: true } });
    const accuracyRate = totalVerifications > 0 
      ? Math.round((coincidencesCount / totalVerifications) * 100) 
      : 100;

    const approvedJustifications = await JustificationRepository.count({ where: { status: 'aprobado' } });
    const justificationRate = totalJustifications > 0
      ? Math.round((approvedJustifications / totalJustifications) * 100)
      : 0;

    // Conteo por estado general de asistencias
    const attendances = await AttendanceRepository.find();
    const statusCounts = {
      presente: attendances.filter(a => a.status === 'presente').length,
      ausente: attendances.filter(a => a.status === 'ausente').length,
      tarde: attendances.filter(a => a.status === 'tarde').length,
      justificado: attendances.filter(a => a.status === 'justificado').length,
    };

    // Cálculo de tiempo promedio de registro en segundos a partir de los datos reales de MySQL
    const recordsWithTime = attendances.filter((a) => a.checkInTime);
    let avgRegistrationTimeSeconds = 0;
    if (recordsWithTime.length > 0) {
      const totalSecs = recordsWithTime.reduce((sum, item) => {
        const parts = item.checkInTime!.split(':').map(Number);
        const secs = (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
        return sum + secs;
      }, 0);
      avgRegistrationTimeSeconds = Math.round(totalSecs / recordsWithTime.length);
    }

    return {
      totalStudents,
      totalAttendances,
      totalJustifications,
      totalVerifications,
      indicators: {
        registrationAccuracy: accuracyRate, // % Registros de asistencia correctos
        justificationRate: justificationRate, // % Justificaciones aprobadas
        avgRegistrationTimeSeconds, // Tiempo de registro promedio real (segundos)
      },
      statusCounts,
    };
  }
}

export const reportsService = new ReportsService();
