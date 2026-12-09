import 'dotenv/config';
import { createLogger } from '@candystats/shared';
import { createSqliteClient } from '../client.js';
import { applySqliteMigrations } from '../migrate.js';
import { seedDummyData } from '../seed.js';

const logger = createLogger('db:cli:seed');

async function main() {
  const reset = process.argv.includes('--reset');
  const client = createSqliteClient();
  try {
    applySqliteMigrations(client);
    const summary = await seedDummyData(client, { reset });
    logger.info('CLI seed finished', { reset, ...summary });
  } finally {
    client.close();
  }
}

main().catch((err) => {
  logger.error('Seed failed', err);
  process.exitCode = 1;
});
