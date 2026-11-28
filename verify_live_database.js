const mysql = require('mysql2/promise');
require('dotenv').config();

async function verify() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  console.log('=== CONEXION CONFIRMADA A MYSQL: ' + process.env.DB_NAME + ' ===\n');

  // 1. Total Justificaciones
  const [totalJust] = await conn.query('SELECT count(*) as total FROM justificaciones');
  console.log('1. TOTAL REGISTROS EN TABLA JUSTIFICACIONES: ' + totalJust[0].total);

  // 2. Justificaciones por fecha
  const [justPorFecha] = await conn.query('SELECT DATE_FORMAT(absenceDate, "%Y-%m-%d") as fecha, count(*) as cantidad, status FROM justificaciones GROUP BY absenceDate, status ORDER BY absenceDate');
  console.log('\n2. DESGLOSE DE JUSTIFICACIONES POR FECHA:');
  console.table(justPorFecha);

  // 3. Asistencias de Agosto 2026
  const [asistAgosto] = await conn.query("SELECT count(*) as total_asistencias_agosto FROM asistencias WHERE date BETWEEN '2026-08-01' AND '2026-08-31'");
  console.log('\n3. TOTAL ASISTENCIAS DE AGOSTO EN BD: ' + asistAgosto[0].total_asistencias_agosto);

  // 4. Fechas de agosto registradas
  const [fechasAgosto] = await conn.query(`
    SELECT 
      DATE_FORMAT(date, "%Y-%m-%d") as fecha,
      count(*) as total_alumnos,
      SUM(CASE WHEN status = 'presente' THEN 1 ELSE 0 END) as presentes,
      SUM(CASE WHEN status = 'justificado' THEN 1 ELSE 0 END) as justificados,
      CONCAT(ROUND((SUM(CASE WHEN status = 'presente' THEN 1 ELSE 0 END) / count(*)) * 100, 1), '%') as tasa_asistencia,
      CONCAT(ROUND((SUM(CASE WHEN status = 'justificado' THEN 1 ELSE 0 END) / count(*)) * 100, 1), '%') as tasa_justificaciones
    FROM asistencias 
    WHERE date BETWEEN '2026-08-01' AND '2026-08-31' 
    GROUP BY date 
    ORDER BY date
  `);
  console.log('\n4. RESUMEN DÍA POR DÍA EN EL MES DE AGOSTO (TABLA ASISTENCIAS):');
  console.table(fechasAgosto);

  // 5. Total de estudiantes
  const [estudiantes] = await conn.query(`
    SELECT 
      count(*) as total_estudiantes,
      SUM(CASE WHEN shift = 'mañana' THEN 1 ELSE 0 END) as turno_manana,
      SUM(CASE WHEN shift = 'tarde' THEN 1 ELSE 0 END) as turno_tarde
    FROM estudiantes
  `);
  console.log('\n5. NÓMINA EN TABLA ESTUDIANTES:');
  console.table(estudiantes);

  // 6. Horarios configurados
  const [horarios] = await conn.query('SELECT id, shift, entryTime, toleranceTime, cutoffTime, period FROM configuracion_horarios');
  console.log('\n6. HORARIOS INSTITUCIONALES (TABLA CONFIGURACION_HORARIOS):');
  console.table(horarios);

  await conn.end();
}

verify().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

