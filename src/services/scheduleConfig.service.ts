import { AppDataSource } from '../config/database';

export class ScheduleConfigService {
  private async ensureTableExists(): Promise<void> {
    try {
      await AppDataSource.query(`
        CREATE TABLE IF NOT EXISTS \`CONFIGURACION_HORARIOS\` (
          \`id\` INT AUTO_INCREMENT PRIMARY KEY,
          \`shift\` VARCHAR(20) NOT NULL UNIQUE,
          \`entryTime\` VARCHAR(10) NOT NULL DEFAULT '08:00',
          \`toleranceTime\` VARCHAR(10) NOT NULL DEFAULT '08:30',
          \`period\` VARCHAR(5) DEFAULT 'AM',
          \`updatedAt\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          \`cutoffTime\` VARCHAR(10) NOT NULL DEFAULT '09:00'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      try {
        await AppDataSource.query(`
          ALTER TABLE \`CONFIGURACION_HORARIOS\` ADD \`cutoffTime\` VARCHAR(10) NOT NULL DEFAULT '09:00';
        `);
      } catch (e) {}

      try {
        await AppDataSource.query(`
          ALTER TABLE \`CONFIGURACION_HORARIOS\` ADD \`period\` VARCHAR(5) DEFAULT 'AM';
        `);
      } catch (e) {}

      await AppDataSource.query(`
        INSERT IGNORE INTO \`CONFIGURACION_HORARIOS\` (\`id\`, \`shift\`, \`entryTime\`, \`toleranceTime\`, \`period\`, \`cutoffTime\`) VALUES
        (1, 'mañana', '08:00', '08:30', 'AM', '09:00'),
        (2, 'tarde', '13:30', '14:00', 'PM', '14:30');
      `);
    } catch (e) {
      console.warn('Advertencia al asegurar la tabla CONFIGURACION_HORARIOS:', e);
    }
  }

  private normalizeShift(rawShift: string): string {
    if (!rawShift) return 'mañana';
    const decoded = decodeURIComponent(rawShift).toLowerCase().trim();
    if (decoded.includes('mañ') || decoded.includes('man')) return 'mañana';
    if (decoded.includes('tar')) return 'tarde';
    return decoded;
  }

  async getAllSchedules(): Promise<any[]> {
    await this.ensureTableExists();
    const rows = await AppDataSource.query(
      `SELECT \`id\`, \`shift\`, \`entryTime\`, \`toleranceTime\`, \`period\`, \`cutoffTime\`, \`updatedAt\` FROM \`CONFIGURACION_HORARIOS\` ORDER BY \`id\` ASC`
    );
    console.log('[BACKEND DB REAL QUERY] getAllSchedules() leyó de MySQL:', JSON.stringify(rows));
    return rows;
  }

  async getScheduleByShift(rawShift: string): Promise<any> {
    const shift = this.normalizeShift(rawShift);
    await this.ensureTableExists();
    const rows = await AppDataSource.query(
      `SELECT \`id\`, \`shift\`, \`entryTime\`, \`toleranceTime\`, \`period\`, \`cutoffTime\`, \`updatedAt\` FROM \`CONFIGURACION_HORARIOS\` WHERE LOWER(\`shift\`) = ? OR LOWER(\`shift\`) LIKE ? LIMIT 1`,
      [shift, `${shift.substring(0, 3)}%`]
    );

    console.log(`[BACKEND DB REAL QUERY] getScheduleByShift(${shift}) leyó de MySQL:`, JSON.stringify(rows));

    if (rows && rows.length > 0) {
      return rows[0];
    }

    const isTarde = shift === 'tarde';
    const id = isTarde ? 2 : 1;
    const entryTime = isTarde ? '13:30' : '08:00';
    const toleranceTime = isTarde ? '14:00' : '08:30';
    const cutoffTime = isTarde ? '14:30' : '09:00';
    const period = isTarde ? 'PM' : 'AM';

    await AppDataSource.query(
      `INSERT INTO \`CONFIGURACION_HORARIOS\` (\`id\`, \`shift\`, \`entryTime\`, \`toleranceTime\`, \`period\`, \`cutoffTime\`) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, shift, entryTime, toleranceTime, period, cutoffTime]
    );

    const refreshed = await AppDataSource.query(
      `SELECT \`id\`, \`shift\`, \`entryTime\`, \`toleranceTime\`, \`period\`, \`cutoffTime\`, \`updatedAt\` FROM \`CONFIGURACION_HORARIOS\` WHERE \`id\` = ?`,
      [id]
    );
    return refreshed[0];
  }

  async updateSchedule(
    rawShift: string,
    entryTime: string,
    toleranceTime: string,
    cutoffTime?: string,
    period?: string
  ): Promise<any> {
    const shift = this.normalizeShift(rawShift);
    const isTarde = shift === 'tarde';
    const id = isTarde ? 2 : 1;

    console.log('[BACKEND DB REAL UPDATE] Actualizando en MySQL:', { rawShift, shift, id, entryTime, toleranceTime, cutoffTime, period });

    await this.ensureTableExists();

    await AppDataSource.query(
      `UPDATE \`CONFIGURACION_HORARIOS\`
       SET \`entryTime\` = ?, \`toleranceTime\` = ?, \`cutoffTime\` = COALESCE(?, \`cutoffTime\`), \`period\` = COALESCE(?, \`period\`)
       WHERE \`id\` = ? OR LOWER(\`shift\`) = ? OR LOWER(\`shift\`) LIKE ?`,
      [entryTime, toleranceTime, cutoffTime || null, period || null, id, shift, `${shift.substring(0, 3)}%`]
    );

    const updatedRow = await this.getScheduleByShift(shift);
    console.log('[BACKEND DB REAL UPDATE RESULT] Registro resultante de MySQL:', JSON.stringify(updatedRow));
    return updatedRow;
  }
}

export const scheduleConfigService = new ScheduleConfigService();
