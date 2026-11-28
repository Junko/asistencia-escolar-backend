import { IsDateString, IsNotEmpty, IsNumber, IsString, IsOptional } from 'class-validator';

export class RecordAttendanceDto {
  @IsNotEmpty({ message: 'El ID del estudiante es requerido' })
  @IsNumber()
  studentId!: number;

  @IsNotEmpty({ message: 'El estado es requerido' })
  @IsString()
  status!: string; // 'presente', 'ausente', 'tarde', 'justificado'

  @IsNotEmpty({ message: 'La fecha es requerida' })
  @IsDateString({}, { message: 'La fecha debe tener un formato válido (YYYY-MM-DD)' })
  date!: string;

  @IsOptional()
  @IsString()
  shift?: string; // 'mañana', 'tarde'

  @IsOptional()
  @IsString()
  checkInTime?: string; // '07:55:00'

  @IsOptional()
  @IsString()
  justificationReason?: string;

  @IsOptional()
  @IsNumber()
  sessionDurationSeconds?: number; // Segundos desde que inició la sesión de asistencia hasta guardar
}

export class BulkRecordAttendanceDto {
  @IsNotEmpty()
  attendances!: RecordAttendanceDto[];
}
