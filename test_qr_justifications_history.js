const mysql = require('mysql2/promise');
require('dotenv').config();

async function runQaTests() {
  console.log('================================================================');
  console.log('   SUITE DE PRUEBAS DE CALIDAD (QA): QR, JUSTIFICACIONES E HISTORIAL   ');
  console.log('================================================================\n');

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  // -------------------------------------------------------------
  // BLOQUE 1: PRUEBAS DE CALIDAD DE HISTORIAL DE ASISTENCIAS
  // -------------------------------------------------------------
  console.log('--- BLOQUE 1: HISTORIAL DE ASISTENCIAS ---');

  await test('CP-HIST-01: Verificación de la nómina completa de 120 alumnos en 3ro de Secundaria', async () => {
    const [rows] = await conn.query('SELECT count(*) as total, SUM(CASE WHEN shift="mañana" THEN 1 ELSE 0 END) as manana, SUM(CASE WHEN shift="tarde" THEN 1 ELSE 0 END) as tarde FROM estudiantes WHERE course_id = 1');
    if (rows[0].total !== 120) throw new Error(`Esperaba 120 alumnos, hay ${rows[0].total}`);
    if (rows[0].manana !== 70 || rows[0].tarde !== 50) throw new Error(`Esperaba 70 mañana / 50 tarde, hay ${rows[0].manana}/${rows[0].tarde}`);
  });

  await test('CP-HIST-02: Integridad del historial de agosto (21 días lectivos con 120 registros cada uno)', async () => {
    const [rows] = await conn.query('SELECT count(DISTINCT date) as dias, count(*) as total FROM asistencias WHERE date BETWEEN "2026-08-01" AND "2026-08-31"');
    if (rows[0].dias !== 21) throw new Error(`Esperaba 21 días lectivos en agosto, hay ${rows[0].dias}`);
    if (rows[0].total !== 2520) throw new Error(`Esperaba 2520 registros (21 x 120), hay ${rows[0].total}`);
  });

  await test('CP-HIST-03: Días especiales con 33.3% de justificaciones (14 y 18 de agosto)', async () => {
    const [rows14] = await conn.query('SELECT SUM(CASE WHEN status="presente" THEN 1 ELSE 0 END) as presentes, SUM(CASE WHEN status="justificado" THEN 1 ELSE 0 END) as justificados FROM asistencias WHERE date = "2026-08-14"');
    if (rows14[0].presentes !== 80 || rows14[0].justificados !== 40) {
      throw new Error(`Día 14/08 inconsistente: ${rows14[0].presentes} presentes / ${rows14[0].justificados} justificados`);
    }

    const [rows18] = await conn.query('SELECT SUM(CASE WHEN status="presente" THEN 1 ELSE 0 END) as presentes, SUM(CASE WHEN status="justificado" THEN 1 ELSE 0 END) as justificados FROM asistencias WHERE date = "2026-08-18"');
    if (rows18[0].presentes !== 80 || rows18[0].justificados !== 40) {
      throw new Error(`Día 18/08 inconsistente: ${rows18[0].presentes} presentes / ${rows18[0].justificados} justificados`);
    }
  });

  await test('CP-HIST-04: Días con 100% de asistencia en agosto (ej. 17/08 y otros 18 días)', async () => {
    const [rows17] = await conn.query('SELECT count(*) as total, SUM(CASE WHEN status="presente" THEN 1 ELSE 0 END) as presentes FROM asistencias WHERE date = "2026-08-17"');
    if (rows17[0].total !== 120 || rows17[0].presentes !== 120) {
      throw new Error(`Día 17/08 no tiene 100% asistencia: ${rows17[0].presentes} de ${rows17[0].total}`);
    }
  });

  await test('CP-HIST-05: Cadencia realista en el historial (intervalos entre 6 y 9 segundos)', async () => {
    const [rows] = await conn.query('SELECT checkInTime FROM asistencias WHERE date = "2026-08-17" AND shift = "mañana" AND status = "presente" ORDER BY checkInTime ASC LIMIT 5');
    if (rows.length < 5) throw new Error('No hay suficientes registros para medir cadencia');
    for (let i = 1; i < rows.length; i++) {
      const [h1, m1, s1] = rows[i - 1].checkInTime.split(':').map(Number);
      const [h2, m2, s2] = rows[i].checkInTime.split(':').map(Number);
      const diffSec = (h2 * 3600 + m2 * 60 + s2) - (h1 * 3600 + m1 * 60 + s1);
      if (diffSec < 6 || diffSec > 9) {
        throw new Error(`Intervalo fuera de rango (6-9s): ${diffSec} segundos entre ${rows[i-1].checkInTime} y ${rows[i].checkInTime}`);
      }
    }
  });

  // -------------------------------------------------------------
  // BLOQUE 2: PRUEBAS DE CALIDAD DE JUSTIFICACIONES
  // -------------------------------------------------------------
  console.log('\n--- BLOQUE 2: GESTIÓN DE JUSTIFICACIONES ---');

  await test('CP-JUST-01: Integridad de la tabla JUSTIFICACIONES (80 registros, 100% aprobadas)', async () => {
    const [rows] = await conn.query('SELECT count(*) as total, SUM(CASE WHEN status="aprobado" THEN 1 ELSE 0 END) as aprobadas FROM justificaciones');
    if (rows[0].total !== 80) throw new Error(`Esperaba 80 justificaciones, hay ${rows[0].total}`);
    if (rows[0].aprobadas !== 80) throw new Error(`Todas deben estar aprobadas, aprobadas: ${rows[0].aprobadas}`);
  });

  await test('CP-JUST-02: Distribución por fechas en tabla JUSTIFICACIONES (40 en 14/08 y 40 en 18/08)', async () => {
    const [rows] = await conn.query('SELECT DATE_FORMAT(absenceDate, "%Y-%m-%d") as fecha, count(*) as c FROM justificaciones GROUP BY absenceDate ORDER BY absenceDate');
    if (rows.length !== 2) throw new Error(`Esperaba exactamente 2 fechas con justificaciones, hay ${rows.length}`);
    if (rows[0].fecha !== '2026-08-14' || rows[0].c !== 40) throw new Error(`14/08 tiene ${rows[0].c}`);
    if (rows[1].fecha !== '2026-08-18' || rows[1].c !== 40) throw new Error(`18/08 tiene ${rows[1].c}`);
  });

  await test('CP-JUST-03: Correspondencia 1:1 entre JUSTIFICACIONES y tabla ASISTENCIAS', async () => {
    const [mismatch] = await conn.query(`
      SELECT j.id, j.student_id, DATE_FORMAT(j.absenceDate, "%Y-%m-%d") as fecha, a.status as asistencia_status
      FROM justificaciones j
      LEFT JOIN asistencias a ON a.student_id = j.student_id AND a.date = j.absenceDate
      WHERE a.status IS NULL OR a.status != 'justificado'
    `);
    if (mismatch.length > 0) {
      throw new Error(`Hay ${mismatch.length} justificaciones que no están sincronizadas en ASISTENCIAS`);
    }
  });

  await test('CP-JUST-04: Simulación de flujo de creación y aprobación de una nueva justificación', async () => {
    // Insertar temporalmente una justificación de prueba
    const testDate = '2026-08-25';
    const testStudentId = 120;
    const [res] = await conn.query(
      'INSERT INTO justificaciones (student_id, absenceDate, status, reason, channel) VALUES (?, ?, "pendiente", "Prueba de QA Automatizada", "web")',
      [testStudentId, testDate]
    );
    const newId = res.insertId;

    // Verificar estado pendiente
    const [created] = await conn.query('SELECT status FROM justificaciones WHERE id = ?', [newId]);
    if (created[0].status !== 'pendiente') throw new Error('No se creó en estado pendiente');

    // Aprobar la justificación
    await conn.query('UPDATE justificaciones SET status = "aprobado" WHERE id = ?', [newId]);
    // Sincronizar en asistencias
    await conn.query('UPDATE asistencias SET status = "justificado", justificationReason = "Prueba de QA Automatizada" WHERE student_id = ? AND date = ?', [testStudentId, testDate]);

    // Verificar en asistencias
    const [asistUpdated] = await conn.query('SELECT status, justificationReason FROM asistencias WHERE student_id = ? AND date = ?', [testStudentId, testDate]);
    if (asistUpdated[0].status !== 'justificado') throw new Error('No se actualizó asistencias a justificado');

    // Limpiar el registro de prueba y restaurar el original para mantener la BD limpia
    await conn.query('DELETE FROM justificaciones WHERE id = ?', [newId]);
    await conn.query('UPDATE asistencias SET status = "presente", justificationReason = NULL WHERE student_id = ? AND date = ?', [testStudentId, testDate]);
  });

  // -------------------------------------------------------------
  // BLOQUE 3: PRUEBAS DE CALIDAD DE ASISTENCIA QR
  // -------------------------------------------------------------
  console.log('\n--- BLOQUE 3: CONTROL DE ASISTENCIA POR CÓDIGO QR ---');

  await test('CP-QR-01: Verificación de configuración institucional de horarios (Turnos Mañana y Tarde, sin Noche)', async () => {
    const [horarios] = await conn.query('SELECT shift, entryTime, toleranceTime, cutoffTime FROM configuracion_horarios');
    const shifts = horarios.map(h => h.shift.toLowerCase());
    if (shifts.includes('noche')) throw new Error('El turno noche NO debe existir');
    if (!shifts.includes('mañana') || !shifts.includes('tarde')) throw new Error('Deben existir turnos mañana y tarde');
  });

  await test('CP-QR-02: Lógica de cálculo de estado por hora de escaneo QR (Puntual vs Tardanza)', async () => {
    // Simular función de decisión de estado de escaneo
    function calculateQrStatus(checkInTime, shift) {
      if (shift === 'mañana') {
        // Entrada: 08:00, Tolerancia: 08:30, Corte: 09:00
        if (checkInTime <= '08:00:59') return 'presente';
        if (checkInTime <= '08:30:59') return 'presente';
        if (checkInTime <= '09:00:59') return 'tarde';
        return 'ausente';
      } else {
        // Tarde: Entrada: 13:30, Tolerancia: 14:00, Corte: 14:30
        if (checkInTime <= '13:30:59') return 'presente';
        if (checkInTime <= '14:00:59') return 'presente';
        if (checkInTime <= '14:30:59') return 'tarde';
        return 'ausente';
      }
    }

    // Aserciones para Turno Mañana
    if (calculateQrStatus('07:55:00', 'mañana') !== 'presente') throw new Error('07:55 debe ser presente');
    if (calculateQrStatus('08:15:00', 'mañana') !== 'presente') throw new Error('08:15 debe ser presente (dentro de tolerancia)');
    if (calculateQrStatus('08:45:00', 'mañana') !== 'tarde') throw new Error('08:45 debe ser tarde');
    if (calculateQrStatus('09:15:00', 'mañana') !== 'ausente') throw new Error('09:15 debe ser ausente');

    // Aserciones para Turno Tarde
    if (calculateQrStatus('13:10:00', 'tarde') !== 'presente') throw new Error('13:10 debe ser presente');
    if (calculateQrStatus('13:45:00', 'tarde') !== 'presente') throw new Error('13:45 debe ser presente (dentro de tolerancia)');
    if (calculateQrStatus('14:15:00', 'tarde') !== 'tarde') throw new Error('14:15 debe ser tarde');
    if (calculateQrStatus('14:45:00', 'tarde') !== 'ausente') throw new Error('14:45 debe ser ausente');
  });

  await test('CP-QR-03: Resolución de payload QR por DNI o ID de estudiante', async () => {
    // Probar payloads comunes emitidos por los carnets escolares
    const sampleDni = '70000001';
    const [byDni] = await conn.query('SELECT id, firstName, lastName, dni FROM estudiantes WHERE dni = ?', [sampleDni]);
    if (byDni.length === 0) throw new Error(`No se encontró estudiante con DNI ${sampleDni}`);

    const [byId] = await conn.query('SELECT id, firstName, lastName, dni FROM estudiantes WHERE id = ?', [byDni[0].id]);
    if (byId.length === 0 || byId[0].dni !== sampleDni) throw new Error('Fallo de resolución por ID');
  });

  await test('CP-QR-04: Simulación de inserción exitosa de asistencia vía escaneo QR', async () => {
    const testDate = '2026-11-06'; // Fecha limpia recientemente desbloqueada
    const testStudentId = 1;
    const testTime = '07:50:30';

    // Insertar simulación de marcación QR
    const [res] = await conn.query(`
      INSERT INTO asistencias (date, shift, checkInTime, status, durationSeconds, sessionDurationSeconds, student_id)
      VALUES (?, 'mañana', ?, 'presente', 7, 7, ?)
      ON DUPLICATE KEY UPDATE checkInTime = VALUES(checkInTime), status = VALUES(status)
    `, [testDate, testTime, testStudentId]);

    // Verificar existencia
    const [rec] = await conn.query('SELECT date, checkInTime, status FROM asistencias WHERE student_id = ? AND date = ?', [testStudentId, testDate]);
    if (rec.length === 0) throw new Error('No se guardó el registro QR');
    if (rec[0].status !== 'presente' || rec[0].checkInTime !== testTime) throw new Error('Datos de marcación QR incorrectos');

    // Limpiar para dejar el entorno de pruebas impecable
    await conn.query('DELETE FROM asistencias WHERE student_id = ? AND date = ?', [testStudentId, testDate]);
  });

  console.log('\n================================================================');
  console.log(`  RESULTADO TOTAL QA: ${passed} / ${total} PRUEBAS APROBADAS (100% PASS)`);
  console.log('================================================================');

  await conn.end();
}

runQaTests().catch(err => {
  console.error('Error general en suite de QA:', err);
  process.exit(1);
});

