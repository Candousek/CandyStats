import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  compactStats,
  createSqliteClient,
  seedDummyData,
  type SqliteDatabaseClient,
} from '@candystats/db';

describe('seedDummyData', () => {
  let client: SqliteDatabaseClient;
  const now = new Date('2026-12-09T12:00:00.000Z');

  beforeEach(() => {
    client = createSqliteClient(':memory:');
    applySqliteMigrations(client);
  });

  afterEach(() => {
    client.close();
  });

  it('populates realistic guilds, users, channels, activity, and supports reset', async () => {
    const first = await seedDummyData(client, { reset: true, now });
    expect(first.guilds).toBe(2);
    expect(first.users).toBe(12);
    expect(first.channels).toBe(13);
    expect(first.dailyRows).toBeGreaterThan(1000);
    expect(first.hourlyRows).toBeGreaterThan(100);

    const repo = new StatsRepository(client);
    const guilds = await repo.listGuilds();
    expect(guilds).toHaveLength(2);

    const overview = await repo.getGuildOverview(guilds[0]!.id, '30d', now);
    expect(overview.totalMessages).toBeGreaterThan(500);
    expect(overview.totalVoiceMinutes).toBeGreaterThan(200);

    const leaderboard = await repo.getGuildLeaderboard(guilds[0]!.id, {
      sortBy: 'messages',
      range: '30d',
      limit: 5,
      now,
    });
    expect(leaderboard.entries).toHaveLength(5);
    expect(leaderboard.entries[0]!.messageCount).toBeGreaterThanOrEqual(
      leaderboard.entries[1]!.messageCount,
    );

    // Without --reset, seed is a safe no-op
    const skipped = await seedDummyData(client, { reset: false, now });
    expect(skipped.dailyRows).toBe(0);

    // Seeded 400-day data also exercises compaction cleanly
    const compacted = await compactStats(
      client,
      { hourlyRetentionDays: 30, dailyRetentionDays: 365 },
      now,
    );
    expect(compacted.hourlyRowsPruned).toBeGreaterThan(0);
    expect(compacted.dailyRowsCompacted).toBeGreaterThan(0);

    // --reset clears and re-seeds cleanly
    const resetRun = await seedDummyData(client, { reset: true, now });
    expect(resetRun.dailyRows).toBe(first.dailyRows);
  });
});
