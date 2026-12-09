import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  compactStats,
  createSqliteClient,
  dailyActivity,
  dailyEmojiReactions,
  hourlyActivity,
  monthlyEmojiReactions,
  monthlyGuildStats,
  monthlyUserStats,
  type SqliteDatabaseClient,
} from '@candystats/db';

describe('compactStats', () => {
  let client: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');

  beforeEach(() => {
    client = createSqliteClient(':memory:');
    applySqliteMigrations(client);
    repo = new StatsRepository(client);
  });

  afterEach(() => {
    client.close();
  });

  it('prunes >30d hourly rows and rolls >365d daily rows into monthly tables without losing all-time totals', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Compact Guild' });
    await repo.upsertUser({ id: 'u1', username: 'alice' });
    await repo.upsertUser({ id: 'u2', username: 'bob' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });

    // > 365 days old: 2025-10-15
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 10,
      timestamp: new Date('2025-10-15T10:00:00.000Z').getTime(),
    });
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u2',
      channelId: 'c1',
      wordCount: 6,
      timestamp: new Date('2025-10-16T10:00:00.000Z').getTime(),
    });

    // > 30 days old, <= 365 days old: 2026-10-01
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 8,
      timestamp: new Date('2026-10-01T14:00:00.000Z').getTime(),
    });

    // Recent <= 30 days: 2026-12-08
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 4,
      timestamp: new Date('2026-12-08T14:00:00.000Z').getTime(),
    });

    const tsOld = new Date('2025-10-15T10:00:00.000Z').getTime();
    await repo.recordReaction({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      emoji: { emojiKey: '🔥', emojiName: '🔥', emojiId: null, animated: false },
      timestamp: tsOld,
    });
    await repo.recordReaction({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      emoji: { emojiKey: '🔥', emojiName: '🔥', emojiId: null, animated: false },
      timestamp: new Date('2026-12-08T14:00:00.000Z').getTime(),
    });

    const firstRun = await compactStats(
      client,
      { hourlyRetentionDays: 30, dailyRetentionDays: 365 },
      now,
    );

    expect(firstRun.hourlyRowsPruned).toBe(3); // 2025-10-15, 2025-10-16, 2026-10-01
    expect(firstRun.dailyRowsCompacted).toBe(2); // 2025-10-15, 2025-10-16
    expect(firstRun.monthlyRowsUpserted).toBe(4); // 2 user-month + 1 guild-month + 1 emoji-month

    expect(client.db.select().from(hourlyActivity).all()).toHaveLength(1);
    expect(client.db.select().from(dailyActivity).all()).toHaveLength(2);
    expect(client.db.select().from(dailyEmojiReactions).all()).toHaveLength(1);
    expect(client.db.select().from(monthlyEmojiReactions).all()).toHaveLength(1);

    const guildMonths = client.db.select().from(monthlyGuildStats).all();
    expect(guildMonths).toHaveLength(1);
    expect(guildMonths[0]?.monthBucket).toBe('2025-10');
    expect(guildMonths[0]?.messageCount).toBe(2);
    expect(guildMonths[0]?.wordCount).toBe(16);
    expect(guildMonths[0]?.activeUsers).toBe(2);

    const userMonths = client.db.select().from(monthlyUserStats).all();
    expect(userMonths).toHaveLength(2);

    // Overview & series for 'all' must include both compacted monthly and remaining daily rows
    const overviewAll = await repo.getGuildOverview('g1', 'all', now);
    expect(overviewAll.totalMessages).toBe(4);
    expect(overviewAll.totalWords).toBe(28);

    const seriesAll = await repo.getGuildActivitySeries('g1', 'all', now);
    expect(seriesAll.find((p) => p.bucket === '2025-10')?.messages).toBe(2);
    expect(seriesAll.find((p) => p.bucket === '2026-10')?.messages).toBe(1);
    expect(seriesAll.find((p) => p.bucket === '2026-12')?.messages).toBe(1);

    const emojisAll = await repo.getGuildTopEmojis('g1', 'all', 10, now);
    expect(emojisAll[0]?.emojiKey).toBe('🔥');
    expect(emojisAll[0]?.count).toBe(2);

    // Second run with same timestamp is idempotent
    const secondRun = await compactStats(
      client,
      { hourlyRetentionDays: 30, dailyRetentionDays: 365 },
      now,
    );
    expect(secondRun.hourlyRowsPruned).toBe(0);
    expect(secondRun.dailyRowsCompacted).toBe(0);

    const runs = await repo.getRecentCompactionRuns(5);
    expect(runs).toHaveLength(2);
  });
});
