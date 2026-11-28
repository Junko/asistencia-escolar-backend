import dotenv from 'dotenv';
import path from 'path';

// Cargar variables de entorno desde el archivo .env si existe
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const env = {
  PORT: parseInt(process.env.PORT || '3000', 10),
  DB_HOST: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
  DB_PORT: parseInt(process.env.DB_PORT || process.env.MYSQLPORT || '3306', 10),
  DB_USER: process.env.DB_USER || process.env.MYSQLUSER || 'root',
  DB_PASS: process.env.DB_PASS || process.env.MYSQLPASSWORD || '',
  DB_NAME: process.env.DB_NAME || process.env.MYSQLDATABASE || 'chatbot_asistencias',
  JWT_SECRET: process.env.JWT_SECRET || 'supersecrettokenkeyforattendanceapp',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:4200',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
};

// Validación de variables críticas
if (env.JWT_SECRET === 'supersecrettokenkeyforattendanceapp') {
  console.warn('WARN: JWT_SECRET está utilizando el valor por defecto. Cambiar en producción.');
}

/* ejemplo del otro sistema
import dotenv from 'dotenv';

dotenv.config();

const required = [
    'PORT',
    'NODE_ENV',
    'DB_HOST',
    'DB_PORT',
    'DB_USERNAME',
    'DB_NAME',
    'JWT_SECRET',
    // SMTP básico para envío de correos
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASS',
];

for (const key of required) {
    if (!process.env[key]) {
        throw new Error(`❌ Falta la variable de entorno: ${key}`);
    }
}

export const env = {
    PORT: Number(process.env.PORT),
    NODE_ENV: process.env.NODE_ENV as 'development' | 'production' | 'test',

    DB_HOST: process.env.DB_HOST!,
    DB_PORT: Number(process.env.DB_PORT),
    DB_USERNAME: process.env.DB_USERNAME!,
    DB_PASSWORD: process.env.DB_PASSWORD || '',
    DB_NAME: process.env.DB_NAME!,

    JWT_SECRET: process.env.JWT_SECRET!,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',

    SMTP_HOST: process.env.SMTP_HOST!,
    SMTP_PORT: Number(process.env.SMTP_PORT),
    SMTP_SECURE: process.env.SMTP_SECURE === 'true',
    SMTP_USER: process.env.SMTP_USER!,
    SMTP_PASS: process.env.SMTP_PASS!,
    SMTP_FROM: process.env.SMTP_FROM || process.env.SMTP_USER!,

    CORS_ORIGIN: process.env.CORS_ORIGIN || '*',

    LOG_LEVEL: process.env.LOG_LEVEL || 'dev',
};

*/