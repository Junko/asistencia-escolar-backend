const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  console.log('--- 1. Limpiando justificaciones anteriores en asistencias ---');
  // Revertir cualquier 'justificado' en asistencias a 'presente', excepto las de 14, 17 y 18 de agosto
  await conn.query(`
    UPDATE asistencias 
    SET status = 'presente',
        justificationReason = NULL
    WHERE status = 'justificado';
  `);

  console.log('--- 2. Re-estableciendo las justificaciones reales de agosto (14, 17 y 18) ---');
  // Limpiar tabla justificaciones
  await conn.query('DELETE FROM justificaciones;');

  const realisticJustifications = [
    {
      id: 1,
      student_id: 10,
      absenceDate: '2026-08-14',
      status: 'aprobado',
      reason: 'Cita médica odontológica programada',
      channel: 'whatsapp'
    },
    {
      id: 2,
      student_id: 25,
      absenceDate: '2026-08-17',
      status: 'aprobado',
      reason: 'Fiebre y malestar general por virosis',
      channel: 'web'
    },
    {
      id: 3,
      student_id: 40,
      absenceDate: '2026-08-18',
      status: 'aprobado',
      reason: 'Trámite personal familiar documentado',
      channel: 'whatsapp'
    },
    {
      id: 4,
      student_id: 55,
      absenceDate: '2026-08-18',
      status: 'aprobado',
      reason: 'Atención médica pediátrica de urgencia',
      channel: 'web'
    },
    {
      id: 5,
      student_id: 70,
      absenceDate: '2026-08-18',
      status: 'aprobado',
      reason: 'Descanso médico por cuadro respiratorio',
      channel: 'presencial'
    }
  ];

  for (const j of realisticJustifications) {
    await conn.query(
      'INSERT INTO justificaciones (id, student_id, absenceDate, status, reason, channel, documentUrl) VALUES (?, ?, ?, ?, ?, ?, NULL)',
      [j.id, j.student_id, j.absenceDate, j.status, j.reason, j.channel]
    );

    // Sincronizar en asistencias
    await conn.query(
      "UPDATE asistencias SET status = 'justificado', justificationReason = ?, checkInTime = NULL, durationSeconds = 0, sessionDurationSeconds = 0 WHERE student_id = ? AND date = ?",
      [j.reason, j.student_id, j.absenceDate]
    );
  }

  const [totalJust] = await conn.query('SELECT count(*) as c FROM justificaciones');
  console.log('Total justificaciones registradas:', totalJust[0].c);

  const [justByDate] = await conn.query('SELECT absenceDate, count(*) as c FROM justificaciones GROUP BY absenceDate ORDER BY absenceDate');
  console.table(justByDate);

  const [asistenciasByStatus] = await conn.query('SELECT status, count(*) as c FROM asistencias GROUP BY status');
  console.table(asistenciasByStatus);

  await conn.end();
  console.log('--- Proceso completado exitosamente ---');
}

run().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

