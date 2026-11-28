import { AppDataSource } from './config/database';
import app from './app';
import { env } from './config/env';
import { Rol } from './entities/Rol.entity';
import { User } from './entities/User.entity';
import { Course } from './entities/Course.entity';
import { Student } from './entities/Student.entity';
import { Attendance } from './entities/Attendance.entity';
import { Justification } from './entities/Justification.entity';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';

// Service initialization timestamp: 2026-09-27
const PORT = env.PORT || 3000;

// Crear la base de datos de manera automática si no existe y asegurar la columna parent_user_id
const createDatabaseIfNotExists = async () => {
  let connection: any;
  try {
    // Intentar conectar directamente a la base de datos (óptimo para Railway y servicios en la nube)
    connection = await mysql.createConnection({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASS,
      database: env.DB_NAME,
    });
  } catch (initialErr: any) {
    // Si la base no existe aún (común en desarrollo local), conectar a nivel de servidor e intentar crearla
    try {
      connection = await mysql.createConnection({
        host: env.DB_HOST,
        port: env.DB_PORT,
        user: env.DB_USER,
        password: env.DB_PASS,
      });
      await connection.query(`CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\`;`);
      await connection.changeUser({ database: env.DB_NAME });
    } catch (createErr: any) {
      console.warn('[DB] No se pudo crear la base de datos automáticamente:', createErr.message);
      throw initialErr;
    }
  }

  try {

    // Verificar si existe la tabla ESTUDIANTES y la columna parent_user_id
    const [colsEst]: any = await connection.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'ESTUDIANTES' AND COLUMN_NAME = 'parent_user_id';
    `);

    if (colsEst.length === 0) {
      const [tables]: any = await connection.query(`
        SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'ESTUDIANTES';
      `);
      if (tables.length > 0) {
        await connection.query(`
          ALTER TABLE \`ESTUDIANTES\` ADD COLUMN \`parent_user_id\` INT NULL;
        `);
        console.log(`[DB] Columna 'parent_user_id' agregada exitosamente a 'ESTUDIANTES'.`);
      }
    }

    // Verificar si existe la columna shift en ESTUDIANTES
    const [colsShift]: any = await connection.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'ESTUDIANTES' AND COLUMN_NAME = 'shift';
    `);

    if (colsShift.length === 0) {
      const [tables]: any = await connection.query(`
        SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'ESTUDIANTES';
      `);
      if (tables.length > 0) {
        await connection.query(`
          ALTER TABLE \`ESTUDIANTES\` ADD COLUMN \`shift\` VARCHAR(50) DEFAULT 'mañana';
        `);
        console.log(`[DB] Columna 'shift' agregada exitosamente a 'ESTUDIANTES'.`);
      }
    }

    // Verificar si existe la tabla JUSTIFICACIONES y la columna documentUrl
    const [colsJust]: any = await connection.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'JUSTIFICACIONES' AND COLUMN_NAME = 'documentUrl';
    `);

    if (colsJust.length === 0) {
      const [tables]: any = await connection.query(`
        SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'JUSTIFICACIONES';
      `);
      if (tables.length > 0) {
        await connection.query(`
          ALTER TABLE \`JUSTIFICACIONES\` ADD COLUMN \`documentUrl\` TEXT NULL;
        `);
        console.log(`[DB] Columna 'documentUrl' agregada exitosamente a 'JUSTIFICACIONES'.`);
      }
    }

    // Verificar si existe la tabla CURSOS y la columna teacher_user_id
    const [colsCourse]: any = await connection.query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'CURSOS' AND COLUMN_NAME = 'teacher_user_id';
    `);

    if (colsCourse.length === 0) {
      const [tables]: any = await connection.query(`
        SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
        WHERE TABLE_SCHEMA = '${env.DB_NAME}' AND TABLE_NAME = 'CURSOS';
      `);
      if (tables.length > 0) {
        await connection.query(`
          ALTER TABLE \`CURSOS\` ADD COLUMN \`teacher_user_id\` INT NULL;
        `);
        console.log(`[DB] Columna 'teacher_user_id' agregada exitosamente a 'CURSOS'.`);
      }
    }

    await connection.end();
    console.log(`[DB] Base de datos '${env.DB_NAME}' verificada/creada.`);
  } catch (error: any) {
    console.error('[DB] Error al verificar/crear la base de datos:', error.message);
    throw error;
  }
};

// Asegurar la existencia de roles base y un usuario administrador inicial únicamente si la tabla USUARIOS está vacía
const ensureRolesAndAdminExist = async () => {
  const rolRepository = AppDataSource.getRepository(Rol);
  let adminRol = await rolRepository.findOne({ where: { name: 'admin' } });
  let docenteRol = await rolRepository.findOne({ where: { name: 'docente' } });
  let padreRol = await rolRepository.findOne({ where: { name: 'padre' } });

  if (!adminRol || !docenteRol || !padreRol) {
    console.log('[DB] Creando roles base en la base de datos MySQL...');
    adminRol = adminRol || rolRepository.create({ id: 1, name: 'admin' });
    docenteRol = docenteRol || rolRepository.create({ id: 2, name: 'docente' });
    padreRol = padreRol || rolRepository.create({ id: 3, name: 'padre' });
    await rolRepository.save([adminRol, docenteRol, padreRol]);
  }

  const userRepository = AppDataSource.getRepository(User);
  const userCount = await userRepository.count();
  if (userCount === 0) {
    console.log('[DB] Creando cuenta de Administrador inicial (admin01escuela@gmail.com / admin_123)...');
    const hashedPassword = await bcrypt.hash('admin_123', 10);
    const adminUser = userRepository.create({
      email: 'admin01escuela@gmail.com',
      password: hashedPassword,
      firstName: 'Administrador',
      lastName: 'Sistema',
      isActive: true,
      rol: adminRol,
    });
    await userRepository.save(adminUser);
  }
};

createDatabaseIfNotExists()
  .then(() => AppDataSource.initialize())
  .then(async () => {
    console.log('Conexión establecida con la base de datos MySQL mediante TypeORM.');
    await ensureRolesAndAdminExist();
    
    app.listen(PORT, () => {
      console.log(`Servidor backend corriendo en http://localhost:${PORT}`);
    });
  })
  .catch((error: any) => {
    console.error('Error durante el arranque del servidor:', error);
  });