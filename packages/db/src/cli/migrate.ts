import 'dotenv/config';
import { createLogger } from '@candystats/shared';
import { createSqliteClient } from '../client.js';
import { applySqliteMigrations } from '../migrate.js';

const logger = createLogger('db:cli:migrate');

function main() {
  const client = createSqliteClient();
  try {
    applySqliteMigrations(client);
    logger.info('Database migrations completed successfully');
  } finally {
    client.close();
  }
}

main();
