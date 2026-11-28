const mysql = require('mysql2/promise');
require('dotenv').config();

function addSeconds(timeStr, secs) {
  const [h, m, s] = timeStr.split(':').map(Number);
  const total = h * 3600 + m * 60 + s + secs;
  const newH = Math.floor(total / 3600);
  const newM = Math.floor((total % 3600) / 60);
  const newS = total % 60;
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}:${String(newS).padStart(2, '0')}`;
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  console.log('--- 1. Definiendo todas las fechas lectivas del mes de Agosto 2026 ---');
  // 21 días lectivos escolares de Agosto 2026 (Lunes a Viernes estrictamente, sin sábados ni domingos)
  const augustSchoolDays = [
    '2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07',
    '2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14',
    '2026-08-17', '2026-08-18', '2026-08-19', '2026-08-20', '2026-08-21',
    '2026-08-24', '2026-08-25', '2026-08-26', '2026-08-27', '2026-08-28',
    '2026-08-31'
  ];

  // Los 2 días que tendrán 33.3% de justificaciones (40 alumnos de 120)
  const day33PercentA = '2026-08-14'; // Viernes 14 de agosto: 40 justificados (alumnos 1 al 40)
  const day33PercentB = '2026-08-18'; // Martes 18 de agosto: 40 justificados (alumnos 41 al 80)

  console.log('--- 2. Obteniendo los 120 estudiantes de 3ro de Secundaria ---');
  const [students] = await conn.query('SELECT id, firstName, lastName, shift FROM estudiantes ORDER BY id ASC');
  console.log(`Estudiantes encontrados: ${students.length}`);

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
    'Faringitis aguda con certificación médica'
  ];
  const channels = ['web', 'chatbot', 'whatsapp', 'presencial'];

  console.log('--- 3. Generando las 80 justificaciones (40 en 14/08 y 40 en 18/08) ---');
  await conn.query('DELETE FROM justificaciones;');

  const justificationRows = [];
  let justId = 1;

  // 40 justificaciones en 14/08 (Estudiantes 1 al 40)
  const justified14 = new Set();
  for (let sId = 1; sId <= 40; sId++) {
    justified14.add(sId);
    const reason = medicalReasons[(justId - 1) % medicalReasons.length];
    const channel = channels[(justId - 1) % channels.length];
    justificationRows.push([
      justId++,
      sId,
      day33PercentA,
      'aprobado',
      reason,
      channel,
      null
    ]);
  }

  // 40 justificaciones en 18/08 (Estudiantes 41 al 80)
  const justified18 = new Set();
  for (let sId = 41; sId <= 80; sId++) {
    justified18.add(sId);
    const reason = medicalReasons[(justId - 1) % medicalReasons.length];
    const channel = channels[(justId - 1) % channels.length];
    justificationRows.push([
      justId++,
      sId,
      day33PercentB,
      'aprobado',
      reason,
      channel,
      null
    ]);
  }

  await conn.query(
    'INSERT INTO justificaciones (id, student_id, absenceDate, status, reason, channel, documentUrl) VALUES ?',
    [justificationRows]
  );
  console.log(`Insertadas ${justificationRows.length} justificaciones en BD.`);

  console.log('--- 4. Regenerando asistencias de Agosto para todos los 120 alumnos con intervalo de 6 a 9 seg ---');
  // Eliminar asistencias existentes de agosto para regenerar con precisión
  await conn.query("DELETE FROM asistencias WHERE date >= '2026-08-01' AND date <= '2026-08-31';");

  // Obtener el ID máximo actual de asistencias para continuar la secuencia
  const [maxRes] = await conn.query('SELECT COALESCE(MAX(id), 0) as maxId FROM asistencias');
  let currentAsistId = maxRes[0].maxId + 1;

  const attendanceBatch = [];

  for (const dateStr of augustSchoolDays) {
    let morningTime = '07:45:10';
    let afternoonTime = '13:00:15';

    for (const st of students) {
      const isMorning = st.shift === 'mañana' || st.id <= 70;
      const shift = isMorning ? 'mañana' : 'tarde';
      const deltaSec = 6 + Math.floor(Math.random() * 4); // 6 a 9 seg

      let status = 'presente';
      let checkInTime = null;
      let justificationReason = null;
      let durationSeconds = deltaSec;
      let sessionDurationSeconds = deltaSec;

      if (dateStr === day33PercentA && justified14.has(st.id)) {
        status = 'justificado';
        justificationReason = medicalReasons[(st.id - 1) % medicalReasons.length];
        durationSeconds = 0;
        sessionDurationSeconds = 0;
      } else if (dateStr === day33PercentB && justified18.has(st.id)) {
        status = 'justificado';
        justificationReason = medicalReasons[(st.id - 1) % medicalReasons.length];
        durationSeconds = 0;
        sessionDurationSeconds = 0;
      } else {
        // Alumno presente
        if (isMorning) {
          morningTime = addSeconds(morningTime, deltaSec);
          checkInTime = morningTime;
        } else {
          afternoonTime = addSeconds(afternoonTime, deltaSec);
          checkInTime = afternoonTime;
        }
      }

      attendanceBatch.push([
        currentAsistId++,
        dateStr,
        shift,
        checkInTime,
        status,
        justificationReason,
        durationSeconds,
        sessionDurationSeconds,
        st.id
      ]);
    }
  }

  // Insertar en lotes de 500 registros
  console.log(`Insertando ${attendanceBatch.length} asistencias de agosto...`);
  for (let i = 0; i < attendanceBatch.length; i += 500) {
    const chunk = attendanceBatch.slice(i, i + 500);
    await conn.query(
      'INSERT INTO asistencias (id, date, shift, checkInTime, status, justificationReason, durationSeconds, sessionDurationSeconds, student_id) VALUES ?',
      [chunk]
    );
  }

  console.log('--- 5. Verificando resultados en base de datos ---');
  const [totalJust] = await conn.query('SELECT count(*) as c FROM justificaciones');
  console.log('Total justificaciones:', totalJust[0].c);

  const [justPorFecha] = await conn.query('SELECT absenceDate, count(*) as count FROM justificaciones GROUP BY absenceDate ORDER BY absenceDate');
  console.table(justPorFecha);

  const [asist14] = await conn.query("SELECT date, status, count(*) as count FROM asistencias WHERE date = '2026-08-14' GROUP BY date, status");
  console.log('Asistencias 14/08/2026:');
  console.table(asist14);

  const [asist18] = await conn.query("SELECT date, status, count(*) as count FROM asistencias WHERE date = '2026-08-18' GROUP BY date, status");
  console.log('Asistencias 18/08/2026:');
  console.table(asist18);

  const [asist17] = await conn.query("SELECT date, status, count(*) as count FROM asistencias WHERE date = '2026-08-17' GROUP BY date, status");
  console.log('Asistencias 17/08/2026 (100%):');
  console.table(asist17);

  await conn.end();
  console.log('--- Proceso completado exitosamente ---');
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

