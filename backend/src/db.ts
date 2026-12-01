import knex, { Knex } from 'knex';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

export function loadRootEnv(): void {
  const roots = [
    process.cwd(),
    path.resolve(process.cwd(), '..'),
    path.resolve(__dirname, '../..'),
    path.resolve(__dirname, '../../..'),
    path.resolve(__dirname, '../../../..'),
  ];
  for (const root of roots) {
    const envLocal = path.join(root, '.env.local');
    const envFile = path.join(root, '.env');
    let loaded = false;
    if (fs.existsSync(envLocal)) {
      dotenv.config({ path: envLocal });
      loaded = true;
    }
    if (fs.existsSync(envFile)) {
      dotenv.config({ path: envFile });
      loaded = true;
    }
    if (loaded) return;
  }
}

loadRootEnv();

let db: Knex;

function shouldUseSsl(connectionString?: string): boolean {
  if (process.env.DATABASE_SSL === 'true') return true;
  if (process.env.DATABASE_SSL === 'false') return false;
  return Boolean(
    connectionString &&
      (connectionString.includes('sslmode=require') || connectionString.includes('.neon.tech'))
  );
}

export function getDb(): Knex {
  if (!db) {
    loadRootEnv();
    const env = process.env.NODE_ENV || 'development';
    const connectionString = env === 'test'
      ? (process.env.DATABASE_URL_TEST || process.env.DATABASE_URL + '_test')
      : process.env.DATABASE_URL;

    const connectionConfig: any = shouldUseSsl(connectionString)
      ? { connectionString, ssl: { rejectUnauthorized: false } }
      : connectionString;

    db = knex({
      client: 'pg',
      connection: connectionConfig,
      pool: {
        min: 0,
        max: 10,
        idleTimeoutMillis: 30000,
        afterCreate: (conn: any, done: (err: any, conn: any) => void) => {
          conn.query("SET TIME ZONE 'UTC'", (err: any) => done(err, conn));
        },
      },
      acquireConnectionTimeout: 15000,
    });
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (db) {
    await db.destroy();
    db = (undefined as any);
  }
}

export async function ensureUTC(dbInstance: Knex): Promise<void> {
  await dbInstance.raw("SET TIME ZONE 'UTC'");
}

export default getDb;
