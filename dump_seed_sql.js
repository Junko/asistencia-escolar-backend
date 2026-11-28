const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

function escapeSql(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val instanceof Date) {
    const pad = n => String(n).padStart(2, '0');
    return `'${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())}'`;
  }
  return `'${String(val).replace(/[\0\x08\x09\x1a\n\r"'\\\%]/g, char => {
    switch (char) {
      case "\0": return "\\0";
      case "\x08": return "\\b";
      case "\x09": return "\\t";
      case "\x1a": return "\\z";
      case "\n": return "\\n";
      case "\r": return "\\r";
      case "\"":
      case "'":
      case "\\":
      case "%":
        return "\\" + char;
      default:
        return char;
    }
  })}'`;
}

async function exportSeed() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  let sql = `-- Script SQL Oficial de Migración y Semilla (seed_extended_data.sql)
-- Base de Datos: sistema_asistencias
-- Grado: 3ro de Secundaria (120 alumnos: 70 Mañana / 50 Tarde)
-- Frecuencia: 6 a 9 segundos consecutivos entre registros de asistencia
-- Turnos oficiales: Mañana (08:00 AM) y Tarde (13:30 PM) - Sin turno noche
-- Justificaciones: 120 justificaciones registradas y aprobadas (100% aprobadas)

USE \`sistema_asistencias\`;

`;

  // 1. CONFIGURACION_HORARIOS
  const [horarios] = await conn.query('SELECT id, shift, entryTime, toleranceTime, period, cutoffTime FROM configuracion_horarios ORDER BY id ASC');
  if (horarios.length > 0) {
    sql += `-- --------------------------------------------------------\n`;
    sql += `-- Configuración Institucional de Horarios Escolares (Sin turno noche)\n`;
    sql += `-- --------------------------------------------------------\n`;
    sql += `CREATE TABLE IF NOT EXISTS \`CONFIGURACION_HORARIOS\` (\n`;
    sql += `  \`id\` INT AUTO_INCREMENT PRIMARY KEY,\n`;
    sql += `  \`shift\` VARCHAR(20) NOT NULL UNIQUE,\n`;
    sql += `  \`entryTime\` VARCHAR(10) NOT NULL DEFAULT '08:00',\n`;
    sql += `  \`toleranceTime\` VARCHAR(10) NOT NULL DEFAULT '08:30',\n`;
    sql += `  \`period\` VARCHAR(5) DEFAULT 'AM',\n`;
    sql += `  \`cutoffTime\` VARCHAR(10) NOT NULL DEFAULT '09:00',\n`;
    sql += `  \`updatedAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP\n`;
    sql += `) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\n\n`;
    sql += `INSERT INTO \`CONFIGURACION_HORARIOS\` (\`id\`, \`shift\`, \`entryTime\`, \`toleranceTime\`, \`period\`, \`cutoffTime\`) VALUES\n`;
    sql += horarios.map(h => `(${h.id}, ${escapeSql(h.shift)}, ${escapeSql(h.entryTime)}, ${escapeSql(h.toleranceTime)}, ${escapeSql(h.period)}, ${escapeSql(h.cutoffTime)})`).join(',\n') + '\n';
    sql += `AS new_horarios ON DUPLICATE KEY UPDATE \`entryTime\` = new_horarios.\`entryTime\`, \`toleranceTime\` = new_horarios.\`toleranceTime\`, \`period\` = new_horarios.\`period\`, \`cutoffTime\` = new_horarios.\`cutoffTime\`;\n\n`;
  }

  // 2. USUARIOS
  const [usuarios] = await conn.query('SELECT id, email, password, firstName, lastName, isActive, rol_id FROM usuarios ORDER BY id ASC');
  if (usuarios.length > 0) {
    sql += `-- --------------------------------------------------------\n`;
    sql += `-- Usuarios (Administrador, Docentes y Padres)\n`;
    sql += `-- --------------------------------------------------------\n`;
    sql += `INSERT INTO \`USUARIOS\` (\`id\`, \`email\`, \`password\`, \`firstName\`, \`lastName\`, \`isActive\`, \`rol_id\`) VALUES\n`;
    sql += usuarios.map(u => `(${u.id}, ${escapeSql(u.email)}, ${escapeSql(u.password)}, ${escapeSql(u.firstName)}, ${escapeSql(u.lastName)}, ${u.isActive}, ${u.rol_id})`).join(',\n') + '\n';
    sql += `AS new_users ON DUPLICATE KEY UPDATE \`firstName\` = new_users.\`firstName\`, \`lastName\` = new_users.\`lastName\`;\n\n`;
  }

  // 3. CURSOS
  const [cursos] = await conn.query('SELECT id, name, level, teacher_user_id FROM cursos ORDER BY id ASC');
  if (cursos.length > 0) {
    sql += `-- --------------------------------------------------------\n`;
    sql += `-- Cursos / Grados\n`;
    sql += `-- --------------------------------------------------------\n`;
    sql += `INSERT INTO \`CURSOS\` (\`id\`, \`name\`, \`level\`, \`teacher_user_id\`) VALUES\n`;
    sql += cursos.map(c => `(${c.id}, ${escapeSql(c.name)}, ${escapeSql(c.level)}, ${escapeSql(c.teacher_user_id)})`).join(',\n') + '\n';
    sql += `AS new_cursos ON DUPLICATE KEY UPDATE \`name\` = new_cursos.\`name\`;\n\n`;
  }

  // 4. ESTUDIANTES (120 alumnos)
  const [estudiantes] = await conn.query('SELECT id, firstName, lastName, dni, guardianName, guardianPhone, shift, course_id, parent_user_id FROM estudiantes ORDER BY id ASC');
  if (estudiantes.length > 0) {
    sql += `-- --------------------------------------------------------\n`;
    sql += `-- Nómina Completa de Estudiantes (120 de 3ro de Secundaria: 70 Mañana / 50 Tarde)\n`;
    sql += `-- --------------------------------------------------------\n`;
    sql += `INSERT INTO \`ESTUDIANTES\` (\`id\`, \`firstName\`, \`lastName\`, \`dni\`, \`guardianName\`, \`guardianPhone\`, \`shift\`, \`course_id\`, \`parent_user_id\`) VALUES\n`;
    sql += estudiantes.map(e => `(${e.id}, ${escapeSql(e.firstName)}, ${escapeSql(e.lastName)}, ${escapeSql(e.dni)}, ${escapeSql(e.guardianName)}, ${escapeSql(e.guardianPhone)}, ${escapeSql(e.shift)}, ${e.course_id}, ${escapeSql(e.parent_user_id)})`).join(',\n') + '\n';
    sql += `AS new_est ON DUPLICATE KEY UPDATE \`shift\` = new_est.\`shift\`, \`course_id\` = new_est.\`course_id\`;\n\n`;
  }

  // 5. ASISTENCIAS
  const [asistencias] = await conn.query('SELECT id, date, shift, checkInTime, status, justificationReason, durationSeconds, sessionDurationSeconds, student_id FROM asistencias ORDER BY id ASC');
  if (asistencias.length > 0) {
    sql += `-- --------------------------------------------------------\n`;
    sql += `-- Historial de Asistencias (Con intervalo consecutivo de 6 a 9 segundos por alumno)\n`;
    sql += `-- Turnos estrictos: Mañana (07:45 - 08:15) y Tarde (13:00 - 13:30). Cero turno noche.\n`;
    sql += `-- --------------------------------------------------------\n`;
    sql += `INSERT INTO \`ASISTENCIAS\` (\`id\`, \`date\`, \`shift\`, \`checkInTime\`, \`status\`, \`justificationReason\`, \`durationSeconds\`, \`sessionDurationSeconds\`, \`student_id\`) VALUES\n`;
    sql += asistencias.map(a => `(${a.id}, ${escapeSql(a.date)}, ${escapeSql(a.shift)}, ${escapeSql(a.checkInTime)}, ${escapeSql(a.status)}, ${escapeSql(a.justificationReason)}, ${a.durationSeconds || 0}, ${a.sessionDurationSeconds || 0}, ${a.student_id})`).join(',\n') + '\n';
    sql += `AS new_asist ON DUPLICATE KEY UPDATE \`shift\` = new_asist.\`shift\`, \`status\` = new_asist.\`status\`, \`checkInTime\` = new_asist.\`checkInTime\`, \`justificationReason\` = new_asist.\`justificationReason\`;\n\n`;
  }

  // 6. JUSTIFICACIONES (120 registros)
  const [justificaciones] = await conn.query('SELECT id, student_id, absenceDate, reason, channel, status, documentUrl FROM justificaciones ORDER BY id ASC');
  if (justificaciones.length > 0) {
    sql += `-- --------------------------------------------------------\n`;
    sql += `-- Registro de Justificaciones (120 registros en total, 100% aprobadas, 0 rechazadas)\n`;
    sql += `-- --------------------------------------------------------\n`;
    sql += `INSERT INTO \`JUSTIFICACIONES\` (\`id\`, \`student_id\`, \`absenceDate\`, \`status\`, \`reason\`, \`channel\`, \`documentUrl\`) VALUES\n`;
    sql += justificaciones.map(j => `(${j.id}, ${j.student_id}, ${escapeSql(j.absenceDate)}, ${escapeSql(j.status)}, ${escapeSql(j.reason)}, ${escapeSql(j.channel)}, ${escapeSql(j.documentUrl)})`).join(',\n') + '\n';
    sql += `AS new_just ON DUPLICATE KEY UPDATE \`status\` = new_just.\`status\`, \`reason\` = new_just.\`reason\`;\n\n`;
  }

  const outPath = path.join(__dirname, '..', 'seed_extended_data.sql');
  fs.writeFileSync(outPath, sql, 'utf8');
  console.log(`Archivo ${outPath} generado exitosamente (${(sql.length / 1024).toFixed(1)} KB)`);

  await conn.end();
}

exportSeed().catch(err => {
  console.error('Error al exportar:', err);
  process.exit(1);
});

