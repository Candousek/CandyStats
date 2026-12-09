import 'dotenv/config';
import { createLogger } from '@candystats/shared';
import { createSqliteClient } from '../client.js';
import { compactStats, getCompactionPolicyFromEnv } from '../compaction.js';
import { applySqliteMigrations } from '../migrate.js';

const logger = createLogger('db:cli:compact');

async function main() {
  const client = createSqliteClient();
  try {
    applySqliteMigrations(client);
    const policy = getCompactionPolicyFromEnv();
    const res = await compactStats(client, policy);
    logger.info('CLI compaction finished', { ...res });
  } finally {
    client.close();
  }
}

main().catch((err) => {
  logger.error('Compaction failed', err);
  process.exitCode = 1;
});
