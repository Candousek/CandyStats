import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';

interface GlobalDbCache {
  __candystatsDb?: SqliteDatabaseClient;
  __candystatsRepo?: StatsRepository;
}

const globalCache = globalThis as unknown as GlobalDbCache;

export function getDbClient(): SqliteDatabaseClient {
  if (!globalCache.__candystatsDb) {
    const client = createSqliteClient();
    applySqliteMigrations(client);
    globalCache.__candystatsDb = client;
  }
  return globalCache.__candystatsDb;
}

export function getStatsRepository(): StatsRepository {
  if (!globalCache.__candystatsRepo) {
    globalCache.__candystatsRepo = new StatsRepository(getDbClient());
  }
  return globalCache.__candystatsRepo;
}
