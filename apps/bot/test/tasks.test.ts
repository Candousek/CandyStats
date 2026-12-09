import { createMockClient } from '@candousek/candyhandler/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { Logger } from '@candystats/shared';
import { ActivityTracker } from '../src/services/activity-tracker.js';
import { InviteTracker } from '../src/services/invite-tracker.js';
import { adminSyncTask } from '../src/tasks/admin-sync.js';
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

  it('adminSyncTask leaves blocklisted and leave-requested guilds', async () => {
    await stats.upsertGuild({ id: 'g-block', name: 'Blocked Guild' });
    await stats.upsertGuild({ id: 'g-leave', name: 'Leave Guild' });
    await stats.blockGuild({ guildId: 'g-block', reason: 'Abuse', blockedBy: 'owner1' });
    await stats.requestGuildLeave('g-leave');

    const leaveBlock = vi.fn(async () => {});
    const leaveReq = vi.fn(async () => {});

    const client = createMockClient({
      services: {
        dbClient,
        stats,
        tracker,
        inviteTracker,
        appLogger: new Logger('test', { level: 'silent' }),
      },
    });

    (client.guilds.cache as unknown as Map<string, unknown>).set('g-block', {
      id: 'g-block',
      name: 'Blocked Guild',
      leave: leaveBlock,
    });
    (client.guilds.cache as unknown as Map<string, unknown>).set('g-leave', {
      id: 'g-leave',
      name: 'Leave Guild',
      leave: leaveReq,
    });

    await adminSyncTask.run(client);

    expect(leaveBlock).toHaveBeenCalledTimes(1);
    expect(leaveReq).toHaveBeenCalledTimes(1);
    expect(await stats.getPendingLeaveGuildIds()).toEqual([]);
    const adminList = await stats.listAdminGuilds();
    expect(adminList.find((g) => g.id === 'g-block')?.botPresent).toBe(false);
    expect(adminList.find((g) => g.id === 'g-leave')?.botPresent).toBe(false);
  });
});
