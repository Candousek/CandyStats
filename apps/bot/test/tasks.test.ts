import { createMockClient } from '@candousek/candyhandler/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { Logger } from '@candystats/shared';
import { ActivityTracker } from '../src/services/activity-tracker.js';
import { InviteTracker } from '../src/services/invite-tracker.js';
import { dailyCompactionTask } from '../src/tasks/daily-compaction.js';
import { voiceFlushTask } from '../src/tasks/voice-flush.js';

describe('Bot Tasks', () => {
  let dbClient: SqliteDatabaseClient;
  let stats: StatsRepository;
  let tracker: ActivityTracker;
  let inviteTracker: InviteTracker;

  beforeEach(() => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    stats = new StatsRepository(dbClient);
    const logger = new Logger('test', { level: 'silent' });
    tracker = new ActivityTracker(stats, logger);
    inviteTracker = new InviteTracker(stats, logger);
  });

  afterEach(() => {
    dbClient.close();
  });

  it('voiceFlushTask flushes elapsed minutes for active sessions', async () => {
    const past = Date.now() - 3 * 60_000;
    await stats.startVoiceSession({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'vc1',
      joinedAt: past,
    });

    const client = createMockClient({
      services: {
        dbClient,
        stats,
        tracker,
        inviteTracker,
        appLogger: new Logger('test', { level: 'silent' }),
      },
    });

    await voiceFlushTask.run(client);
    const userStats = await stats.getUserGuildStats('g1', 'u1', '7d');
    expect(userStats?.voiceMinutes).toBeGreaterThanOrEqual(2);
  });

  it('dailyCompactionTask compacts old records and schedules UTC 03:30', async () => {
    const twoYearsAgo = new Date('2024-06-01T10:00:00.000Z').getTime();
    await stats.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 4,
      timestamp: twoYearsAgo,
    });

    const client = createMockClient({
      services: {
        dbClient,
        stats,
        tracker,
        inviteTracker,
        appLogger: new Logger('test', { level: 'silent' }),
      },
    });

    await dailyCompactionTask.run(client);
    const runs = await stats.getRecentCompactionRuns(5);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.dailyRowsCompacted).toBe(1);

    const nextRun = dailyCompactionTask.getNextRunDate(new Date('2026-12-09T02:00:00.000Z'));
    expect(nextRun.toISOString()).toBe('2026-12-09T03:30:00.000Z');
  });
});
