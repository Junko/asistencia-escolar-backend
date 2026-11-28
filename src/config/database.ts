import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { env } from './env';
import path from 'path';

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: env.DB_HOST,
  port: env.DB_PORT,
  username: env.DB_USER,
  password: env.DB_PASS,
  database: env.DB_NAME,
  synchronize: false, // Desactivado para usar la estructura definida por database_schema.sql sin colisiones de CREATE TABLE
  logging: false,
  entities: [path.resolve(__dirname, '../entities/**/*.{ts,js}')],
  migrations: [path.resolve(__dirname, '../migrations/**/*.{ts,js}')],
  subscribers: [],
});
