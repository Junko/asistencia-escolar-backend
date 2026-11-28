const mysql = require('mysql2/promise');
require('dotenv').config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'sistema_asistencias'
  });

  console.log('--- 1. Consultando asistencias que NO son de Agosto 2026 ---');
  const [nonAugust] = await conn.query(`
    SELECT DATE_FORMAT(date, '%Y-%m-%d') as fecha, count(*) as cantidad 
    FROM asistencias 
    WHERE date < '2026-08-01' OR date > '2026-08-31'
    GROUP BY date 
    ORDER BY date
  `);

  console.log('Fechas encontradas fuera de agosto:');
  console.table(nonAugust);

  const totalToDelete = nonAugust.reduce((acc, r) => acc + r.cantidad, 0);
  console.log(`Total de registros a eliminar: ${totalToDelete}`);

  console.log('--- 2. Eliminando registros de asistencia fuera de Agosto 2026 ---');
  const [deleteResult] = await conn.query(`
    DELETE FROM asistencias 
    WHERE date < '2026-08-01' OR date > '2026-08-31'
  `);
  console.log(`Filas eliminadas: ${deleteResult.affectedRows}`);

  console.log('--- 3. Verificando estado final de la tabla asistencias ---');
  const [summary] = await conn.query(`
    SELECT 
      DATE_FORMAT(MIN(date), '%Y-%m-%d') as fecha_minima,
      DATE_FORMAT(MAX(date), '%Y-%m-%d') as fecha_maxima,
      count(*) as total_asistencias,
      count(DISTINCT date) as total_dias
    FROM asistencias
  `);
  console.table(summary);

  const [fechasRestantes] = await conn.query(`
    SELECT DATE_FORMAT(date, '%Y-%m-%d') as fecha, count(*) as cantidad 
    FROM asistencias 
    GROUP BY date 
    ORDER BY date
  `);
  console.log('Fechas restantes en la base de datos (únicamente Agosto 2026):');
  console.table(fechasRestantes);

  await conn.end();
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

