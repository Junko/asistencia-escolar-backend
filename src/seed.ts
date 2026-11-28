import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function runSeed() {
  const host = process.env.DB_HOST || 'localhost';
  const port = Number(process.env.DB_PORT) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASS || '';
  const database = process.env.DB_NAME || 'sistema_asistencias';

  console.log(`[SEED] Conectando a MySQL (${host}:${port}, base: ${database})...`);

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    multipleStatements: true,
  });

  try {
    let sqlPath = path.resolve(__dirname, '../seed_extended_data.sql');
    if (!fs.existsSync(sqlPath)) {
      sqlPath = path.resolve(__dirname, '../../seed_extended_data.sql');
    }
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('[SEED] Ejecutando script seed_extended_data.sql...');
    await connection.query(sql);
    console.log('[SEED] ¡Datos cargados exitosamente!');
  } catch (error) {
    console.error('[SEED] Error ejecutando la carga de datos:', error);
  } finally {
    await connection.end();
  }
}

runSeed();
