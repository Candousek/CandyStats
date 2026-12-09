import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { createLogger } from '@candystats/shared';
import type { SqliteDatabaseClient } from './client.js';

const logger = createLogger('db:migrate');
const srcDir = path.dirname(fileURLToPath(import.meta.url));
const defaultMigrationsFolder = path.resolve(srcDir, '../drizzle/sqlite');

export function applySqliteMigrations(
  client: SqliteDatabaseClient,
  migrationsFolder: string = defaultMigrationsFolder,
): void {
  migrate(client.db, { migrationsFolder });
  logger.debug('Applied SQLite migrations', { migrationsFolder });
}
