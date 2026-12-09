import { Task } from '@candousek/candyhandler';
import { compactStats, getCompactionPolicyFromEnv } from '@candystats/db';
import { getBotServices } from '../types.js';

export const dailyCompactionTask = new Task({
  name: 'daily_compaction',
  cron: '30 3 * * *',
  timezone: 'UTC',
  run: async (client) => {
    const { dbClient } = getBotServices(client);
    await compactStats(dbClient, getCompactionPolicyFromEnv());
  },
});
