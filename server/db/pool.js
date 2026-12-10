import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

let pool;

export function getPool() {
  if (!pool) {
    if (!config.databaseUrl) {
      throw new Error('DATABASE_URL is required');
    }
    const local =
      config.databaseUrl.includes('localhost') ||
      config.databaseUrl.includes('127.0.0.1') ||
      config.databaseUrl.includes('railway.internal');
    pool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      ssl: local ? false : { rejectUnauthorized: false },
      // CURRENT_DATE, date_trunc y los filtros por fecha usan la hora del comercio, no UTC
      // (si no, el día cambia a las 21 hs de Argentina).
      options: `-c TimeZone=${config.storeTimezone}`,
    });
  }
  return pool;
}

export async function query(text, params) {
  return getPool().query(text, params);
}

export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  } finally {
    client.release();
  }
}
