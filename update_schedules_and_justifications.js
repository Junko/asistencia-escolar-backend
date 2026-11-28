const mysql = require('mysql2/promise');
require('dotenv').config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  console.log('--- 1. Actualizando CONFIGURACION_HORARIOS ---');
  // Eliminar turno noche
  await conn.query("DELETE FROM configuracion_horarios WHERE LOWER(shift) = 'noche'");
  // Ajustar turno mañana
  await conn.query("UPDATE configuracion_horarios SET entryTime = '08:00', toleranceTime = '08:30', cutoffTime = '09:00', period = 'AM' WHERE LOWER(shift) = 'mañana'");
  // Ajustar turno tarde
  await conn.query("UPDATE configuracion_horarios SET entryTime = '13:30', toleranceTime = '14:00', cutoffTime = '14:30', period = 'PM' WHERE LOWER(shift) = 'tarde'");

  const [horarios] = await conn.query('SELECT * FROM configuracion_horarios ORDER BY id ASC');
  console.log('Horarios finales:', horarios);

  console.log('--- 2. Actualizando ASISTENCIAS: eliminando noche y ajustando horarios ---');
  // Cambiar shift 'noche' a 'tarde'
  await conn.query("UPDATE asistencias SET shift = 'tarde' WHERE shift = 'noche'");
  // Reemplazar horas 18:xx por 13:xx y 19:xx por 14:xx
  await conn.query("UPDATE asistencias SET checkInTime = CONCAT('13:', SUBSTRING(checkInTime, 4)) WHERE checkInTime LIKE '18:%'");
  await conn.query("UPDATE asistencias SET checkInTime = CONCAT('14:', SUBSTRING(checkInTime, 4)) WHERE checkInTime LIKE '19:%'");

  // Asegurar que los primeros 70 alumnos (1..70) sean turno mañana y los siguientes 50 (71..120) sean turno tarde
  await conn.query("UPDATE asistencias SET shift = 'mañana' WHERE student_id <= 70");
  await conn.query("UPDATE asistencias SET shift = 'tarde' WHERE student_id > 70");

  // Si algún alumno de mañana tiene hora 13: o 14:, ajustarla a 07: o 08:
  await conn.query("UPDATE asistencias SET checkInTime = CONCAT('07:', SUBSTRING(checkInTime, 4)) WHERE student_id <= 70 AND checkInTime LIKE '13:%'");
  await conn.query("UPDATE asistencias SET checkInTime = CONCAT('08:', SUBSTRING(checkInTime, 4)) WHERE student_id <= 70 AND checkInTime LIKE '14:%'");

  // Si algún alumno de tarde tiene hora 07: o 08:, ajustarla a 13: o 14:
  await conn.query("UPDATE asistencias SET checkInTime = CONCAT('13:', SUBSTRING(checkInTime, 4)) WHERE student_id > 70 AND checkInTime LIKE '07:%'");
  await conn.query("UPDATE asistencias SET checkInTime = CONCAT('14:', SUBSTRING(checkInTime, 4)) WHERE student_id > 70 AND checkInTime LIKE '08:%'");

  console.log('--- 3. Generando 120 JUSTIFICACIONES distribuidas por fecha ---');
  // Limpiar justificaciones existentes
  await conn.query('DELETE FROM justificaciones');

  const medicalReasons = [
    'Cita médica odontológica programada',
    'Fiebre y malestar general por virosis',
    'Trámite personal familiar documentado',
    'Atención médica de urgencia pediátrica',
    'Cita médica oftalmológica',
    'Descanso médico por cuadro respiratorio',
    'Consulta médica general con receta',
    'Tratamiento y reposo médico domiciliario',
    'Cita de control médico especialista',
    'Faringitis aguda con certificación médica',
    'Alergia estacional severa con descanso prescrito',
    'Trámite de renovación de DNI en RENIEC'
  ];

  const channels = ['web', 'chatbot', 'whatsapp'];

  // Fechas y cantidades asignadas
  // Queremos que los días del 14 al 18 de agosto tengan:
  // 14/08: 1 justificado (estudiante 10)
  // 17/08: 1 justificado (estudiante 25)
  // 18/08: 3 justificados (estudiantes 40, 55, 70)
  // Otros días de agosto tengan 0 (la mayoría con 100%), o 1 o 2 o 3.
  const dateDistributions = [
    { date: '2026-08-14', count: 1 }, // 99.2%
    { date: '2026-08-17', count: 1 }, // 99.2%
    { date: '2026-08-18', count: 3 }, // 97.5%
    // Resto distribuidos en fechas escolares
    { date: '2026-08-03', count: 2 },
    { date: '2026-08-05', count: 1 },
    { date: '2026-08-07', count: 3 },
    { date: '2026-08-24', count: 1 },
    { date: '2026-08-26', count: 2 },
    { date: '2026-08-28', count: 1 },
    { date: '2026-09-15', count: 2 },
    { date: '2026-09-17', count: 3 },
    { date: '2026-09-18', count: 1 },
    { date: '2026-10-02', count: 2 },
    { date: '2026-10-06', count: 1 },
    { date: '2026-10-08', count: 3 },
    { date: '2026-10-13', count: 2 },
    { date: '2026-10-14', count: 1 },
    { date: '2026-10-15', count: 2 },
    { date: '2026-10-16', count: 1 },
    { date: '2026-10-26', count: 3 },
    { date: '2026-10-27', count: 1 },
    { date: '2026-10-28', count: 2 },
    { date: '2026-10-29', count: 1 },
    { date: '2026-10-30', count: 3 },
    { date: '2026-11-02', count: 1 },
    { date: '2026-11-03', count: 2 },
    { date: '2026-11-04', count: 1 },
    { date: '2026-11-05', count: 3 },
    { date: '2026-11-06', count: 2 }
  ];

  // Calcular suma asignada hasta ahora
  let assignedCount = dateDistributions.reduce((acc, d) => acc + d.count, 0);
  console.log(`Asignados inicialmente: ${assignedCount} de 120`);

  // Si faltan para llegar a 120, agregamos más fechas escolares de agosto o expandimos
  // Días adicionales con 1 a 3 justificaciones
  const additionalDates = [
    '2026-08-04', '2026-08-06', '2026-08-11', '2026-08-12', '2026-08-19', '2026-08-20', '2026-08-21',
    '2026-08-25', '2026-08-27', '2026-08-31', '2026-09-16', '2026-10-07', '2026-10-09'
  ];

  let addIdx = 0;
  while (assignedCount < 120) {
    const curDate = additionalDates[addIdx % additionalDates.length];
    // Asignar 1, 2 o 3
    const needed = 120 - assignedCount;
    const addAmt = Math.min(needed, (addIdx % 3) + 1);
    dateDistributions.push({ date: curDate, count: addAmt });
    assignedCount += addAmt;
    addIdx++;
  }

  console.log(`Total asignados final: ${assignedCount}`);

  // Ahora creamos exactamente los 120 registros para los 120 estudiantes (IDs 1..120)
  const justificationRows = [];
  let studentId = 1;
  let justId = 1;

  for (const item of dateDistributions) {
    for (let c = 0; c < item.count; c++) {
      if (studentId > 120) break;
      const reason = medicalReasons[(justId - 1) % medicalReasons.length];
      const channel = channels[(justId - 1) % channels.length];

      justificationRows.push([
        justId,
        studentId,
        item.date,
        'aprobado',
        reason,
        channel,
        null
      ]);

      // Sincronizar en ASISTENCIAS para ese student y fecha
      await conn.query(`
        UPDATE asistencias 
        SET status = 'justificado',
            justificationReason = ?,
            checkInTime = NULL,
            sessionDurationSeconds = 0,
            durationSeconds = 0
        WHERE student_id = ? AND date = ?
      `, [reason, studentId, item.date]);

      studentId++;
      justId++;
    }
    if (studentId > 120) break;
  }

  // Insertar las 120 justificaciones
  console.log(`Insertando ${justificationRows.length} justificaciones en la BD...`);
  await conn.query(
    'INSERT INTO justificaciones (id, student_id, absenceDate, status, reason, channel, documentUrl) VALUES ?',
    [justificationRows]
  );

  const [totalJust] = await conn.query('SELECT count(*) as c FROM justificaciones');
  console.log('Total justificaciones en BD:', totalJust[0].c);

  const [justAgosto] = await conn.query("SELECT absenceDate, count(*) as count FROM justificaciones WHERE absenceDate BETWEEN '2026-08-14' AND '2026-08-18' GROUP BY absenceDate");
  console.log('Justificaciones 14 al 18 agosto:', justAgosto);

  await conn.end();
  console.log('--- Proceso completado exitosamente ---');
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

