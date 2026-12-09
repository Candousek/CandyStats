import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle as drizzleBetterSqlite, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { drizzle as drizzleMysql, type MySql2Database } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import { createLogger } from '@candystats/shared';
import * as sqliteSchema from './schema/sqlite.js';
import * as mysqlSchema from './schema/mysql.js';

const logger = createLogger('db:client');

export type DbDialect = 'sqlite' | 'mysql';

export interface DbConfig {
  dialect?: DbDialect;
  sqlitePath?: string;
  mysqlUrl?: string;
}

export interface SqliteDatabaseClient {
  dialect: 'sqlite';
  db: BetterSQLite3Database<typeof sqliteSchema>;
  sqlite: Database.Database;
  close: () => void;
}

export interface MysqlDatabaseClient {
  dialect: 'mysql';
  db: MySql2Database<typeof mysqlSchema>;
  pool: mysql.Pool;
  close: () => Promise<void>;
}

export type DatabaseClient = SqliteDatabaseClient | MysqlDatabaseClient;

export function resolveDbConfig(overrides: DbConfig = {}): Required<Pick<DbConfig, 'dialect'>> & DbConfig {
  const envDialect = process.env.DB_DIALECT?.trim().toLowerCase();
  const dialect: DbDialect =
    overrides.dialect ?? (envDialect === 'mysql' ? 'mysql' : 'sqlite');
  const sqlitePath =
    overrides.sqlitePath ?? process.env.SQLITE_PATH ?? './data/candystats.db';
  const mysqlUrl = overrides.mysqlUrl ?? process.env.DATABASE_URL;

  return { dialect, sqlitePath, mysqlUrl };
}

export function createSqliteClient(sqlitePath?: string): SqliteDatabaseClient {
  const targetPath = sqlitePath ?? process.env.SQLITE_PATH ?? './data/candystats.db';
  const isMemory = targetPath === ':memory:';
  const resolved = isMemory ? targetPath : path.resolve(targetPath);

  if (!isMemory) {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }

  const sqlite = new Database(resolved);

  if (!isMemory) {
    sqlite.pragma('journal_mode = WAL');
  }
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('foreign_keys = ON');

  const db = drizzleBetterSqlite(sqlite, { schema: sqliteSchema });
  logger.debug('Initialized SQLite database client', { path: resolved });

  return {
    dialect: 'sqlite',
    db,
    sqlite,
    close: () => {
      if (sqlite.open) {
        sqlite.close();
      }
    },
  };
}

export function createMysqlClient(mysqlUrl: string): MysqlDatabaseClient {
  if (!mysqlUrl) {
    throw new Error('DATABASE_URL is required when DB_DIALECT=mysql');
  }
  const pool = mysql.createPool(mysqlUrl);
  const db = drizzleMysql(pool, { schema: mysqlSchema, mode: 'default' });
  logger.debug('Initialized MySQL database pool');

  return {
    dialect: 'mysql',
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}

export function createDatabase(config: DbConfig = {}): DatabaseClient {
  const resolved = resolveDbConfig(config);
  if (resolved.dialect === 'mysql') {
    return createMysqlClient(resolved.mysqlUrl ?? '');
  }
  return createSqliteClient(resolved.sqlitePath);
}
