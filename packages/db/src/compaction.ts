import { and, eq, lt, sql } from 'drizzle-orm';
import {
  type CompactionPolicy,
  type CompactionResult,
  addDaysUtc,
  createLogger,
  toDayBucket,
  toHourBucket,
} from '@candystats/shared';
import type { SqliteDatabaseClient } from './client.js';
import {
  compactionRuns,
  dailyActivity,
  dailyEmojiReactions,
  hourlyActivity,
  monthlyEmojiReactions,
  monthlyGuildStats,
  monthlyUserStats,
} from './schema/sqlite.js';

const logger = createLogger('db:compaction');

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.floor(n);
}

export function getCompactionPolicyFromEnv(): CompactionPolicy {
  return {
    hourlyRetentionDays: parsePositiveInt(
      process.env.COMPACTION_HOURLY_RETENTION_DAYS,
      30,
    ),
    dailyRetentionDays: parsePositiveInt(
      process.env.COMPACTION_DAILY_RETENTION_DAYS,
      365,
    ),
  };
}

interface AggregatedMetrics {
  messageCount: number;
  wordCount: number;
  attachmentCount: number;
  reactionCount: number;
  voiceMinutes: number;
}

export async function compactStats(
  client: SqliteDatabaseClient,
  policy: CompactionPolicy = getCompactionPolicyFromEnv(),
  now: Date = new Date(),
): Promise<CompactionResult> {
  const startedAt = Date.now();
  const hourlyCutoff = toHourBucket(addDaysUtc(now, -policy.hourlyRetentionDays));
  const dailyCutoff = toDayBucket(addDaysUtc(now, -policy.dailyRetentionDays));

  const result = client.sqlite.transaction((): CompactionResult => {
    const prunedHourly = client.db
      .delete(hourlyActivity)
      .where(lt(hourlyActivity.hourBucket, hourlyCutoff))
      .run();

    const oldDailyRows = client.db
      .select()
      .from(dailyActivity)
      .where(lt(dailyActivity.dayBucket, dailyCutoff))
      .all();

    const guildMonthTotals = new Map<
      string,
      { guildId: string; monthBucket: string; metrics: AggregatedMetrics }
    >();
    const userMonthTotals = new Map<
      string,
      { guildId: string; userId: string; monthBucket: string; metrics: AggregatedMetrics }
    >();

    for (const row of oldDailyRows) {
      const monthBucket = row.dayBucket.slice(0, 7);

      const guildKey = `${row.guildId}:${monthBucket}`;
      const existingGuild = guildMonthTotals.get(guildKey);
      if (!existingGuild) {
        guildMonthTotals.set(guildKey, {
          guildId: row.guildId,
          monthBucket,
          metrics: {
            messageCount: row.messageCount,
            wordCount: row.wordCount,
            attachmentCount: row.attachmentCount,
            reactionCount: row.reactionCount,
            voiceMinutes: row.voiceMinutes,
          },
        });
      } else {
        existingGuild.metrics.messageCount += row.messageCount;
        existingGuild.metrics.wordCount += row.wordCount;
        existingGuild.metrics.attachmentCount += row.attachmentCount;
        existingGuild.metrics.reactionCount += row.reactionCount;
        existingGuild.metrics.voiceMinutes += row.voiceMinutes;
      }

      const userKey = `${row.guildId}:${row.userId}:${monthBucket}`;
      const existingUser = userMonthTotals.get(userKey);
      if (!existingUser) {
        userMonthTotals.set(userKey, {
          guildId: row.guildId,
          userId: row.userId,
          monthBucket,
          metrics: {
            messageCount: row.messageCount,
            wordCount: row.wordCount,
            attachmentCount: row.attachmentCount,
            reactionCount: row.reactionCount,
            voiceMinutes: row.voiceMinutes,
          },
        });
      } else {
        existingUser.metrics.messageCount += row.messageCount;
        existingUser.metrics.wordCount += row.wordCount;
        existingUser.metrics.attachmentCount += row.attachmentCount;
        existingUser.metrics.reactionCount += row.reactionCount;
        existingUser.metrics.voiceMinutes += row.voiceMinutes;
      }
    }

    let monthlyRowsUpserted = 0;

    for (const entry of userMonthTotals.values()) {
      client.db
        .insert(monthlyUserStats)
        .values({
          guildId: entry.guildId,
          userId: entry.userId,
          monthBucket: entry.monthBucket,
          messageCount: entry.metrics.messageCount,
          wordCount: entry.metrics.wordCount,
          attachmentCount: entry.metrics.attachmentCount,
          reactionCount: entry.metrics.reactionCount,
          voiceMinutes: entry.metrics.voiceMinutes,
        })
        .onConflictDoUpdate({
          target: [
            monthlyUserStats.guildId,
            monthlyUserStats.userId,
            monthlyUserStats.monthBucket,
          ],
          set: {
            messageCount: sql`${monthlyUserStats.messageCount} + ${entry.metrics.messageCount}`,
            wordCount: sql`${monthlyUserStats.wordCount} + ${entry.metrics.wordCount}`,
            attachmentCount: sql`${monthlyUserStats.attachmentCount} + ${entry.metrics.attachmentCount}`,
            reactionCount: sql`${monthlyUserStats.reactionCount} + ${entry.metrics.reactionCount}`,
            voiceMinutes: sql`${monthlyUserStats.voiceMinutes} + ${entry.metrics.voiceMinutes}`,
          },
        })
        .run();
      monthlyRowsUpserted += 1;
    }

    for (const entry of guildMonthTotals.values()) {
      // Derive distinct active users from monthly_user_stats so incremental runs stay exact.
      const distinctRow = client.db
        .select({
          count: sql<number>`COUNT(DISTINCT ${monthlyUserStats.userId})`,
        })
        .from(monthlyUserStats)
        .where(
          and(
            eq(monthlyUserStats.guildId, entry.guildId),
            eq(monthlyUserStats.monthBucket, entry.monthBucket),
          ),
        )
        .get();

      const activeUsers = Number(distinctRow?.count ?? 0);

      client.db
        .insert(monthlyGuildStats)
        .values({
          guildId: entry.guildId,
          monthBucket: entry.monthBucket,
          messageCount: entry.metrics.messageCount,
          wordCount: entry.metrics.wordCount,
          attachmentCount: entry.metrics.attachmentCount,
          reactionCount: entry.metrics.reactionCount,
          voiceMinutes: entry.metrics.voiceMinutes,
          activeUsers,
        })
        .onConflictDoUpdate({
          target: [monthlyGuildStats.guildId, monthlyGuildStats.monthBucket],
          set: {
            messageCount: sql`${monthlyGuildStats.messageCount} + ${entry.metrics.messageCount}`,
            wordCount: sql`${monthlyGuildStats.wordCount} + ${entry.metrics.wordCount}`,
            attachmentCount: sql`${monthlyGuildStats.attachmentCount} + ${entry.metrics.attachmentCount}`,
            reactionCount: sql`${monthlyGuildStats.reactionCount} + ${entry.metrics.reactionCount}`,
            voiceMinutes: sql`${monthlyGuildStats.voiceMinutes} + ${entry.metrics.voiceMinutes}`,
            activeUsers,
          },
        })
        .run();
      monthlyRowsUpserted += 1;
    }

    if (oldDailyRows.length > 0) {
      client.db
        .delete(dailyActivity)
        .where(lt(dailyActivity.dayBucket, dailyCutoff))
        .run();
    }

    const oldEmojiRows = client.db
      .select()
      .from(dailyEmojiReactions)
      .where(lt(dailyEmojiReactions.dayBucket, dailyCutoff))
      .all();

    const emojiMonthTotals = new Map<
      string,
      {
        guildId: string;
        monthBucket: string;
        emojiKey: string;
        emojiName: string;
        emojiId: string | null;
        animated: number;
        count: number;
      }
    >();

    for (const row of oldEmojiRows) {
      const monthBucket = row.dayBucket.slice(0, 7);
      const key = `${row.guildId}:${monthBucket}:${row.emojiKey}`;
      const existing = emojiMonthTotals.get(key);
      if (!existing) {
        emojiMonthTotals.set(key, {
          guildId: row.guildId,
          monthBucket,
          emojiKey: row.emojiKey,
          emojiName: row.emojiName,
          emojiId: row.emojiId,
          animated: row.animated,
          count: row.count,
        });
      } else {
        existing.emojiName = row.emojiName;
        existing.emojiId = row.emojiId;
        existing.animated = row.animated;
        existing.count += row.count;
      }
    }

    for (const entry of emojiMonthTotals.values()) {
      client.db
        .insert(monthlyEmojiReactions)
        .values({
          guildId: entry.guildId,
          monthBucket: entry.monthBucket,
          emojiKey: entry.emojiKey,
          emojiName: entry.emojiName,
          emojiId: entry.emojiId,
          animated: entry.animated,
          count: entry.count,
        })
        .onConflictDoUpdate({
          target: [
            monthlyEmojiReactions.guildId,
            monthlyEmojiReactions.monthBucket,
            monthlyEmojiReactions.emojiKey,
          ],
          set: {
            emojiName: entry.emojiName,
            emojiId: entry.emojiId,
            animated: entry.animated,
            count: sql`${monthlyEmojiReactions.count} + ${entry.count}`,
          },
        })
        .run();
      monthlyRowsUpserted += 1;
    }

    if (oldEmojiRows.length > 0) {
      client.db
        .delete(dailyEmojiReactions)
        .where(lt(dailyEmojiReactions.dayBucket, dailyCutoff))
        .run();
    }

    const durationMs = Math.max(0, Date.now() - startedAt);
    const ranAt = now.getTime();
    const hourlyRowsPruned = prunedHourly.changes;
    const dailyRowsCompacted = oldDailyRows.length;

    client.db
      .insert(compactionRuns)
      .values({
        ranAt,
        hourlyCutoff,
        dailyCutoff,
        hourlyRowsPruned,
        dailyRowsCompacted,
        monthlyRowsUpserted,
        durationMs,
      })
      .run();

    return {
      ranAt,
      hourlyCutoff,
      dailyCutoff,
      hourlyRowsPruned,
      dailyRowsCompacted,
      monthlyRowsUpserted,
      durationMs,
    };
  })();

  client.sqlite.pragma('optimize');
  logger.info('Compaction completed', {
    hourlyCutoff: result.hourlyCutoff,
    dailyCutoff: result.dailyCutoff,
    hourlyRowsPruned: result.hourlyRowsPruned,
    dailyRowsCompacted: result.dailyRowsCompacted,
    monthlyRowsUpserted: result.monthlyRowsUpserted,
    durationMs: result.durationMs,
  });

  return result;
}
