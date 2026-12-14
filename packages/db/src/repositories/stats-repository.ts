import { and, asc, desc, eq, gte, inArray, isNotNull, lt, lte, sql } from 'drizzle-orm';
import {
  type ActivityPoint,
  type AdminGuildEntry,
  type BlockedGuildEntry,
  type ChannelDetailDeltas,
  type ChannelDetailStats,
  type ChannelRecord,
  type ChannelStatsEntry,
  type CompactionRunRecord,
  type EmojiInput,
  type GuildChannelOption,
  type GuildInviteSummary,
  type GuildOverviewDeltas,
  type GuildOverviewStats,
  type GuildRecord,
  type GuildRoleEntry,
  type GuildSettings,
  type HeatmapCell,
  type InviteStatsEntry,
  type LeaderboardEntry,
  type LeaderboardResult,
  type LeaderboardSortBy,
  type Locale,
  type MemberGrowthPoint,
  type TimeRange,
  type TopEmojiEntry,
  type TopInviterEntry,
  type UpdateGuildSettingsInput,
  type UserChannelStats,
  type UserGuildStats,
  type UserRecord,
  type UserStatsDeltas,
  addDaysUtc,
  computeMetricDelta,
  diffDaysUtc,
  enumerateDays,
  enumerateMonths,
  getPreviousRangeWindow,
  getRangeWindow,
  parseDayToUtcDate,
  toDayBucket,
  toHourBucket,
  toMonthBucket,
} from '@candystats/shared';
import type { SqliteDatabaseClient } from '../client.js';
import {
  activeVoiceSessions,
  channelTotals,
  channels,
  compactionRuns,
  dailyActivity,
  dailyEmojiReactions,
  guildAdminRoles,
  guildBlocklist,
  guildIgnoredChannels,
  guildIgnoredRoles,
  guildInvites,
  guildMembers,
  guildRoles,
  guildSettings,
  guilds,
  hourlyActivity,
  inviteJoins,
  memberEvents,
  monthlyEmojiReactions,
  monthlyGuildStats,
  monthlyUserStats,
  users,
  webSessions,
} from '../schema/sqlite.js';

export interface WebSessionRecord {
  id: string;
  userId: string;
  payload: string;
  expiresAt: number;
  createdAt: number;
}

export interface UpsertRoleInput {
  id: string;
  guildId: string;
  name: string;
  color?: number;
  position?: number;
  managed?: boolean;
  deleted?: boolean;
  updatedAt?: number;
}

export interface UpsertInviteInput {
  guildId: string;
  code: string;
  inviterId?: string | null;
  channelId?: string | null;
  uses?: number;
  maxUses?: number;
  temporary?: boolean;
  deleted?: boolean;
  createdAt?: number | null;
  expiresAt?: number | null;
  lastUsedAt?: number | null;
  updatedAt?: number;
}

export interface RecordInviteJoinInput {
  guildId: string;
  userId: string;
  inviteCode: string;
  inviterId?: string | null;
  channelId?: string | null;
  uses?: number;
  maxUses?: number;
  timestamp?: number;
}

export interface UpsertGuildInput {
  id: string;
  name: string;
  icon?: string | null;
  memberCount?: number;
  locale?: Locale;
  joinedAt?: number;
  updatedAt?: number;
}

export interface UpsertUserInput {
  id: string;
  username: string;
  globalName?: string | null;
  avatar?: string | null;
  isBot?: boolean;
  updatedAt?: number;
}

export interface UpsertChannelInput {
  id: string;
  guildId: string;
  name: string;
  type: number;
  parentId?: string | null;
  deleted?: boolean;
  updatedAt?: number;
}

export interface RecordMessageInput {
  guildId: string;
  userId: string;
  channelId: string;
  wordCount?: number;
  attachmentCount?: number;
  timestamp?: number;
}

export interface RecordReactionInput {
  guildId: string;
  userId: string;
  channelId: string;
  emoji?: EmojiInput;
  timestamp?: number;
}

export interface RecordVoiceMinutesInput {
  guildId: string;
  userId: string;
  channelId: string;
  minutes: number;
  timestamp?: number;
  incrementSessionCount?: boolean;
}

export interface StartVoiceSessionInput {
  guildId: string;
  userId: string;
  channelId: string;
  joinedAt?: number;
  isMuted?: boolean;
  isDeafened?: boolean;
}

export interface ActiveVoiceSessionRecord {
  guildId: string;
  userId: string;
  channelId: string;
  joinedAt: number;
  lastFlushedAt: number;
  isMuted: boolean;
  isDeafened: boolean;
}

export interface LeaderboardQueryOptions {
  sortBy?: LeaderboardSortBy;
  range?: TimeRange;
  limit?: number;
  offset?: number;
  now?: Date;
}

export interface ChannelBreakdownOptions {
  range?: TimeRange;
  type?: 'text' | 'voice' | 'all';
  limit?: number;
  now?: Date;
}

export function isVoiceChannelType(type: number): boolean {
  // Discord GuildVoice = 2, GuildStageVoice = 13
  return type === 2 || type === 13;
}

function computeNextStreak(
  existing: {
    activeDays: number;
    currentStreak: number;
    longestStreak: number;
    lastActiveDay: string | null;
  } | undefined,
  dayBucket: string,
): {
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDay: string;
} {
  if (!existing) {
    return {
      activeDays: 1,
      currentStreak: 1,
      longestStreak: 1,
      lastActiveDay: dayBucket,
    };
  }

  if (existing.lastActiveDay === dayBucket) {
    return {
      activeDays: existing.activeDays,
      currentStreak: existing.currentStreak,
      longestStreak: existing.longestStreak,
      lastActiveDay: dayBucket,
    };
  }

  if (!existing.lastActiveDay) {
    const longestStreak = Math.max(existing.longestStreak, 1);
    return {
      activeDays: existing.activeDays + 1,
      currentStreak: 1,
      longestStreak,
      lastActiveDay: dayBucket,
    };
  }

  const delta = diffDaysUtc(existing.lastActiveDay, dayBucket);
  if (delta === 1) {
    const nextStreak = existing.currentStreak + 1;
    return {
      activeDays: existing.activeDays + 1,
      currentStreak: nextStreak,
      longestStreak: Math.max(existing.longestStreak, nextStreak),
      lastActiveDay: dayBucket,
    };
  }

  if (delta > 1) {
    return {
      activeDays: existing.activeDays + 1,
      currentStreak: 1,
      longestStreak: Math.max(existing.longestStreak, 1),
      lastActiveDay: dayBucket,
    };
  }

  // Out-of-order historical write before lastActiveDay: preserve latest streak.
  return {
    activeDays: existing.activeDays + 1,
    currentStreak: existing.currentStreak,
    longestStreak: existing.longestStreak,
    lastActiveDay: existing.lastActiveDay,
  };
}

export class StatsRepository {
  constructor(private readonly client: SqliteDatabaseClient) {}

  private ensureGuildStubSync(guildId: string, now: number): void {
    this.client.db
      .insert(guilds)
      .values({
        id: guildId,
        name: `Server ${guildId}`,
        icon: null,
        memberCount: 0,
        locale: 'en',
        joinedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
  }

  private ensureUserStubSync(userId: string, now: number): void {
    this.client.db
      .insert(users)
      .values({
        id: userId,
        username: `user_${userId.slice(-4)}`,
        globalName: null,
        avatar: null,
        isBot: 0,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
  }

  private ensureChannelStubSync(
    guildId: string,
    channelId: string,
    type: number,
    now: number,
  ): void {
    this.client.db
      .insert(channels)
      .values({
        id: channelId,
        guildId,
        name: `channel-${channelId.slice(-4)}`,
        type,
        parentId: null,
        deleted: 0,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
  }

  async upsertGuild(input: UpsertGuildInput): Promise<void> {
    const now = input.updatedAt ?? Date.now();
    this.client.db
      .insert(guilds)
      .values({
        id: input.id,
        name: input.name,
        icon: input.icon ?? null,
        memberCount: input.memberCount ?? 0,
        locale: input.locale ?? 'en',
        joinedAt: input.joinedAt ?? now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: guilds.id,
        set: {
          name: input.name,
          icon: input.icon !== undefined ? input.icon : sql`${guilds.icon}`,
          memberCount:
            input.memberCount !== undefined
              ? input.memberCount
              : sql`${guilds.memberCount}`,
          locale: input.locale ?? sql`${guilds.locale}`,
          updatedAt: now,
        },
      })
      .run();
  }

  async updateGuildLocale(guildId: string, locale: Locale): Promise<void> {
    this.client.db
      .update(guilds)
      .set({ locale, updatedAt: Date.now() })
      .where(eq(guilds.id, guildId))
      .run();
  }

  async upsertUser(input: UpsertUserInput): Promise<void> {
    const now = input.updatedAt ?? Date.now();
    this.client.db
      .insert(users)
      .values({
        id: input.id,
        username: input.username,
        globalName: input.globalName ?? null,
        avatar: input.avatar ?? null,
        isBot: input.isBot ? 1 : 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          username: input.username,
          globalName: input.globalName ?? null,
          avatar: input.avatar !== undefined ? input.avatar : sql`${users.avatar}`,
          isBot: input.isBot !== undefined ? (input.isBot ? 1 : 0) : sql`${users.isBot}`,
          updatedAt: now,
        },
      })
      .run();
  }

  async upsertChannel(input: UpsertChannelInput): Promise<void> {
    const now = input.updatedAt ?? Date.now();
    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, now);
      this.client.db
        .insert(channels)
        .values({
          id: input.id,
          guildId: input.guildId,
          name: input.name,
          type: input.type,
          parentId: input.parentId ?? null,
          deleted: input.deleted ? 1 : 0,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: channels.id,
          set: {
            name: input.name,
            type: input.type,
            parentId: input.parentId ?? null,
            deleted: input.deleted ? 1 : 0,
            updatedAt: now,
          },
        })
        .run();
    })();
  }

  async markChannelDeleted(channelId: string): Promise<void> {
    this.client.db
      .update(channels)
      .set({ deleted: 1, updatedAt: Date.now() })
      .where(eq(channels.id, channelId))
      .run();
  }

  async recordMessage(input: RecordMessageInput): Promise<void> {
    const now = input.timestamp ?? Date.now();
    const wordCount = Math.max(0, Math.floor(input.wordCount ?? 0));
    const attachmentCount = Math.max(0, Math.floor(input.attachmentCount ?? 0));
    const hourBucket = toHourBucket(now);
    const dayBucket = toDayBucket(now);

    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, now);
      this.ensureUserStubSync(input.userId, now);
      this.ensureChannelStubSync(input.guildId, input.channelId, 0, now);

      const existing = this.client.db
        .select({
          activeDays: guildMembers.activeDays,
          currentStreak: guildMembers.currentStreak,
          longestStreak: guildMembers.longestStreak,
          lastActiveDay: guildMembers.lastActiveDay,
        })
        .from(guildMembers)
        .where(
          and(
            eq(guildMembers.guildId, input.guildId),
            eq(guildMembers.userId, input.userId),
          ),
        )
        .get();

      const streak = computeNextStreak(existing, dayBucket);

      this.client.db
        .insert(guildMembers)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          messageCount: 1,
          wordCount,
          attachmentCount,
          reactionGivenCount: 0,
          voiceMinutes: 0,
          voiceSessionCount: 0,
          activeDays: streak.activeDays,
          currentStreak: streak.currentStreak,
          longestStreak: streak.longestStreak,
          lastActiveDay: streak.lastActiveDay,
          lastMessageAt: now,
          lastVoiceAt: null,
          firstSeenAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [guildMembers.guildId, guildMembers.userId],
          set: {
            messageCount: sql`${guildMembers.messageCount} + 1`,
            wordCount: sql`${guildMembers.wordCount} + ${wordCount}`,
            attachmentCount: sql`${guildMembers.attachmentCount} + ${attachmentCount}`,
            activeDays: streak.activeDays,
            currentStreak: streak.currentStreak,
            longestStreak: streak.longestStreak,
            lastActiveDay: streak.lastActiveDay,
            lastMessageAt: sql`MAX(COALESCE(${guildMembers.lastMessageAt}, 0), ${now})`,
            updatedAt: now,
          },
        })
        .run();

      this.client.db
        .insert(channelTotals)
        .values({
          guildId: input.guildId,
          channelId: input.channelId,
          messageCount: 1,
          wordCount,
          attachmentCount,
          voiceMinutes: 0,
          lastActivityAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [channelTotals.guildId, channelTotals.channelId],
          set: {
            messageCount: sql`${channelTotals.messageCount} + 1`,
            wordCount: sql`${channelTotals.wordCount} + ${wordCount}`,
            attachmentCount: sql`${channelTotals.attachmentCount} + ${attachmentCount}`,
            lastActivityAt: sql`MAX(COALESCE(${channelTotals.lastActivityAt}, 0), ${now})`,
            updatedAt: now,
          },
        })
        .run();

      this.client.db
        .insert(hourlyActivity)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          hourBucket,
          messageCount: 1,
          wordCount,
          attachmentCount,
          reactionCount: 0,
          voiceMinutes: 0,
        })
        .onConflictDoUpdate({
          target: [
            hourlyActivity.guildId,
            hourlyActivity.userId,
            hourlyActivity.channelId,
            hourlyActivity.hourBucket,
          ],
          set: {
            messageCount: sql`${hourlyActivity.messageCount} + 1`,
            wordCount: sql`${hourlyActivity.wordCount} + ${wordCount}`,
            attachmentCount: sql`${hourlyActivity.attachmentCount} + ${attachmentCount}`,
          },
        })
        .run();

      this.client.db
        .insert(dailyActivity)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          dayBucket,
          messageCount: 1,
          wordCount,
          attachmentCount,
          reactionCount: 0,
          voiceMinutes: 0,
        })
        .onConflictDoUpdate({
          target: [
            dailyActivity.guildId,
            dailyActivity.userId,
            dailyActivity.channelId,
            dailyActivity.dayBucket,
          ],
          set: {
            messageCount: sql`${dailyActivity.messageCount} + 1`,
            wordCount: sql`${dailyActivity.wordCount} + ${wordCount}`,
            attachmentCount: sql`${dailyActivity.attachmentCount} + ${attachmentCount}`,
          },
        })
        .run();
    })();
  }

  async recordReaction(input: RecordReactionInput): Promise<void> {
    const now = input.timestamp ?? Date.now();
    const hourBucket = toHourBucket(now);
    const dayBucket = toDayBucket(now);

    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, now);
      this.ensureUserStubSync(input.userId, now);
      this.ensureChannelStubSync(input.guildId, input.channelId, 0, now);

      this.client.db
        .insert(guildMembers)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          reactionGivenCount: 1,
          voiceMinutes: 0,
          voiceSessionCount: 0,
          activeDays: 0,
          currentStreak: 0,
          longestStreak: 0,
          lastActiveDay: null,
          lastMessageAt: null,
          lastVoiceAt: null,
          firstSeenAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [guildMembers.guildId, guildMembers.userId],
          set: {
            reactionGivenCount: sql`${guildMembers.reactionGivenCount} + 1`,
            updatedAt: now,
          },
        })
        .run();

      this.client.db
        .insert(hourlyActivity)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          hourBucket,
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          reactionCount: 1,
          voiceMinutes: 0,
        })
        .onConflictDoUpdate({
          target: [
            hourlyActivity.guildId,
            hourlyActivity.userId,
            hourlyActivity.channelId,
            hourlyActivity.hourBucket,
          ],
          set: {
            reactionCount: sql`${hourlyActivity.reactionCount} + 1`,
          },
        })
        .run();

      this.client.db
        .insert(dailyActivity)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          dayBucket,
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          reactionCount: 1,
          voiceMinutes: 0,
        })
        .onConflictDoUpdate({
          target: [
            dailyActivity.guildId,
            dailyActivity.userId,
            dailyActivity.channelId,
            dailyActivity.dayBucket,
          ],
          set: {
            reactionCount: sql`${dailyActivity.reactionCount} + 1`,
          },
        })
        .run();

      if (input.emoji && input.emoji.emojiKey) {
        const animatedInt = input.emoji.animated ? 1 : 0;
        this.client.db
          .insert(dailyEmojiReactions)
          .values({
            guildId: input.guildId,
            userId: input.userId,
            channelId: input.channelId,
            dayBucket,
            emojiKey: input.emoji.emojiKey,
            emojiName: input.emoji.emojiName,
            emojiId: input.emoji.emojiId,
            animated: animatedInt,
            count: 1,
          })
          .onConflictDoUpdate({
            target: [
              dailyEmojiReactions.guildId,
              dailyEmojiReactions.userId,
              dailyEmojiReactions.channelId,
              dailyEmojiReactions.dayBucket,
              dailyEmojiReactions.emojiKey,
            ],
            set: {
              emojiName: input.emoji.emojiName,
              emojiId: input.emoji.emojiId,
              animated: animatedInt,
              count: sql`${dailyEmojiReactions.count} + 1`,
            },
          })
          .run();
      }
    })();
  }

  private recordVoiceMinutesSync(input: RecordVoiceMinutesInput): void {
    const minutes = Math.max(0, Math.floor(input.minutes));
    const sessionInc = input.incrementSessionCount ? 1 : 0;
    if (minutes === 0 && sessionInc === 0) return;

    const now = input.timestamp ?? Date.now();
    const hourBucket = toHourBucket(now);
    const dayBucket = toDayBucket(now);

    this.ensureGuildStubSync(input.guildId, now);
    this.ensureUserStubSync(input.userId, now);
    this.ensureChannelStubSync(input.guildId, input.channelId, 2, now);

    const existing = this.client.db
      .select({
        activeDays: guildMembers.activeDays,
        currentStreak: guildMembers.currentStreak,
        longestStreak: guildMembers.longestStreak,
        lastActiveDay: guildMembers.lastActiveDay,
      })
      .from(guildMembers)
      .where(
        and(
          eq(guildMembers.guildId, input.guildId),
          eq(guildMembers.userId, input.userId),
        ),
      )
      .get();

    const streak = minutes > 0 ? computeNextStreak(existing, dayBucket) : existing;

    this.client.db
      .insert(guildMembers)
      .values({
        guildId: input.guildId,
        userId: input.userId,
        messageCount: 0,
        wordCount: 0,
        attachmentCount: 0,
        reactionGivenCount: 0,
        voiceMinutes: minutes,
        voiceSessionCount: sessionInc,
        activeDays: streak?.activeDays ?? 0,
        currentStreak: streak?.currentStreak ?? 0,
        longestStreak: streak?.longestStreak ?? 0,
        lastActiveDay: streak?.lastActiveDay ?? null,
        lastMessageAt: null,
        lastVoiceAt: minutes > 0 ? now : null,
        firstSeenAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [guildMembers.guildId, guildMembers.userId],
        set: {
          voiceMinutes: sql`${guildMembers.voiceMinutes} + ${minutes}`,
          voiceSessionCount: sql`${guildMembers.voiceSessionCount} + ${sessionInc}`,
          activeDays: streak?.activeDays ?? sql`${guildMembers.activeDays}`,
          currentStreak: streak?.currentStreak ?? sql`${guildMembers.currentStreak}`,
          longestStreak: streak?.longestStreak ?? sql`${guildMembers.longestStreak}`,
          lastActiveDay: streak?.lastActiveDay ?? sql`${guildMembers.lastActiveDay}`,
          lastVoiceAt:
            minutes > 0
              ? sql`MAX(COALESCE(${guildMembers.lastVoiceAt}, 0), ${now})`
              : sql`${guildMembers.lastVoiceAt}`,
          updatedAt: now,
        },
      })
      .run();

    if (minutes > 0) {
      this.client.db
        .insert(channelTotals)
        .values({
          guildId: input.guildId,
          channelId: input.channelId,
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          voiceMinutes: minutes,
          lastActivityAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [channelTotals.guildId, channelTotals.channelId],
          set: {
            voiceMinutes: sql`${channelTotals.voiceMinutes} + ${minutes}`,
            lastActivityAt: sql`MAX(COALESCE(${channelTotals.lastActivityAt}, 0), ${now})`,
            updatedAt: now,
          },
        })
        .run();

      this.client.db
        .insert(hourlyActivity)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          hourBucket,
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          reactionCount: 0,
          voiceMinutes: minutes,
        })
        .onConflictDoUpdate({
          target: [
            hourlyActivity.guildId,
            hourlyActivity.userId,
            hourlyActivity.channelId,
            hourlyActivity.hourBucket,
          ],
          set: {
            voiceMinutes: sql`${hourlyActivity.voiceMinutes} + ${minutes}`,
          },
        })
        .run();

      this.client.db
        .insert(dailyActivity)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          dayBucket,
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          reactionCount: 0,
          voiceMinutes: minutes,
        })
        .onConflictDoUpdate({
          target: [
            dailyActivity.guildId,
            dailyActivity.userId,
            dailyActivity.channelId,
            dailyActivity.dayBucket,
          ],
          set: {
            voiceMinutes: sql`${dailyActivity.voiceMinutes} + ${minutes}`,
          },
        })
        .run();
    }
  }

  async recordVoiceMinutes(input: RecordVoiceMinutesInput): Promise<void> {
    this.client.sqlite.transaction(() => {
      this.recordVoiceMinutesSync(input);
    })();
  }

  async startVoiceSession(input: StartVoiceSessionInput): Promise<void> {
    const joinedAt = input.joinedAt ?? Date.now();
    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, joinedAt);
      this.ensureUserStubSync(input.userId, joinedAt);
      this.ensureChannelStubSync(input.guildId, input.channelId, 2, joinedAt);

      this.client.db
        .insert(activeVoiceSessions)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          channelId: input.channelId,
          joinedAt,
          lastFlushedAt: joinedAt,
          isMuted: input.isMuted ? 1 : 0,
          isDeafened: input.isDeafened ? 1 : 0,
        })
        .onConflictDoUpdate({
          target: [activeVoiceSessions.guildId, activeVoiceSessions.userId],
          set: {
            channelId: input.channelId,
            joinedAt,
            lastFlushedAt: joinedAt,
            isMuted: input.isMuted ? 1 : 0,
            isDeafened: input.isDeafened ? 1 : 0,
          },
        })
        .run();

      this.recordVoiceMinutesSync({
        guildId: input.guildId,
        userId: input.userId,
        channelId: input.channelId,
        minutes: 0,
        timestamp: joinedAt,
        incrementSessionCount: true,
      });
    })();
  }

  async updateVoiceSessionState(
    guildId: string,
    userId: string,
    patch: { channelId?: string; isMuted?: boolean; isDeafened?: boolean },
  ): Promise<void> {
    const updates: Partial<typeof activeVoiceSessions.$inferInsert> = {};
    if (patch.channelId !== undefined) updates.channelId = patch.channelId;
    if (patch.isMuted !== undefined) updates.isMuted = patch.isMuted ? 1 : 0;
    if (patch.isDeafened !== undefined) updates.isDeafened = patch.isDeafened ? 1 : 0;
    if (Object.keys(updates).length === 0) return;

    this.client.db
      .update(activeVoiceSessions)
      .set(updates)
      .where(
        and(
          eq(activeVoiceSessions.guildId, guildId),
          eq(activeVoiceSessions.userId, userId),
        ),
      )
      .run();
  }

  async getActiveVoiceSession(
    guildId: string,
    userId: string,
  ): Promise<ActiveVoiceSessionRecord | null> {
    const row = this.client.db
      .select()
      .from(activeVoiceSessions)
      .where(
        and(
          eq(activeVoiceSessions.guildId, guildId),
          eq(activeVoiceSessions.userId, userId),
        ),
      )
      .get();

    if (!row) return null;
    return {
      guildId: row.guildId,
      userId: row.userId,
      channelId: row.channelId,
      joinedAt: row.joinedAt,
      lastFlushedAt: row.lastFlushedAt,
      isMuted: row.isMuted === 1,
      isDeafened: row.isDeafened === 1,
    };
  }

  async getAllActiveVoiceSessions(): Promise<ActiveVoiceSessionRecord[]> {
    const rows = this.client.db.select().from(activeVoiceSessions).all();
    return rows.map((row) => ({
      guildId: row.guildId,
      userId: row.userId,
      channelId: row.channelId,
      joinedAt: row.joinedAt,
      lastFlushedAt: row.lastFlushedAt,
      isMuted: row.isMuted === 1,
      isDeafened: row.isDeafened === 1,
    }));
  }

  async flushVoiceSession(
    guildId: string,
    userId: string,
    now: number = Date.now(),
  ): Promise<number> {
    return this.client.sqlite.transaction(() => {
      const session = this.client.db
        .select()
        .from(activeVoiceSessions)
        .where(
          and(
            eq(activeVoiceSessions.guildId, guildId),
            eq(activeVoiceSessions.userId, userId),
          ),
        )
        .get();

      if (!session) return 0;

      const elapsedMs = Math.max(0, now - session.lastFlushedAt);
      const minutes = Math.floor(elapsedMs / 60_000);
      if (minutes <= 0) return 0;

      // Advance only by whole minutes so sub-minute remainders carry over accurately.
      const nextFlushedAt = session.lastFlushedAt + minutes * 60_000;

      this.recordVoiceMinutesSync({
        guildId: session.guildId,
        userId: session.userId,
        channelId: session.channelId,
        minutes,
        timestamp: now,
      });

      this.client.db
        .update(activeVoiceSessions)
        .set({ lastFlushedAt: nextFlushedAt })
        .where(
          and(
            eq(activeVoiceSessions.guildId, guildId),
            eq(activeVoiceSessions.userId, userId),
          ),
        )
        .run();

      return minutes;
    })();
  }

  async endVoiceSession(
    guildId: string,
    userId: string,
    now: number = Date.now(),
  ): Promise<number> {
    return this.client.sqlite.transaction(() => {
      const session = this.client.db
        .select()
        .from(activeVoiceSessions)
        .where(
          and(
            eq(activeVoiceSessions.guildId, guildId),
            eq(activeVoiceSessions.userId, userId),
          ),
        )
        .get();

      if (!session) return 0;

      const elapsedMs = Math.max(0, now - session.lastFlushedAt);
      const minutes = Math.floor(elapsedMs / 60_000);
      if (minutes > 0) {
        this.recordVoiceMinutesSync({
          guildId: session.guildId,
          userId: session.userId,
          channelId: session.channelId,
          minutes,
          timestamp: now,
        });
      }

      this.client.db
        .delete(activeVoiceSessions)
        .where(
          and(
            eq(activeVoiceSessions.guildId, guildId),
            eq(activeVoiceSessions.userId, userId),
          ),
        )
        .run();

      return minutes;
    })();
  }

  async recordMemberEvent(input: {
    guildId: string;
    type: 'join' | 'leave';
    timestamp?: number;
  }): Promise<void> {
    const now = input.timestamp ?? Date.now();
    const dayBucket = toDayBucket(now);

    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, now);
      const joins = input.type === 'join' ? 1 : 0;
      const leaves = input.type === 'leave' ? 1 : 0;

      this.client.db
        .insert(memberEvents)
        .values({
          guildId: input.guildId,
          dayBucket,
          joins,
          leaves,
        })
        .onConflictDoUpdate({
          target: [memberEvents.guildId, memberEvents.dayBucket],
          set: {
            joins: sql`${memberEvents.joins} + ${joins}`,
            leaves: sql`${memberEvents.leaves} + ${leaves}`,
          },
        })
        .run();
    })();
  }

  async listGuilds(guildIds?: string[]): Promise<GuildRecord[]> {
    if (guildIds && guildIds.length === 0) return [];

    const rows = guildIds
      ? this.client.db
          .select()
          .from(guilds)
          .where(and(inArray(guilds.id, guildIds), eq(guilds.botPresent, 1)))
          .orderBy(asc(guilds.name))
          .all()
      : this.client.db
          .select()
          .from(guilds)
          .where(eq(guilds.botPresent, 1))
          .orderBy(asc(guilds.name))
          .all();

    const blockedSet = new Set(
      this.client.db
        .select({ guildId: guildBlocklist.guildId })
        .from(guildBlocklist)
        .all()
        .map((b) => b.guildId),
    );

    return rows
      .filter((r) => !blockedSet.has(r.id))
      .map((r) => ({
        id: r.id,
        name: r.name,
        icon: r.icon,
        memberCount: r.memberCount,
        locale: r.locale === 'cs' ? 'cs' : 'en',
        joinedAt: r.joinedAt,
        updatedAt: r.updatedAt,
      }));
  }

  async getGuildById(guildId: string): Promise<GuildRecord | null> {
    const r = this.client.db.select().from(guilds).where(eq(guilds.id, guildId)).get();
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      icon: r.icon,
      memberCount: r.memberCount,
      locale: r.locale === 'cs' ? 'cs' : 'en',
      joinedAt: r.joinedAt,
      updatedAt: r.updatedAt,
    };
  }

  async getUserById(userId: string): Promise<UserRecord | null> {
    const r = this.client.db.select().from(users).where(eq(users.id, userId)).get();
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      globalName: r.globalName,
      avatar: r.avatar,
      isBot: r.isBot === 1,
      updatedAt: r.updatedAt,
    };
  }

  async listGuildChannels(guildId: string): Promise<ChannelRecord[]> {
    const rows = this.client.db
      .select()
      .from(channels)
      .where(eq(channels.guildId, guildId))
      .orderBy(asc(channels.name))
      .all();

    return rows.map((r) => ({
      id: r.id,
      guildId: r.guildId,
      name: r.name,
      type: r.type,
      parentId: r.parentId,
      deleted: r.deleted === 1,
      updatedAt: r.updatedAt,
    }));
  }

  async getGuildOverview(
    guildId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<GuildOverviewStats> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    if (startDay !== null) {
      const agg = this.client.db
        .select({
          totalMessages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
          totalWords: sql<number>`COALESCE(SUM(${dailyActivity.wordCount}), 0)`,
          totalAttachments: sql<number>`COALESCE(SUM(${dailyActivity.attachmentCount}), 0)`,
          totalReactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
          totalVoiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
          activeUsers: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
          activeChannels: sql<number>`COUNT(DISTINCT ${dailyActivity.channelId})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .get();

      const spanDays = Math.max(1, diffDaysUtc(startDay, endDay) + 1);
      const totalMessages = Number(agg?.totalMessages ?? 0);
      const totalVoiceMinutes = Number(agg?.totalVoiceMinutes ?? 0);

      return {
        guildId,
        range,
        totalMessages,
        totalWords: Number(agg?.totalWords ?? 0),
        totalAttachments: Number(agg?.totalAttachments ?? 0),
        totalReactions: Number(agg?.totalReactions ?? 0),
        totalVoiceMinutes,
        activeUsers: Number(agg?.activeUsers ?? 0),
        activeChannels: Number(agg?.activeChannels ?? 0),
        avgMessagesPerDay: Number((totalMessages / spanDays).toFixed(1)),
        avgVoiceMinutesPerDay: Number((totalVoiceMinutes / spanDays).toFixed(1)),
      };
    }

    const dailyAgg = this.client.db
      .select({
        messages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
        words: sql<number>`COALESCE(SUM(${dailyActivity.wordCount}), 0)`,
        attachments: sql<number>`COALESCE(SUM(${dailyActivity.attachmentCount}), 0)`,
        reactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
        minDay: sql<string | null>`MIN(${dailyActivity.dayBucket})`,
      })
      .from(dailyActivity)
      .where(eq(dailyActivity.guildId, guildId))
      .get();

    const monthlyAgg = this.client.db
      .select({
        messages: sql<number>`COALESCE(SUM(${monthlyGuildStats.messageCount}), 0)`,
        words: sql<number>`COALESCE(SUM(${monthlyGuildStats.wordCount}), 0)`,
        attachments: sql<number>`COALESCE(SUM(${monthlyGuildStats.attachmentCount}), 0)`,
        reactions: sql<number>`COALESCE(SUM(${monthlyGuildStats.reactionCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${monthlyGuildStats.voiceMinutes}), 0)`,
        minMonth: sql<string | null>`MIN(${monthlyGuildStats.monthBucket})`,
      })
      .from(monthlyGuildStats)
      .where(eq(monthlyGuildStats.guildId, guildId))
      .get();

    const activeUsersRow = this.client.db
      .select({
        count: sql<number>`COUNT(*)`,
      })
      .from(guildMembers)
      .where(
        and(
          eq(guildMembers.guildId, guildId),
          sql`(${guildMembers.messageCount} > 0 OR ${guildMembers.voiceMinutes} > 0 OR ${guildMembers.reactionGivenCount} > 0)`,
        ),
      )
      .get();

    const activeChannelsRow = this.client.db
      .select({
        count: sql<number>`COUNT(*)`,
      })
      .from(channelTotals)
      .where(
        and(
          eq(channelTotals.guildId, guildId),
          sql`(${channelTotals.messageCount} > 0 OR ${channelTotals.voiceMinutes} > 0)`,
        ),
      )
      .get();

    const totalMessages =
      Number(dailyAgg?.messages ?? 0) + Number(monthlyAgg?.messages ?? 0);
    const totalWords = Number(dailyAgg?.words ?? 0) + Number(monthlyAgg?.words ?? 0);
    const totalAttachments =
      Number(dailyAgg?.attachments ?? 0) + Number(monthlyAgg?.attachments ?? 0);
    const totalReactions =
      Number(dailyAgg?.reactions ?? 0) + Number(monthlyAgg?.reactions ?? 0);
    const totalVoiceMinutes =
      Number(dailyAgg?.voiceMinutes ?? 0) + Number(monthlyAgg?.voiceMinutes ?? 0);

    const earliestDayCandidates: string[] = [];
    if (monthlyAgg?.minMonth) earliestDayCandidates.push(`${monthlyAgg.minMonth}-01`);
    if (dailyAgg?.minDay) earliestDayCandidates.push(dailyAgg.minDay);
    earliestDayCandidates.sort();
    const earliestDay = earliestDayCandidates[0] ?? endDay;
    const spanDays = Math.max(1, diffDaysUtc(earliestDay, endDay) + 1);

    return {
      guildId,
      range,
      totalMessages,
      totalWords,
      totalAttachments,
      totalReactions,
      totalVoiceMinutes,
      activeUsers: Number(activeUsersRow?.count ?? 0),
      activeChannels: Number(activeChannelsRow?.count ?? 0),
      avgMessagesPerDay: Number((totalMessages / spanDays).toFixed(1)),
      avgVoiceMinutesPerDay: Number((totalVoiceMinutes / spanDays).toFixed(1)),
    };
  }

  async getGuildActivitySeries(
    guildId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<ActivityPoint[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    if (startDay !== null) {
      const rows = this.client.db
        .select({
          bucket: dailyActivity.dayBucket,
          messages: sql<number>`SUM(${dailyActivity.messageCount})`,
          words: sql<number>`SUM(${dailyActivity.wordCount})`,
          attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
          reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
          voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .groupBy(dailyActivity.dayBucket)
        .all();

      const map = new Map<string, ActivityPoint>();
      for (const r of rows) {
        map.set(r.bucket, {
          bucket: r.bucket,
          messages: Number(r.messages),
          words: Number(r.words),
          attachments: Number(r.attachments),
          reactions: Number(r.reactions),
          voiceMinutes: Number(r.voiceMinutes),
        });
      }

      return enumerateDays(startDay, endDay).map(
        (day) =>
          map.get(day) ?? {
            bucket: day,
            messages: 0,
            words: 0,
            attachments: 0,
            reactions: 0,
            voiceMinutes: 0,
          },
      );
    }

    // For 'all': combine historical monthly_guild_stats with uncompacted daily_activity
    const monthlyRows = this.client.db
      .select()
      .from(monthlyGuildStats)
      .where(eq(monthlyGuildStats.guildId, guildId))
      .all();

    const dailyGrouped = this.client.db
      .select({
        monthBucket: sql<string>`substr(${dailyActivity.dayBucket}, 1, 7)`,
        messages: sql<number>`SUM(${dailyActivity.messageCount})`,
        words: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
        voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
      })
      .from(dailyActivity)
      .where(eq(dailyActivity.guildId, guildId))
      .groupBy(sql`substr(${dailyActivity.dayBucket}, 1, 7)`)
      .all();

    const byMonth = new Map<string, ActivityPoint>();
    const addToMonth = (point: ActivityPoint) => {
      const existing = byMonth.get(point.bucket);
      if (!existing) {
        byMonth.set(point.bucket, { ...point });
      } else {
        existing.messages += point.messages;
        existing.words += point.words;
        existing.attachments += point.attachments;
        existing.reactions += point.reactions;
        existing.voiceMinutes += point.voiceMinutes;
      }
    };

    for (const m of monthlyRows) {
      addToMonth({
        bucket: m.monthBucket,
        messages: m.messageCount,
        words: m.wordCount,
        attachments: m.attachmentCount,
        reactions: m.reactionCount,
        voiceMinutes: m.voiceMinutes,
      });
    }

    for (const d of dailyGrouped) {
      addToMonth({
        bucket: d.monthBucket,
        messages: Number(d.messages),
        words: Number(d.words),
        attachments: Number(d.attachments),
        reactions: Number(d.reactions),
        voiceMinutes: Number(d.voiceMinutes),
      });
    }

    if (byMonth.size === 0) return [];
    const months = [...byMonth.keys()].sort();
    const minMonth = months[0]!;
    const currentMonth = toMonthBucket(now);
    const endMonth = months[months.length - 1]! > currentMonth ? months[months.length - 1]! : currentMonth;

    return enumerateMonths(minMonth, endMonth).map(
      (month) =>
        byMonth.get(month) ?? {
          bucket: month,
          messages: 0,
          words: 0,
          attachments: 0,
          reactions: 0,
          voiceMinutes: 0,
        },
    );
  }

  async getGuildHourlyHeatmap(
    guildId: string,
    days: number = 30,
    now: Date = new Date(),
  ): Promise<HeatmapCell[]> {
    const startBucket = `${toDayBucket(addDaysUtc(now, -(Math.max(1, days) - 1)))}T00`;
    const endBucket = `${toDayBucket(now)}T23`;

    const rows = this.client.db
      .select({
        hourBucket: hourlyActivity.hourBucket,
        messages: sql<number>`SUM(${hourlyActivity.messageCount})`,
        voiceMinutes: sql<number>`SUM(${hourlyActivity.voiceMinutes})`,
      })
      .from(hourlyActivity)
      .where(
        and(
          eq(hourlyActivity.guildId, guildId),
          gte(hourlyActivity.hourBucket, startBucket),
          lte(hourlyActivity.hourBucket, endBucket),
        ),
      )
      .groupBy(hourlyActivity.hourBucket)
      .all();

    const grid = new Map<string, HeatmapCell>();
    for (let dow = 0; dow < 7; dow += 1) {
      for (let hour = 0; hour < 24; hour += 1) {
        grid.set(`${dow}:${hour}`, {
          dayOfWeek: dow,
          hour,
          messages: 0,
          voiceMinutes: 0,
        });
      }
    }

    for (const row of rows) {
      const dayPart = row.hourBucket.slice(0, 10);
      const hourPart = Number(row.hourBucket.slice(11, 13));
      const dow = parseDayToUtcDate(dayPart).getUTCDay();
      const cell = grid.get(`${dow}:${hourPart}`);
      if (cell) {
        cell.messages += Number(row.messages);
        cell.voiceMinutes += Number(row.voiceMinutes);
      }
    }

    return [...grid.values()];
  }

  async getGuildLeaderboard(
    guildId: string,
    options: LeaderboardQueryOptions = {},
  ): Promise<LeaderboardResult> {
    const sortBy = options.sortBy ?? 'messages';
    const range = options.range ?? '30d';
    const limit = Math.max(1, Math.min(100, options.limit ?? 10));
    const offset = Math.max(0, options.offset ?? 0);
    const now = options.now ?? new Date();
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    if (startDay === null) {
      const totalRow = this.client.db
        .select({ count: sql<number>`COUNT(*)` })
        .from(guildMembers)
        .where(
          and(
            eq(guildMembers.guildId, guildId),
            sql`(${guildMembers.messageCount} > 0 OR ${guildMembers.voiceMinutes} > 0 OR ${guildMembers.reactionGivenCount} > 0)`,
          ),
        )
        .get();

      const orderCol =
        sortBy === 'voice'
          ? guildMembers.voiceMinutes
          : sortBy === 'reactions'
            ? guildMembers.reactionGivenCount
            : guildMembers.messageCount;

      const rows = this.client.db
        .select({
          userId: guildMembers.userId,
          username: users.username,
          globalName: users.globalName,
          avatar: users.avatar,
          messageCount: guildMembers.messageCount,
          wordCount: guildMembers.wordCount,
          attachmentCount: guildMembers.attachmentCount,
          reactionCount: guildMembers.reactionGivenCount,
          voiceMinutes: guildMembers.voiceMinutes,
          activeDays: guildMembers.activeDays,
          currentStreak: guildMembers.currentStreak,
          longestStreak: guildMembers.longestStreak,
        })
        .from(guildMembers)
        .innerJoin(users, eq(users.id, guildMembers.userId))
        .where(
          and(
            eq(guildMembers.guildId, guildId),
            sql`(${guildMembers.messageCount} > 0 OR ${guildMembers.voiceMinutes} > 0 OR ${guildMembers.reactionGivenCount} > 0)`,
          ),
        )
        .orderBy(desc(orderCol), asc(guildMembers.userId))
        .limit(limit)
        .offset(offset)
        .all();

      const entries: LeaderboardEntry[] = rows.map((r, idx) => ({
        rank: offset + idx + 1,
        userId: r.userId,
        username: r.username,
        globalName: r.globalName,
        avatar: r.avatar,
        messageCount: r.messageCount,
        wordCount: r.wordCount,
        attachmentCount: r.attachmentCount,
        reactionCount: r.reactionCount,
        voiceMinutes: r.voiceMinutes,
        activeDays: r.activeDays,
        currentStreak: r.currentStreak,
        longestStreak: r.longestStreak,
      }));

      return {
        guildId,
        sortBy,
        range,
        totalCount: Number(totalRow?.count ?? 0),
        entries,
      };
    }

    const totalRow = this.client.db
      .select({
        count: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
      })
      .from(dailyActivity)
      .where(
        and(
          eq(dailyActivity.guildId, guildId),
          gte(dailyActivity.dayBucket, startDay),
          lte(dailyActivity.dayBucket, endDay),
        ),
      )
      .get();

    const sumMessages = sql<number>`SUM(${dailyActivity.messageCount})`;
    const sumVoice = sql<number>`SUM(${dailyActivity.voiceMinutes})`;
    const sumReactions = sql<number>`SUM(${dailyActivity.reactionCount})`;
    const orderExpr =
      sortBy === 'voice'
        ? desc(sumVoice)
        : sortBy === 'reactions'
          ? desc(sumReactions)
          : desc(sumMessages);

    const rows = this.client.db
      .select({
        userId: dailyActivity.userId,
        username: users.username,
        globalName: users.globalName,
        avatar: users.avatar,
        messageCount: sumMessages,
        wordCount: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachmentCount: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactionCount: sumReactions,
        voiceMinutes: sumVoice,
        activeDays: sql<number>`COUNT(DISTINCT ${dailyActivity.dayBucket})`,
        currentStreak: sql<number>`COALESCE(${guildMembers.currentStreak}, 0)`,
        longestStreak: sql<number>`COALESCE(${guildMembers.longestStreak}, 0)`,
      })
      .from(dailyActivity)
      .innerJoin(users, eq(users.id, dailyActivity.userId))
      .leftJoin(
        guildMembers,
        and(
          eq(guildMembers.guildId, dailyActivity.guildId),
          eq(guildMembers.userId, dailyActivity.userId),
        ),
      )
      .where(
        and(
          eq(dailyActivity.guildId, guildId),
          gte(dailyActivity.dayBucket, startDay),
          lte(dailyActivity.dayBucket, endDay),
        ),
      )
      .groupBy(dailyActivity.userId)
      .orderBy(orderExpr, asc(dailyActivity.userId))
      .limit(limit)
      .offset(offset)
      .all();

    const entries: LeaderboardEntry[] = rows.map((r, idx) => ({
      rank: offset + idx + 1,
      userId: r.userId,
      username: r.username,
      globalName: r.globalName,
      avatar: r.avatar,
      messageCount: Number(r.messageCount),
      wordCount: Number(r.wordCount),
      attachmentCount: Number(r.attachmentCount),
      reactionCount: Number(r.reactionCount),
      voiceMinutes: Number(r.voiceMinutes),
      activeDays: Number(r.activeDays),
      currentStreak: Number(r.currentStreak),
      longestStreak: Number(r.longestStreak),
    }));

    return {
      guildId,
      sortBy,
      range,
      totalCount: Number(totalRow?.count ?? 0),
      entries,
    };
  }

  async getGuildChannelBreakdown(
    guildId: string,
    options: ChannelBreakdownOptions = {},
  ): Promise<ChannelStatsEntry[]> {
    const range = options.range ?? '30d';
    const typeFilter = options.type ?? 'all';
    const limit = Math.max(1, Math.min(100, options.limit ?? 20));
    const now = options.now ?? new Date();
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const allTimeReactionsMap = new Map<string, number>();
    if (startDay === null) {
      const rxRows = this.client.db
        .select({
          channelId: dailyActivity.channelId,
          reactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
        })
        .from(dailyActivity)
        .where(eq(dailyActivity.guildId, guildId))
        .groupBy(dailyActivity.channelId)
        .all();
      for (const r of rxRows) {
        allTimeReactionsMap.set(r.channelId, Number(r.reactions));
      }
    }

    const rawRows =
      startDay === null
        ? this.client.db
            .select({
              channelId: channelTotals.channelId,
              name: channels.name,
              type: channels.type,
              deleted: channels.deleted,
              messageCount: channelTotals.messageCount,
              wordCount: channelTotals.wordCount,
              attachmentCount: channelTotals.attachmentCount,
              reactionCount: sql<number>`0`,
              voiceMinutes: channelTotals.voiceMinutes,
            })
            .from(channelTotals)
            .innerJoin(channels, eq(channels.id, channelTotals.channelId))
            .where(eq(channelTotals.guildId, guildId))
            .all()
            .map((r) => ({
              ...r,
              reactionCount: allTimeReactionsMap.get(r.channelId) ?? 0,
            }))
        : this.client.db
            .select({
              channelId: dailyActivity.channelId,
              name: channels.name,
              type: channels.type,
              deleted: channels.deleted,
              messageCount: sql<number>`SUM(${dailyActivity.messageCount})`,
              wordCount: sql<number>`SUM(${dailyActivity.wordCount})`,
              attachmentCount: sql<number>`SUM(${dailyActivity.attachmentCount})`,
              reactionCount: sql<number>`SUM(${dailyActivity.reactionCount})`,
              voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
            })
            .from(dailyActivity)
            .innerJoin(channels, eq(channels.id, dailyActivity.channelId))
            .where(
              and(
                eq(dailyActivity.guildId, guildId),
                gte(dailyActivity.dayBucket, startDay),
                lte(dailyActivity.dayBucket, endDay),
              ),
            )
            .groupBy(dailyActivity.channelId)
            .all();

    const filtered = rawRows.filter((row) => {
      if (typeFilter === 'voice') return isVoiceChannelType(row.type) || row.voiceMinutes > 0;
      if (typeFilter === 'text') return !isVoiceChannelType(row.type);
      return true;
    });

    const metricTotal = filtered.reduce((acc, row) => {
      return acc + (typeFilter === 'voice' ? Number(row.voiceMinutes) : Number(row.messageCount));
    }, 0);

    const sorted = filtered.sort((a, b) => {
      const metricA = typeFilter === 'voice' ? Number(a.voiceMinutes) : Number(a.messageCount);
      const metricB = typeFilter === 'voice' ? Number(b.voiceMinutes) : Number(b.messageCount);
      if (metricB !== metricA) return metricB - metricA;
      return Number(b.voiceMinutes) - Number(a.voiceMinutes);
    });

    return sorted.slice(0, limit).map((row) => {
      const metric = typeFilter === 'voice' ? Number(row.voiceMinutes) : Number(row.messageCount);
      const sharePercent =
        metricTotal > 0 ? Number(((metric / metricTotal) * 100).toFixed(1)) : 0;

      return {
        channelId: row.channelId,
        name: row.name,
        type: row.type,
        deleted: row.deleted === 1,
        messageCount: Number(row.messageCount),
        wordCount: Number(row.wordCount),
        attachmentCount: Number(row.attachmentCount),
        reactionCount: Number(row.reactionCount),
        voiceMinutes: Number(row.voiceMinutes),
        sharePercent,
      };
    });
  }

  async getUserGuildStats(
    guildId: string,
    userId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<UserGuildStats | null> {
    const user = await this.getUserById(userId);
    if (!user) return null;

    const memberRow = this.client.db
      .select()
      .from(guildMembers)
      .where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, userId)))
      .get();

    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    let messageCount = 0;
    let wordCount = 0;
    let attachmentCount = 0;
    let reactionGivenCount = 0;
    let voiceMinutes = 0;
    let activeDays = 0;
    let messageRank: number | null = null;
    let voiceRank: number | null = null;
    let totalRankedUsers = 0;

    if (startDay === null) {
      messageCount = memberRow?.messageCount ?? 0;
      wordCount = memberRow?.wordCount ?? 0;
      attachmentCount = memberRow?.attachmentCount ?? 0;
      reactionGivenCount = memberRow?.reactionGivenCount ?? 0;
      voiceMinutes = memberRow?.voiceMinutes ?? 0;
      activeDays = memberRow?.activeDays ?? 0;

      const allMembers = this.client.db
        .select({
          userId: guildMembers.userId,
          messageCount: guildMembers.messageCount,
          voiceMinutes: guildMembers.voiceMinutes,
        })
        .from(guildMembers)
        .where(
          and(
            eq(guildMembers.guildId, guildId),
            sql`(${guildMembers.messageCount} > 0 OR ${guildMembers.voiceMinutes} > 0)`,
          ),
        )
        .all();

      totalRankedUsers = allMembers.length;
      if (messageCount > 0) {
        messageRank =
          1 + allMembers.filter((m) => m.messageCount > messageCount).length;
      }
      if (voiceMinutes > 0) {
        voiceRank =
          1 + allMembers.filter((m) => m.voiceMinutes > voiceMinutes).length;
      }
    } else {
      const userAgg = this.client.db
        .select({
          messageCount: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
          wordCount: sql<number>`COALESCE(SUM(${dailyActivity.wordCount}), 0)`,
          attachmentCount: sql<number>`COALESCE(SUM(${dailyActivity.attachmentCount}), 0)`,
          reactionCount: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
          voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
          activeDays: sql<number>`COUNT(DISTINCT ${dailyActivity.dayBucket})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.userId, userId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .get();

      messageCount = Number(userAgg?.messageCount ?? 0);
      wordCount = Number(userAgg?.wordCount ?? 0);
      attachmentCount = Number(userAgg?.attachmentCount ?? 0);
      reactionGivenCount = Number(userAgg?.reactionCount ?? 0);
      voiceMinutes = Number(userAgg?.voiceMinutes ?? 0);
      activeDays = Number(userAgg?.activeDays ?? 0);

      const perUserTotals = this.client.db
        .select({
          userId: dailyActivity.userId,
          messages: sql<number>`SUM(${dailyActivity.messageCount})`,
          voice: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .groupBy(dailyActivity.userId)
        .all();

      totalRankedUsers = perUserTotals.length;
      if (messageCount > 0) {
        messageRank =
          1 + perUserTotals.filter((r) => Number(r.messages) > messageCount).length;
      }
      if (voiceMinutes > 0) {
        voiceRank =
          1 + perUserTotals.filter((r) => Number(r.voice) > voiceMinutes).length;
      }
    }

    const userChannels = await this.getUserTopChannels(guildId, userId, range, 25, now);
    const favoriteTextChannel =
      userChannels.find((c) => !isVoiceChannelType(c.type) && c.messageCount > 0) ?? null;
    const favoriteVoiceChannel =
      [...userChannels]
        .filter((c) => c.voiceMinutes > 0)
        .sort((a, b) => b.voiceMinutes - a.voiceMinutes)[0] ?? null;

    return {
      guildId,
      userId,
      username: user.username,
      globalName: user.globalName,
      avatar: user.avatar,
      range,
      messageCount,
      wordCount,
      attachmentCount,
      reactionGivenCount,
      voiceMinutes,
      voiceSessionCount: memberRow?.voiceSessionCount ?? 0,
      activeDays,
      currentStreak: memberRow?.currentStreak ?? 0,
      longestStreak: memberRow?.longestStreak ?? 0,
      messageRank,
      voiceRank,
      totalRankedUsers,
      favoriteTextChannel,
      favoriteVoiceChannel,
      lastMessageAt: memberRow?.lastMessageAt ?? null,
      lastVoiceAt: memberRow?.lastVoiceAt ?? null,
    };
  }

  async getUserActivitySeries(
    guildId: string,
    userId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<ActivityPoint[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    if (startDay !== null) {
      const rows = this.client.db
        .select({
          bucket: dailyActivity.dayBucket,
          messages: sql<number>`SUM(${dailyActivity.messageCount})`,
          words: sql<number>`SUM(${dailyActivity.wordCount})`,
          attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
          reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
          voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.userId, userId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .groupBy(dailyActivity.dayBucket)
        .all();

      const map = new Map<string, ActivityPoint>();
      for (const r of rows) {
        map.set(r.bucket, {
          bucket: r.bucket,
          messages: Number(r.messages),
          words: Number(r.words),
          attachments: Number(r.attachments),
          reactions: Number(r.reactions),
          voiceMinutes: Number(r.voiceMinutes),
        });
      }

      return enumerateDays(startDay, endDay).map(
        (day) =>
          map.get(day) ?? {
            bucket: day,
            messages: 0,
            words: 0,
            attachments: 0,
            reactions: 0,
            voiceMinutes: 0,
          },
      );
    }

    const monthlyRows = this.client.db
      .select()
      .from(monthlyUserStats)
      .where(
        and(eq(monthlyUserStats.guildId, guildId), eq(monthlyUserStats.userId, userId)),
      )
      .all();

    const dailyGrouped = this.client.db
      .select({
        monthBucket: sql<string>`substr(${dailyActivity.dayBucket}, 1, 7)`,
        messages: sql<number>`SUM(${dailyActivity.messageCount})`,
        words: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
        voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
      })
      .from(dailyActivity)
      .where(and(eq(dailyActivity.guildId, guildId), eq(dailyActivity.userId, userId)))
      .groupBy(sql`substr(${dailyActivity.dayBucket}, 1, 7)`)
      .all();

    const byMonth = new Map<string, ActivityPoint>();
    const addToMonth = (point: ActivityPoint) => {
      const existing = byMonth.get(point.bucket);
      if (!existing) {
        byMonth.set(point.bucket, { ...point });
      } else {
        existing.messages += point.messages;
        existing.words += point.words;
        existing.attachments += point.attachments;
        existing.reactions += point.reactions;
        existing.voiceMinutes += point.voiceMinutes;
      }
    };

    for (const m of monthlyRows) {
      addToMonth({
        bucket: m.monthBucket,
        messages: m.messageCount,
        words: m.wordCount,
        attachments: m.attachmentCount,
        reactions: m.reactionCount,
        voiceMinutes: m.voiceMinutes,
      });
    }

    for (const d of dailyGrouped) {
      addToMonth({
        bucket: d.monthBucket,
        messages: Number(d.messages),
        words: Number(d.words),
        attachments: Number(d.attachments),
        reactions: Number(d.reactions),
        voiceMinutes: Number(d.voiceMinutes),
      });
    }

    if (byMonth.size === 0) return [];
    const months = [...byMonth.keys()].sort();
    const minMonth = months[0]!;
    const currentMonth = toMonthBucket(now);
    const endMonth = months[months.length - 1]! > currentMonth ? months[months.length - 1]! : currentMonth;

    return enumerateMonths(minMonth, endMonth).map(
      (month) =>
        byMonth.get(month) ?? {
          bucket: month,
          messages: 0,
          words: 0,
          attachments: 0,
          reactions: 0,
          voiceMinutes: 0,
        },
    );
  }

  async getUserTopChannels(
    guildId: string,
    userId: string,
    range: TimeRange = '30d',
    limit: number = 10,
    now: Date = new Date(),
  ): Promise<ChannelStatsEntry[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const rows = this.client.db
      .select({
        channelId: dailyActivity.channelId,
        name: channels.name,
        type: channels.type,
        deleted: channels.deleted,
        messageCount: sql<number>`SUM(${dailyActivity.messageCount})`,
        wordCount: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachmentCount: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactionCount: sql<number>`SUM(${dailyActivity.reactionCount})`,
        voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
      })
      .from(dailyActivity)
      .innerJoin(channels, eq(channels.id, dailyActivity.channelId))
      .where(
        startDay === null
          ? and(eq(dailyActivity.guildId, guildId), eq(dailyActivity.userId, userId))
          : and(
              eq(dailyActivity.guildId, guildId),
              eq(dailyActivity.userId, userId),
              gte(dailyActivity.dayBucket, startDay),
              lte(dailyActivity.dayBucket, endDay),
            ),
      )
      .groupBy(dailyActivity.channelId)
      .all();

    const totalMsgs = rows.reduce((sum, r) => sum + Number(r.messageCount), 0);
    const sorted = rows.sort(
      (a, b) =>
        Number(b.messageCount) +
        Number(b.voiceMinutes) -
        (Number(a.messageCount) + Number(a.voiceMinutes)),
    );

    return sorted.slice(0, limit).map((r) => ({
      channelId: r.channelId,
      name: r.name,
      type: r.type,
      deleted: r.deleted === 1,
      messageCount: Number(r.messageCount),
      wordCount: Number(r.wordCount),
      attachmentCount: Number(r.attachmentCount),
      reactionCount: Number(r.reactionCount),
      voiceMinutes: Number(r.voiceMinutes),
      sharePercent:
        totalMsgs > 0 ? Number(((Number(r.messageCount) / totalMsgs) * 100).toFixed(1)) : 0,
    }));
  }

  async getMemberGrowthSeries(
    guildId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<MemberGrowthPoint[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const rows = this.client.db
      .select()
      .from(memberEvents)
      .where(
        startDay === null
          ? eq(memberEvents.guildId, guildId)
          : and(
              eq(memberEvents.guildId, guildId),
              gte(memberEvents.dayBucket, startDay),
              lte(memberEvents.dayBucket, endDay),
            ),
      )
      .orderBy(asc(memberEvents.dayBucket))
      .all();

    if (startDay === null) {
      return rows.map((r) => ({
        day: r.dayBucket,
        joins: r.joins,
        leaves: r.leaves,
        net: r.joins - r.leaves,
      }));
    }

    const byDay = new Map(rows.map((r) => [r.dayBucket, r]));
    return enumerateDays(startDay, endDay).map((day) => {
      const row = byDay.get(day);
      const joins = row?.joins ?? 0;
      const leaves = row?.leaves ?? 0;
      return { day, joins, leaves, net: joins - leaves };
    });
  }

  async getRecentCompactionRuns(limit: number = 10): Promise<CompactionRunRecord[]> {
    return this.client.db
      .select()
      .from(compactionRuns)
      .orderBy(desc(compactionRuns.id))
      .limit(Math.max(1, limit))
      .all();
  }

  async getChannelById(guildId: string, channelId: string): Promise<ChannelRecord | null> {
    const row = this.client.db
      .select()
      .from(channels)
      .where(and(eq(channels.guildId, guildId), eq(channels.id, channelId)))
      .get();

    if (!row) return null;
    return {
      id: row.id,
      guildId: row.guildId,
      name: row.name,
      type: row.type,
      parentId: row.parentId,
      deleted: row.deleted === 1,
      updatedAt: row.updatedAt,
    };
  }

  async getChannelDetails(
    guildId: string,
    channelId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<ChannelDetailStats | null> {
    const channel = await this.getChannelById(guildId, channelId);
    if (!channel) return null;

    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);
    const guildOverview = await this.getGuildOverview(guildId, range, now);

    if (startDay !== null) {
      const agg = this.client.db
        .select({
          totalMessages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
          totalWords: sql<number>`COALESCE(SUM(${dailyActivity.wordCount}), 0)`,
          totalAttachments: sql<number>`COALESCE(SUM(${dailyActivity.attachmentCount}), 0)`,
          totalReactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
          totalVoiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
          activeUsers: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.channelId, channelId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .get();

      const spanDays = Math.max(1, diffDaysUtc(startDay, endDay) + 1);
      const totalMessages = Number(agg?.totalMessages ?? 0);
      const totalVoiceMinutes = Number(agg?.totalVoiceMinutes ?? 0);

      return {
        guildId,
        channel,
        range,
        totalMessages,
        totalWords: Number(agg?.totalWords ?? 0),
        totalAttachments: Number(agg?.totalAttachments ?? 0),
        totalReactions: Number(agg?.totalReactions ?? 0),
        totalVoiceMinutes,
        activeUsers: Number(agg?.activeUsers ?? 0),
        avgMessagesPerDay: Number((totalMessages / spanDays).toFixed(1)),
        avgVoiceMinutesPerDay: Number((totalVoiceMinutes / spanDays).toFixed(1)),
        shareOfGuildMessages:
          guildOverview.totalMessages > 0
            ? Number(((totalMessages / guildOverview.totalMessages) * 100).toFixed(1))
            : 0,
        shareOfGuildVoice:
          guildOverview.totalVoiceMinutes > 0
            ? Number(((totalVoiceMinutes / guildOverview.totalVoiceMinutes) * 100).toFixed(1))
            : 0,
      };
    }

    const totalRow = this.client.db
      .select()
      .from(channelTotals)
      .where(
        and(eq(channelTotals.guildId, guildId), eq(channelTotals.channelId, channelId)),
      )
      .get();

    const dailyAgg = this.client.db
      .select({
        reactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
        activeUsers: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
        minDay: sql<string | null>`MIN(${dailyActivity.dayBucket})`,
      })
      .from(dailyActivity)
      .where(
        and(eq(dailyActivity.guildId, guildId), eq(dailyActivity.channelId, channelId)),
      )
      .get();

    const totalMessages = totalRow?.messageCount ?? 0;
    const totalVoiceMinutes = totalRow?.voiceMinutes ?? 0;
    const earliestDay = dailyAgg?.minDay ?? endDay;
    const spanDays = Math.max(1, diffDaysUtc(earliestDay, endDay) + 1);

    return {
      guildId,
      channel,
      range,
      totalMessages,
      totalWords: totalRow?.wordCount ?? 0,
      totalAttachments: totalRow?.attachmentCount ?? 0,
      totalReactions: Number(dailyAgg?.reactions ?? 0),
      totalVoiceMinutes,
      activeUsers: Number(dailyAgg?.activeUsers ?? 0),
      avgMessagesPerDay: Number((totalMessages / spanDays).toFixed(1)),
      avgVoiceMinutesPerDay: Number((totalVoiceMinutes / spanDays).toFixed(1)),
      shareOfGuildMessages:
        guildOverview.totalMessages > 0
          ? Number(((totalMessages / guildOverview.totalMessages) * 100).toFixed(1))
          : 0,
      shareOfGuildVoice:
        guildOverview.totalVoiceMinutes > 0
          ? Number(((totalVoiceMinutes / guildOverview.totalVoiceMinutes) * 100).toFixed(1))
          : 0,
    };
  }

  async getChannelActivitySeries(
    guildId: string,
    channelId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<ActivityPoint[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    if (startDay !== null) {
      const rows = this.client.db
        .select({
          bucket: dailyActivity.dayBucket,
          messages: sql<number>`SUM(${dailyActivity.messageCount})`,
          words: sql<number>`SUM(${dailyActivity.wordCount})`,
          attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
          reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
          voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.channelId, channelId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .groupBy(dailyActivity.dayBucket)
        .all();

      const map = new Map<string, ActivityPoint>();
      for (const r of rows) {
        map.set(r.bucket, {
          bucket: r.bucket,
          messages: Number(r.messages),
          words: Number(r.words),
          attachments: Number(r.attachments),
          reactions: Number(r.reactions),
          voiceMinutes: Number(r.voiceMinutes),
        });
      }

      return enumerateDays(startDay, endDay).map(
        (day) =>
          map.get(day) ?? {
            bucket: day,
            messages: 0,
            words: 0,
            attachments: 0,
            reactions: 0,
            voiceMinutes: 0,
          },
      );
    }

    const monthlyRows = this.client.db
      .select({
        bucket: sql<string>`substr(${dailyActivity.dayBucket}, 1, 7)`,
        messages: sql<number>`SUM(${dailyActivity.messageCount})`,
        words: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
        voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
      })
      .from(dailyActivity)
      .where(
        and(eq(dailyActivity.guildId, guildId), eq(dailyActivity.channelId, channelId)),
      )
      .groupBy(sql`substr(${dailyActivity.dayBucket}, 1, 7)`)
      .all();

    if (monthlyRows.length === 0) return [];
    const byMonth = new Map<string, ActivityPoint>();
    for (const r of monthlyRows) {
      byMonth.set(r.bucket, {
        bucket: r.bucket,
        messages: Number(r.messages),
        words: Number(r.words),
        attachments: Number(r.attachments),
        reactions: Number(r.reactions),
        voiceMinutes: Number(r.voiceMinutes),
      });
    }

    const months = [...byMonth.keys()].sort();
    const minMonth = months[0]!;
    const currentMonth = toMonthBucket(now);
    const endMonth =
      months[months.length - 1]! > currentMonth ? months[months.length - 1]! : currentMonth;

    return enumerateMonths(minMonth, endMonth).map(
      (month) =>
        byMonth.get(month) ?? {
          bucket: month,
          messages: 0,
          words: 0,
          attachments: 0,
          reactions: 0,
          voiceMinutes: 0,
        },
    );
  }

  async getChannelHourlyHeatmap(
    guildId: string,
    channelId: string,
    days: number = 30,
    now: Date = new Date(),
  ): Promise<HeatmapCell[]> {
    const startBucket = `${toDayBucket(addDaysUtc(now, -(Math.max(1, days) - 1)))}T00`;
    const endBucket = `${toDayBucket(now)}T23`;

    const rows = this.client.db
      .select({
        hourBucket: hourlyActivity.hourBucket,
        messages: sql<number>`SUM(${hourlyActivity.messageCount})`,
        voiceMinutes: sql<number>`SUM(${hourlyActivity.voiceMinutes})`,
      })
      .from(hourlyActivity)
      .where(
        and(
          eq(hourlyActivity.guildId, guildId),
          eq(hourlyActivity.channelId, channelId),
          gte(hourlyActivity.hourBucket, startBucket),
          lte(hourlyActivity.hourBucket, endBucket),
        ),
      )
      .groupBy(hourlyActivity.hourBucket)
      .all();

    const grid = new Map<string, HeatmapCell>();
    for (let dow = 0; dow < 7; dow += 1) {
      for (let hour = 0; hour < 24; hour += 1) {
        grid.set(`${dow}:${hour}`, {
          dayOfWeek: dow,
          hour,
          messages: 0,
          voiceMinutes: 0,
        });
      }
    }

    for (const row of rows) {
      const dayPart = row.hourBucket.slice(0, 10);
      const hourPart = Number(row.hourBucket.slice(11, 13));
      const dow = parseDayToUtcDate(dayPart).getUTCDay();
      const cell = grid.get(`${dow}:${hourPart}`);
      if (cell) {
        cell.messages += Number(row.messages);
        cell.voiceMinutes += Number(row.voiceMinutes);
      }
    }

    return [...grid.values()];
  }

  async getChannelTopUsers(
    guildId: string,
    channelId: string,
    options: LeaderboardQueryOptions = {},
  ): Promise<LeaderboardResult> {
    const sortBy = options.sortBy ?? 'messages';
    const range = options.range ?? '30d';
    const limit = Math.max(1, Math.min(100, options.limit ?? 25));
    const offset = Math.max(0, options.offset ?? 0);
    const now = options.now ?? new Date();
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const whereCondition =
      startDay === null
        ? and(eq(dailyActivity.guildId, guildId), eq(dailyActivity.channelId, channelId))
        : and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.channelId, channelId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          );

    const totalRow = this.client.db
      .select({
        count: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
      })
      .from(dailyActivity)
      .where(whereCondition)
      .get();

    const sumMessages = sql<number>`SUM(${dailyActivity.messageCount})`;
    const sumVoice = sql<number>`SUM(${dailyActivity.voiceMinutes})`;
    const sumReactions = sql<number>`SUM(${dailyActivity.reactionCount})`;
    const orderExpr =
      sortBy === 'voice'
        ? desc(sumVoice)
        : sortBy === 'reactions'
          ? desc(sumReactions)
          : desc(sumMessages);

    const rows = this.client.db
      .select({
        userId: dailyActivity.userId,
        username: users.username,
        globalName: users.globalName,
        avatar: users.avatar,
        messageCount: sumMessages,
        wordCount: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachmentCount: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactionCount: sumReactions,
        voiceMinutes: sumVoice,
        activeDays: sql<number>`COUNT(DISTINCT ${dailyActivity.dayBucket})`,
        currentStreak: sql<number>`COALESCE(${guildMembers.currentStreak}, 0)`,
        longestStreak: sql<number>`COALESCE(${guildMembers.longestStreak}, 0)`,
      })
      .from(dailyActivity)
      .innerJoin(users, eq(users.id, dailyActivity.userId))
      .leftJoin(
        guildMembers,
        and(
          eq(guildMembers.guildId, dailyActivity.guildId),
          eq(guildMembers.userId, dailyActivity.userId),
        ),
      )
      .where(whereCondition)
      .groupBy(dailyActivity.userId)
      .orderBy(orderExpr, asc(dailyActivity.userId))
      .limit(limit)
      .offset(offset)
      .all();

    return {
      guildId,
      sortBy,
      range,
      totalCount: Number(totalRow?.count ?? 0),
      entries: rows.map((r, idx) => ({
        rank: offset + idx + 1,
        userId: r.userId,
        username: r.username,
        globalName: r.globalName,
        avatar: r.avatar,
        messageCount: Number(r.messageCount),
        wordCount: Number(r.wordCount),
        attachmentCount: Number(r.attachmentCount),
        reactionCount: Number(r.reactionCount),
        voiceMinutes: Number(r.voiceMinutes),
        activeDays: Number(r.activeDays),
        currentStreak: Number(r.currentStreak),
        longestStreak: Number(r.longestStreak),
      })),
    };
  }

  async getUserChannelStats(
    guildId: string,
    userId: string,
    channelId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<UserChannelStats | null> {
    const channel = await this.getChannelById(guildId, channelId);
    if (!channel) return null;

    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const whereCondition =
      startDay === null
        ? and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.userId, userId),
            eq(dailyActivity.channelId, channelId),
          )
        : and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.userId, userId),
            eq(dailyActivity.channelId, channelId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          );

    const agg = this.client.db
      .select({
        messageCount: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
        wordCount: sql<number>`COALESCE(SUM(${dailyActivity.wordCount}), 0)`,
        attachmentCount: sql<number>`COALESCE(SUM(${dailyActivity.attachmentCount}), 0)`,
        reactionCount: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
        activeDays: sql<number>`COUNT(DISTINCT ${dailyActivity.dayBucket})`,
      })
      .from(dailyActivity)
      .where(whereCondition)
      .get();

    return {
      guildId,
      userId,
      channel,
      range,
      messageCount: Number(agg?.messageCount ?? 0),
      wordCount: Number(agg?.wordCount ?? 0),
      attachmentCount: Number(agg?.attachmentCount ?? 0),
      reactionCount: Number(agg?.reactionCount ?? 0),
      voiceMinutes: Number(agg?.voiceMinutes ?? 0),
      activeDays: Number(agg?.activeDays ?? 0),
    };
  }

  async getUserChannelActivitySeries(
    guildId: string,
    userId: string,
    channelId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<ActivityPoint[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    if (startDay !== null) {
      const rows = this.client.db
        .select({
          bucket: dailyActivity.dayBucket,
          messages: sql<number>`SUM(${dailyActivity.messageCount})`,
          words: sql<number>`SUM(${dailyActivity.wordCount})`,
          attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
          reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
          voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
        })
        .from(dailyActivity)
        .where(
          and(
            eq(dailyActivity.guildId, guildId),
            eq(dailyActivity.userId, userId),
            eq(dailyActivity.channelId, channelId),
            gte(dailyActivity.dayBucket, startDay),
            lte(dailyActivity.dayBucket, endDay),
          ),
        )
        .groupBy(dailyActivity.dayBucket)
        .all();

      const map = new Map<string, ActivityPoint>();
      for (const r of rows) {
        map.set(r.bucket, {
          bucket: r.bucket,
          messages: Number(r.messages),
          words: Number(r.words),
          attachments: Number(r.attachments),
          reactions: Number(r.reactions),
          voiceMinutes: Number(r.voiceMinutes),
        });
      }

      return enumerateDays(startDay, endDay).map(
        (day) =>
          map.get(day) ?? {
            bucket: day,
            messages: 0,
            words: 0,
            attachments: 0,
            reactions: 0,
            voiceMinutes: 0,
          },
      );
    }

    const monthlyRows = this.client.db
      .select({
        bucket: sql<string>`substr(${dailyActivity.dayBucket}, 1, 7)`,
        messages: sql<number>`SUM(${dailyActivity.messageCount})`,
        words: sql<number>`SUM(${dailyActivity.wordCount})`,
        attachments: sql<number>`SUM(${dailyActivity.attachmentCount})`,
        reactions: sql<number>`SUM(${dailyActivity.reactionCount})`,
        voiceMinutes: sql<number>`SUM(${dailyActivity.voiceMinutes})`,
      })
      .from(dailyActivity)
      .where(
        and(
          eq(dailyActivity.guildId, guildId),
          eq(dailyActivity.userId, userId),
          eq(dailyActivity.channelId, channelId),
        ),
      )
      .groupBy(sql`substr(${dailyActivity.dayBucket}, 1, 7)`)
      .all();

    if (monthlyRows.length === 0) return [];
    const byMonth = new Map<string, ActivityPoint>();
    for (const r of monthlyRows) {
      byMonth.set(r.bucket, {
        bucket: r.bucket,
        messages: Number(r.messages),
        words: Number(r.words),
        attachments: Number(r.attachments),
        reactions: Number(r.reactions),
        voiceMinutes: Number(r.voiceMinutes),
      });
    }

    const months = [...byMonth.keys()].sort();
    const minMonth = months[0]!;
    const currentMonth = toMonthBucket(now);
    const endMonth =
      months[months.length - 1]! > currentMonth ? months[months.length - 1]! : currentMonth;

    return enumerateMonths(minMonth, endMonth).map(
      (month) =>
        byMonth.get(month) ?? {
          bucket: month,
          messages: 0,
          words: 0,
          attachments: 0,
          reactions: 0,
          voiceMinutes: 0,
        },
    );
  }

  private queryGuildWindowMetrics(guildId: string, startDay: string, endDay: string) {
    const agg = this.client.db
      .select({
        messages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
        reactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
        activeUsers: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
        activeChannels: sql<number>`COUNT(DISTINCT ${dailyActivity.channelId})`,
      })
      .from(dailyActivity)
      .where(
        and(
          eq(dailyActivity.guildId, guildId),
          gte(dailyActivity.dayBucket, startDay),
          lte(dailyActivity.dayBucket, endDay),
        ),
      )
      .get();

    return {
      messages: Number(agg?.messages ?? 0),
      voiceMinutes: Number(agg?.voiceMinutes ?? 0),
      reactions: Number(agg?.reactions ?? 0),
      activeUsers: Number(agg?.activeUsers ?? 0),
      activeChannels: Number(agg?.activeChannels ?? 0),
    };
  }

  async getGuildOverviewDeltas(
    guildId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<GuildOverviewDeltas | null> {
    const currentWin = getRangeWindow(range, now);
    const prevWin = getPreviousRangeWindow(range, now);
    if (!currentWin || !prevWin) return null;

    const cur = this.queryGuildWindowMetrics(guildId, currentWin.startDay, currentWin.endDay);
    const prev = this.queryGuildWindowMetrics(guildId, prevWin.startDay, prevWin.endDay);

    return {
      messages: computeMetricDelta(cur.messages, prev.messages),
      voiceMinutes: computeMetricDelta(cur.voiceMinutes, prev.voiceMinutes),
      reactions: computeMetricDelta(cur.reactions, prev.reactions),
      activeUsers: computeMetricDelta(cur.activeUsers, prev.activeUsers),
      activeChannels: computeMetricDelta(cur.activeChannels, prev.activeChannels),
    };
  }

  private queryUserWindowMetrics(
    guildId: string,
    userId: string,
    startDay: string,
    endDay: string,
  ) {
    const agg = this.client.db
      .select({
        messages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
        reactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
      })
      .from(dailyActivity)
      .where(
        and(
          eq(dailyActivity.guildId, guildId),
          eq(dailyActivity.userId, userId),
          gte(dailyActivity.dayBucket, startDay),
          lte(dailyActivity.dayBucket, endDay),
        ),
      )
      .get();

    return {
      messages: Number(agg?.messages ?? 0),
      voiceMinutes: Number(agg?.voiceMinutes ?? 0),
      reactions: Number(agg?.reactions ?? 0),
    };
  }

  async getUserGuildDeltas(
    guildId: string,
    userId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<UserStatsDeltas | null> {
    const currentWin = getRangeWindow(range, now);
    const prevWin = getPreviousRangeWindow(range, now);
    if (!currentWin || !prevWin) return null;

    const cur = this.queryUserWindowMetrics(guildId, userId, currentWin.startDay, currentWin.endDay);
    const prev = this.queryUserWindowMetrics(guildId, userId, prevWin.startDay, prevWin.endDay);

    return {
      messages: computeMetricDelta(cur.messages, prev.messages),
      voiceMinutes: computeMetricDelta(cur.voiceMinutes, prev.voiceMinutes),
      reactions: computeMetricDelta(cur.reactions, prev.reactions),
    };
  }

  private queryChannelWindowMetrics(
    guildId: string,
    channelId: string,
    startDay: string,
    endDay: string,
  ) {
    const agg = this.client.db
      .select({
        messages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
        reactions: sql<number>`COALESCE(SUM(${dailyActivity.reactionCount}), 0)`,
        activeUsers: sql<number>`COUNT(DISTINCT ${dailyActivity.userId})`,
      })
      .from(dailyActivity)
      .where(
        and(
          eq(dailyActivity.guildId, guildId),
          eq(dailyActivity.channelId, channelId),
          gte(dailyActivity.dayBucket, startDay),
          lte(dailyActivity.dayBucket, endDay),
        ),
      )
      .get();

    return {
      messages: Number(agg?.messages ?? 0),
      voiceMinutes: Number(agg?.voiceMinutes ?? 0),
      reactions: Number(agg?.reactions ?? 0),
      activeUsers: Number(agg?.activeUsers ?? 0),
    };
  }

  async getChannelDetailsDeltas(
    guildId: string,
    channelId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<ChannelDetailDeltas | null> {
    const currentWin = getRangeWindow(range, now);
    const prevWin = getPreviousRangeWindow(range, now);
    if (!currentWin || !prevWin) return null;

    const cur = this.queryChannelWindowMetrics(
      guildId,
      channelId,
      currentWin.startDay,
      currentWin.endDay,
    );
    const prev = this.queryChannelWindowMetrics(
      guildId,
      channelId,
      prevWin.startDay,
      prevWin.endDay,
    );

    return {
      messages: computeMetricDelta(cur.messages, prev.messages),
      voiceMinutes: computeMetricDelta(cur.voiceMinutes, prev.voiceMinutes),
      reactions: computeMetricDelta(cur.reactions, prev.reactions),
      activeUsers: computeMetricDelta(cur.activeUsers, prev.activeUsers),
    };
  }

  async upsertInvite(input: UpsertInviteInput): Promise<void> {
    const now = input.updatedAt ?? Date.now();
    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, now);
      if (input.inviterId) {
        this.ensureUserStubSync(input.inviterId, now);
      }
      if (input.channelId) {
        this.ensureChannelStubSync(input.guildId, input.channelId, 0, now);
      }

      this.client.db
        .insert(guildInvites)
        .values({
          guildId: input.guildId,
          code: input.code,
          inviterId: input.inviterId ?? null,
          channelId: input.channelId ?? null,
          uses: Math.max(0, Math.floor(input.uses ?? 0)),
          maxUses: Math.max(0, Math.floor(input.maxUses ?? 0)),
          temporary: input.temporary ? 1 : 0,
          deleted: input.deleted ? 1 : 0,
          createdAt: input.createdAt ?? null,
          expiresAt: input.expiresAt ?? null,
          lastUsedAt: input.lastUsedAt ?? null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [guildInvites.guildId, guildInvites.code],
          set: {
            inviterId:
              input.inviterId !== undefined ? input.inviterId : sql`${guildInvites.inviterId}`,
            channelId:
              input.channelId !== undefined ? input.channelId : sql`${guildInvites.channelId}`,
            uses:
              input.uses !== undefined
                ? sql`MAX(${guildInvites.uses}, ${Math.max(0, Math.floor(input.uses))})`
                : sql`${guildInvites.uses}`,
            maxUses:
              input.maxUses !== undefined
                ? Math.max(0, Math.floor(input.maxUses))
                : sql`${guildInvites.maxUses}`,
            temporary:
              input.temporary !== undefined
                ? input.temporary
                  ? 1
                  : 0
                : sql`${guildInvites.temporary}`,
            deleted:
              input.deleted !== undefined
                ? input.deleted
                  ? 1
                  : 0
                : sql`${guildInvites.deleted}`,
            createdAt:
              input.createdAt !== undefined ? input.createdAt : sql`${guildInvites.createdAt}`,
            expiresAt:
              input.expiresAt !== undefined ? input.expiresAt : sql`${guildInvites.expiresAt}`,
            lastUsedAt:
              input.lastUsedAt !== undefined && input.lastUsedAt !== null
                ? sql`MAX(COALESCE(${guildInvites.lastUsedAt}, 0), ${input.lastUsedAt})`
                : sql`${guildInvites.lastUsedAt}`,
            updatedAt: now,
          },
        })
        .run();
    })();
  }

  async markInviteDeleted(guildId: string, code: string, now: number = Date.now()): Promise<void> {
    this.client.db
      .update(guildInvites)
      .set({ deleted: 1, updatedAt: now })
      .where(and(eq(guildInvites.guildId, guildId), eq(guildInvites.code, code)))
      .run();
  }

  async recordInviteJoin(input: RecordInviteJoinInput): Promise<void> {
    const now = input.timestamp ?? Date.now();
    const dayBucket = toDayBucket(now);

    this.client.sqlite.transaction(() => {
      this.ensureGuildStubSync(input.guildId, now);
      this.ensureUserStubSync(input.userId, now);
      if (input.inviterId) {
        this.ensureUserStubSync(input.inviterId, now);
      }
      if (input.channelId) {
        this.ensureChannelStubSync(input.guildId, input.channelId, 0, now);
      }

      const existingInvite = this.client.db
        .select({ uses: guildInvites.uses })
        .from(guildInvites)
        .where(
          and(
            eq(guildInvites.guildId, input.guildId),
            eq(guildInvites.code, input.inviteCode),
          ),
        )
        .get();

      const nextUses =
        input.uses !== undefined
          ? Math.max(existingInvite?.uses ?? 0, Math.floor(input.uses))
          : (existingInvite?.uses ?? 0) + 1;

      this.client.db
        .insert(guildInvites)
        .values({
          guildId: input.guildId,
          code: input.inviteCode,
          inviterId: input.inviterId ?? null,
          channelId: input.channelId ?? null,
          uses: nextUses,
          maxUses: Math.max(0, Math.floor(input.maxUses ?? 0)),
          temporary: 0,
          deleted: 0,
          createdAt: now,
          expiresAt: null,
          lastUsedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [guildInvites.guildId, guildInvites.code],
          set: {
            inviterId:
              input.inviterId !== undefined ? input.inviterId : sql`${guildInvites.inviterId}`,
            channelId:
              input.channelId !== undefined ? input.channelId : sql`${guildInvites.channelId}`,
            uses: nextUses,
            maxUses:
              input.maxUses !== undefined
                ? Math.max(0, Math.floor(input.maxUses))
                : sql`${guildInvites.maxUses}`,
            lastUsedAt: sql`MAX(COALESCE(${guildInvites.lastUsedAt}, 0), ${now})`,
            updatedAt: now,
          },
        })
        .run();

      this.client.db
        .insert(inviteJoins)
        .values({
          guildId: input.guildId,
          userId: input.userId,
          inviteCode: input.inviteCode,
          inviterId: input.inviterId ?? null,
          joinedAt: now,
          dayBucket,
        })
        .run();
    })();
  }

  async getGuildInviteSummary(
    guildId: string,
    range: TimeRange = '30d',
    now: Date = new Date(),
  ): Promise<GuildInviteSummary> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);
    const nowMs = now.getTime();

    const inviteRows = this.client.db
      .select({
        code: guildInvites.code,
        guildId: guildInvites.guildId,
        inviterId: guildInvites.inviterId,
        inviterUsername: users.username,
        inviterGlobalName: users.globalName,
        inviterAvatar: users.avatar,
        channelId: guildInvites.channelId,
        channelName: channels.name,
        uses: guildInvites.uses,
        maxUses: guildInvites.maxUses,
        temporary: guildInvites.temporary,
        deleted: guildInvites.deleted,
        createdAt: guildInvites.createdAt,
        expiresAt: guildInvites.expiresAt,
        lastUsedAt: guildInvites.lastUsedAt,
      })
      .from(guildInvites)
      .leftJoin(users, eq(users.id, guildInvites.inviterId))
      .leftJoin(channels, eq(channels.id, guildInvites.channelId))
      .where(eq(guildInvites.guildId, guildId))
      .all();

    const joinsByCodeRows = this.client.db
      .select({
        inviteCode: inviteJoins.inviteCode,
        joins: sql<number>`COUNT(*)`,
      })
      .from(inviteJoins)
      .where(
        startDay === null
          ? eq(inviteJoins.guildId, guildId)
          : and(
              eq(inviteJoins.guildId, guildId),
              gte(inviteJoins.dayBucket, startDay),
              lte(inviteJoins.dayBucket, endDay),
            ),
      )
      .groupBy(inviteJoins.inviteCode)
      .all();

    const joinsByCode = new Map(
      joinsByCodeRows.map((r) => [r.inviteCode, Number(r.joins)]),
    );

    const isInviteActive = (r: {
      deleted: number;
      expiresAt: number | null;
      maxUses: number;
      uses: number;
    }) =>
      r.deleted === 0 &&
      (r.expiresAt === null || r.expiresAt > nowMs) &&
      (r.maxUses === 0 || r.uses < r.maxUses);

    const invites: InviteStatsEntry[] = inviteRows
      .map((r) => ({
        code: r.code,
        guildId: r.guildId,
        inviterId: r.inviterId,
        inviterUsername: r.inviterUsername,
        inviterGlobalName: r.inviterGlobalName,
        inviterAvatar: r.inviterAvatar,
        channelId: r.channelId,
        channelName: r.channelName,
        uses: r.uses,
        maxUses: r.maxUses,
        joinsInRange: joinsByCode.get(r.code) ?? 0,
        temporary: r.temporary === 1,
        deleted: r.deleted === 1,
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
        lastUsedAt: r.lastUsedAt,
      }))
      .sort((a, b) => {
        if (b.joinsInRange !== a.joinsInRange) return b.joinsInRange - a.joinsInRange;
        if (b.uses !== a.uses) return b.uses - a.uses;
        return a.code.localeCompare(b.code);
      });

    const inviterMap = new Map<
      string,
      {
        userId: string;
        username: string;
        globalName: string | null;
        avatar: string | null;
        joinsInRange: number;
        totalUses: number;
        activeCodes: number;
      }
    >();

    for (const r of inviteRows) {
      if (!r.inviterId) continue;
      const joins = joinsByCode.get(r.code) ?? 0;
      const existing = inviterMap.get(r.inviterId);
      const activeInc = isInviteActive(r) ? 1 : 0;
      if (!existing) {
        inviterMap.set(r.inviterId, {
          userId: r.inviterId,
          username: r.inviterUsername ?? `user_${r.inviterId.slice(-4)}`,
          globalName: r.inviterGlobalName,
          avatar: r.inviterAvatar,
          joinsInRange: joins,
          totalUses: r.uses,
          activeCodes: activeInc,
        });
      } else {
        existing.joinsInRange += joins;
        existing.totalUses += r.uses;
        existing.activeCodes += activeInc;
      }
    }

    const topInviters: TopInviterEntry[] = [...inviterMap.values()]
      .sort((a, b) => {
        if (b.joinsInRange !== a.joinsInRange) return b.joinsInRange - a.joinsInRange;
        if (b.totalUses !== a.totalUses) return b.totalUses - a.totalUses;
        return a.userId.localeCompare(b.userId);
      })
      .map((entry, idx) => ({
        rank: idx + 1,
        ...entry,
      }));

    return {
      guildId,
      range,
      totalJoinsInRange: invites.reduce((sum, i) => sum + i.joinsInRange, 0),
      totalAllTimeUses: invites.reduce((sum, i) => sum + i.uses, 0),
      activeCodes: inviteRows.filter(isInviteActive).length,
      invites,
      topInviters,
    };
  }

  async upsertRole(input: UpsertRoleInput): Promise<void> {
    const now = input.updatedAt ?? Date.now();
    this.client.db
      .insert(guildRoles)
      .values({
        id: input.id,
        guildId: input.guildId,
        name: input.name,
        color: input.color ?? 0,
        position: input.position ?? 0,
        managed: input.managed ? 1 : 0,
        deleted: input.deleted ? 1 : 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: guildRoles.id,
        set: {
          guildId: input.guildId,
          name: input.name,
          color: input.color ?? 0,
          position: input.position ?? 0,
          managed: input.managed ? 1 : 0,
          deleted: input.deleted ? 1 : 0,
          updatedAt: now,
        },
      })
      .run();
  }

  async markRoleDeleted(roleId: string, now: number = Date.now()): Promise<void> {
    this.client.db
      .update(guildRoles)
      .set({ deleted: 1, updatedAt: now })
      .where(eq(guildRoles.id, roleId))
      .run();
  }

  async getGuildRoles(guildId: string, includeDeleted = false): Promise<GuildRoleEntry[]> {
    const rows = this.client.db
      .select()
      .from(guildRoles)
      .where(
        includeDeleted
          ? eq(guildRoles.guildId, guildId)
          : and(eq(guildRoles.guildId, guildId), eq(guildRoles.deleted, 0)),
      )
      .orderBy(desc(guildRoles.position), asc(guildRoles.name))
      .all();

    return rows.map((r) => ({
      id: r.id,
      guildId: r.guildId,
      name: r.name,
      color: r.color,
      position: r.position,
      managed: r.managed === 1,
      deleted: r.deleted === 1,
    }));
  }

  async getGuildChannels(guildId: string, includeDeleted = false): Promise<GuildChannelOption[]> {
    const rows = this.client.db
      .select()
      .from(channels)
      .where(
        includeDeleted
          ? eq(channels.guildId, guildId)
          : and(eq(channels.guildId, guildId), eq(channels.deleted, 0)),
      )
      .orderBy(asc(channels.type), asc(channels.name))
      .all();

    return rows.map((c) => ({
      id: c.id,
      guildId: c.guildId,
      name: c.name,
      type: c.type,
      parentId: c.parentId,
      deleted: c.deleted === 1,
    }));
  }

  async getGuildAdminRoleIds(guildId: string): Promise<string[]> {
    const rows = this.client.db
      .select({ roleId: guildAdminRoles.roleId })
      .from(guildAdminRoles)
      .where(eq(guildAdminRoles.guildId, guildId))
      .orderBy(asc(guildAdminRoles.roleId))
      .all();

    return rows.map((r) => r.roleId);
  }

  async getGuildSettings(guildId: string): Promise<GuildSettings> {
    const guildRow = this.client.db
      .select({ locale: guilds.locale, updatedAt: guilds.updatedAt })
      .from(guilds)
      .where(eq(guilds.id, guildId))
      .get();
    const settingsRow = this.client.db
      .select()
      .from(guildSettings)
      .where(eq(guildSettings.guildId, guildId))
      .get();
    const ignoredChRows = this.client.db
      .select({ channelId: guildIgnoredChannels.channelId })
      .from(guildIgnoredChannels)
      .where(eq(guildIgnoredChannels.guildId, guildId))
      .orderBy(asc(guildIgnoredChannels.channelId))
      .all();
    const ignoredRoleRows = this.client.db
      .select({ roleId: guildIgnoredRoles.roleId })
      .from(guildIgnoredRoles)
      .where(eq(guildIgnoredRoles.guildId, guildId))
      .orderBy(asc(guildIgnoredRoles.roleId))
      .all();
    const adminRoleRows = this.client.db
      .select({ roleId: guildAdminRoles.roleId })
      .from(guildAdminRoles)
      .where(eq(guildAdminRoles.guildId, guildId))
      .orderBy(asc(guildAdminRoles.roleId))
      .all();

    return {
      guildId,
      locale: guildRow?.locale === 'cs' ? 'cs' : 'en',
      trackMessages: settingsRow ? settingsRow.trackMessages === 1 : true,
      trackVoice: settingsRow ? settingsRow.trackVoice === 1 : true,
      trackReactions: settingsRow ? settingsRow.trackReactions === 1 : true,
      trackInvites: settingsRow ? settingsRow.trackInvites === 1 : true,
      ignoreAfkVoice: settingsRow ? settingsRow.ignoreAfkVoice === 1 : true,
      ignoredChannelIds: ignoredChRows.map((r) => r.channelId),
      ignoredRoleIds: ignoredRoleRows.map((r) => r.roleId),
      adminRoleIds: adminRoleRows.map((r) => r.roleId),
      updatedAt: settingsRow?.updatedAt ?? guildRow?.updatedAt ?? 0,
    };
  }

  async updateGuildSettings(
    guildId: string,
    input: UpdateGuildSettingsInput,
    now: number = Date.now(),
  ): Promise<GuildSettings> {
    this.client.sqlite.transaction(() => {
      if (input.locale !== undefined) {
        this.client.db
          .update(guilds)
          .set({ locale: input.locale, updatedAt: now })
          .where(eq(guilds.id, guildId))
          .run();
      }

      const existing = this.client.db
        .select()
        .from(guildSettings)
        .where(eq(guildSettings.guildId, guildId))
        .get();

      const nextTrackMessages = input.trackMessages ?? (existing ? existing.trackMessages === 1 : true);
      const nextTrackVoice = input.trackVoice ?? (existing ? existing.trackVoice === 1 : true);
      const nextTrackReactions = input.trackReactions ?? (existing ? existing.trackReactions === 1 : true);
      const nextTrackInvites = input.trackInvites ?? (existing ? existing.trackInvites === 1 : true);
      const nextIgnoreAfkVoice = input.ignoreAfkVoice ?? (existing ? existing.ignoreAfkVoice === 1 : true);

      this.client.db
        .insert(guildSettings)
        .values({
          guildId,
          trackMessages: nextTrackMessages ? 1 : 0,
          trackVoice: nextTrackVoice ? 1 : 0,
          trackReactions: nextTrackReactions ? 1 : 0,
          trackInvites: nextTrackInvites ? 1 : 0,
          ignoreAfkVoice: nextIgnoreAfkVoice ? 1 : 0,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: guildSettings.guildId,
          set: {
            trackMessages: nextTrackMessages ? 1 : 0,
            trackVoice: nextTrackVoice ? 1 : 0,
            trackReactions: nextTrackReactions ? 1 : 0,
            trackInvites: nextTrackInvites ? 1 : 0,
            ignoreAfkVoice: nextIgnoreAfkVoice ? 1 : 0,
            updatedAt: now,
          },
        })
        .run();

      if (input.ignoredChannelIds !== undefined) {
        const deduped = [...new Set(input.ignoredChannelIds.map((id) => id.trim()).filter(Boolean))];
        this.client.db
          .delete(guildIgnoredChannels)
          .where(eq(guildIgnoredChannels.guildId, guildId))
          .run();
        if (deduped.length > 0) {
          this.client.db
            .insert(guildIgnoredChannels)
            .values(deduped.map((channelId) => ({ guildId, channelId, createdAt: now })))
            .run();
        }
      }

      if (input.ignoredRoleIds !== undefined) {
        const deduped = [...new Set(input.ignoredRoleIds.map((id) => id.trim()).filter(Boolean))];
        this.client.db
          .delete(guildIgnoredRoles)
          .where(eq(guildIgnoredRoles.guildId, guildId))
          .run();
        if (deduped.length > 0) {
          this.client.db
            .insert(guildIgnoredRoles)
            .values(deduped.map((roleId) => ({ guildId, roleId, createdAt: now })))
            .run();
        }
      }

      if (input.adminRoleIds !== undefined) {
        const deduped = [...new Set(input.adminRoleIds.map((id) => id.trim()).filter(Boolean))];
        this.client.db
          .delete(guildAdminRoles)
          .where(eq(guildAdminRoles.guildId, guildId))
          .run();
        if (deduped.length > 0) {
          this.client.db
            .insert(guildAdminRoles)
            .values(deduped.map((roleId) => ({ guildId, roleId, createdAt: now })))
            .run();
        }
      }
    })();

    return this.getGuildSettings(guildId);
  }

  async addIgnoredChannel(
    guildId: string,
    channelId: string,
    now: number = Date.now(),
  ): Promise<boolean> {
    return this.client.sqlite.transaction(() => {
      const existing = this.client.db
        .select({ channelId: guildIgnoredChannels.channelId })
        .from(guildIgnoredChannels)
        .where(
          and(
            eq(guildIgnoredChannels.guildId, guildId),
            eq(guildIgnoredChannels.channelId, channelId),
          ),
        )
        .get();
      if (existing) return false;

      this.client.db
        .insert(guildIgnoredChannels)
        .values({ guildId, channelId, createdAt: now })
        .run();
      return true;
    })();
  }

  async removeIgnoredChannel(guildId: string, channelId: string): Promise<boolean> {
    const res = this.client.db
      .delete(guildIgnoredChannels)
      .where(
        and(
          eq(guildIgnoredChannels.guildId, guildId),
          eq(guildIgnoredChannels.channelId, channelId),
        ),
      )
      .run();
    return res.changes > 0;
  }

  async addIgnoredRole(
    guildId: string,
    roleId: string,
    now: number = Date.now(),
  ): Promise<boolean> {
    return this.client.sqlite.transaction(() => {
      const existing = this.client.db
        .select({ roleId: guildIgnoredRoles.roleId })
        .from(guildIgnoredRoles)
        .where(
          and(eq(guildIgnoredRoles.guildId, guildId), eq(guildIgnoredRoles.roleId, roleId)),
        )
        .get();
      if (existing) return false;

      this.client.db
        .insert(guildIgnoredRoles)
        .values({ guildId, roleId, createdAt: now })
        .run();
      return true;
    })();
  }

  async removeIgnoredRole(guildId: string, roleId: string): Promise<boolean> {
    const res = this.client.db
      .delete(guildIgnoredRoles)
      .where(and(eq(guildIgnoredRoles.guildId, guildId), eq(guildIgnoredRoles.roleId, roleId)))
      .run();
    return res.changes > 0;
  }

  private finalizeTopEmojis(
    entries: Array<Omit<TopEmojiEntry, 'rank' | 'sharePercent'>>,
    limit: number,
  ): TopEmojiEntry[] {
    const filtered = entries.filter((e) => e.count > 0);
    const totalCount = filtered.reduce((sum, e) => sum + e.count, 0);
    return filtered
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.emojiName.localeCompare(b.emojiName);
      })
      .slice(0, limit)
      .map((entry, idx) => ({
        rank: idx + 1,
        ...entry,
        sharePercent: totalCount > 0 ? Math.round((entry.count / totalCount) * 1000) / 10 : 0,
      }));
  }

  async getGuildTopEmojis(
    guildId: string,
    range: TimeRange = '30d',
    limit = 10,
    now: Date = new Date(),
  ): Promise<TopEmojiEntry[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const dailyConds = [eq(dailyEmojiReactions.guildId, guildId)];
    if (startDay !== null) {
      dailyConds.push(gte(dailyEmojiReactions.dayBucket, startDay));
      dailyConds.push(lte(dailyEmojiReactions.dayBucket, endDay));
    }

    const dailyRows = this.client.db
      .select({
        emojiKey: dailyEmojiReactions.emojiKey,
        emojiName: sql<string>`MAX(${dailyEmojiReactions.emojiName})`,
        emojiId: sql<string | null>`MAX(${dailyEmojiReactions.emojiId})`,
        animated: sql<number>`MAX(${dailyEmojiReactions.animated})`,
        count: sql<number>`SUM(${dailyEmojiReactions.count})`,
        uniqueUsers: sql<number>`COUNT(DISTINCT ${dailyEmojiReactions.userId})`,
      })
      .from(dailyEmojiReactions)
      .where(and(...dailyConds))
      .groupBy(dailyEmojiReactions.emojiKey)
      .all();

    const merged = new Map<
      string,
      {
        emojiKey: string;
        emojiName: string;
        emojiId: string | null;
        animated: boolean;
        count: number;
        uniqueUsers: number;
      }
    >();

    for (const r of dailyRows) {
      merged.set(r.emojiKey, {
        emojiKey: r.emojiKey,
        emojiName: r.emojiName,
        emojiId: r.emojiId,
        animated: Number(r.animated) === 1,
        count: Number(r.count),
        uniqueUsers: Number(r.uniqueUsers),
      });
    }

    if (startDay === null) {
      const monthlyRows = this.client.db
        .select({
          emojiKey: monthlyEmojiReactions.emojiKey,
          emojiName: sql<string>`MAX(${monthlyEmojiReactions.emojiName})`,
          emojiId: sql<string | null>`MAX(${monthlyEmojiReactions.emojiId})`,
          animated: sql<number>`MAX(${monthlyEmojiReactions.animated})`,
          count: sql<number>`SUM(${monthlyEmojiReactions.count})`,
        })
        .from(monthlyEmojiReactions)
        .where(eq(monthlyEmojiReactions.guildId, guildId))
        .groupBy(monthlyEmojiReactions.emojiKey)
        .all();

      for (const r of monthlyRows) {
        const existing = merged.get(r.emojiKey);
        if (!existing) {
          merged.set(r.emojiKey, {
            emojiKey: r.emojiKey,
            emojiName: r.emojiName,
            emojiId: r.emojiId,
            animated: Number(r.animated) === 1,
            count: Number(r.count),
            uniqueUsers: 0,
          });
        } else {
          existing.count += Number(r.count);
        }
      }
    }

    return this.finalizeTopEmojis([...merged.values()], limit);
  }

  async getUserTopEmojis(
    guildId: string,
    userId: string,
    range: TimeRange = '30d',
    limit = 10,
    now: Date = new Date(),
  ): Promise<TopEmojiEntry[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const conds = [
      eq(dailyEmojiReactions.guildId, guildId),
      eq(dailyEmojiReactions.userId, userId),
    ];
    if (startDay !== null) {
      conds.push(gte(dailyEmojiReactions.dayBucket, startDay));
      conds.push(lte(dailyEmojiReactions.dayBucket, endDay));
    }

    const rows = this.client.db
      .select({
        emojiKey: dailyEmojiReactions.emojiKey,
        emojiName: sql<string>`MAX(${dailyEmojiReactions.emojiName})`,
        emojiId: sql<string | null>`MAX(${dailyEmojiReactions.emojiId})`,
        animated: sql<number>`MAX(${dailyEmojiReactions.animated})`,
        count: sql<number>`SUM(${dailyEmojiReactions.count})`,
      })
      .from(dailyEmojiReactions)
      .where(and(...conds))
      .groupBy(dailyEmojiReactions.emojiKey)
      .all();

    return this.finalizeTopEmojis(
      rows.map((r) => ({
        emojiKey: r.emojiKey,
        emojiName: r.emojiName,
        emojiId: r.emojiId,
        animated: Number(r.animated) === 1,
        count: Number(r.count),
        uniqueUsers: 1,
      })),
      limit,
    );
  }

  async getChannelTopEmojis(
    guildId: string,
    channelId: string,
    range: TimeRange = '30d',
    limit = 10,
    now: Date = new Date(),
  ): Promise<TopEmojiEntry[]> {
    const window = getRangeWindow(range, now);
    const startDay = window?.startDay ?? null;
    const endDay = window?.endDay ?? toDayBucket(now);

    const conds = [
      eq(dailyEmojiReactions.guildId, guildId),
      eq(dailyEmojiReactions.channelId, channelId),
    ];
    if (startDay !== null) {
      conds.push(gte(dailyEmojiReactions.dayBucket, startDay));
      conds.push(lte(dailyEmojiReactions.dayBucket, endDay));
    }

    const rows = this.client.db
      .select({
        emojiKey: dailyEmojiReactions.emojiKey,
        emojiName: sql<string>`MAX(${dailyEmojiReactions.emojiName})`,
        emojiId: sql<string | null>`MAX(${dailyEmojiReactions.emojiId})`,
        animated: sql<number>`MAX(${dailyEmojiReactions.animated})`,
        count: sql<number>`SUM(${dailyEmojiReactions.count})`,
        uniqueUsers: sql<number>`COUNT(DISTINCT ${dailyEmojiReactions.userId})`,
      })
      .from(dailyEmojiReactions)
      .where(and(...conds))
      .groupBy(dailyEmojiReactions.emojiKey)
      .all();

    return this.finalizeTopEmojis(
      rows.map((r) => ({
        emojiKey: r.emojiKey,
        emojiName: r.emojiName,
        emojiId: r.emojiId,
        animated: Number(r.animated) === 1,
        count: Number(r.count),
        uniqueUsers: Number(r.uniqueUsers),
      })),
      limit,
    );
  }

  async setGuildBotPresent(
    guildId: string,
    present: boolean,
    now: number = Date.now(),
  ): Promise<void> {
    this.client.db
      .update(guilds)
      .set({
        botPresent: present ? 1 : 0,
        leaveRequestedAt: null,
        updatedAt: now,
      })
      .where(eq(guilds.id, guildId))
      .run();
  }

  async requestGuildLeave(guildId: string, now: number = Date.now()): Promise<void> {
    this.client.db
      .update(guilds)
      .set({
        leaveRequestedAt: now,
        updatedAt: now,
      })
      .where(eq(guilds.id, guildId))
      .run();
  }

  async getPendingLeaveGuildIds(): Promise<string[]> {
    const rows = this.client.db
      .select({ id: guilds.id })
      .from(guilds)
      .where(and(eq(guilds.botPresent, 1), isNotNull(guilds.leaveRequestedAt)))
      .all();
    return rows.map((r) => r.id);
  }

  async isGuildBlocked(guildId: string): Promise<boolean> {
    const row = this.client.db
      .select({ guildId: guildBlocklist.guildId })
      .from(guildBlocklist)
      .where(eq(guildBlocklist.guildId, guildId))
      .get();
    return Boolean(row);
  }

  async getBlockedGuildIds(): Promise<string[]> {
    const rows = this.client.db
      .select({ guildId: guildBlocklist.guildId })
      .from(guildBlocklist)
      .all();
    return rows.map((r) => r.guildId);
  }

  async blockGuild(input: {
    guildId: string;
    reason?: string | null;
    blockedBy: string;
    blockedAt?: number;
  }): Promise<BlockedGuildEntry> {
    const blockedAt = input.blockedAt ?? Date.now();
    const reason = input.reason?.trim() || null;

    this.client.db
      .insert(guildBlocklist)
      .values({
        guildId: input.guildId,
        reason,
        blockedBy: input.blockedBy,
        blockedAt,
      })
      .onConflictDoUpdate({
        target: guildBlocklist.guildId,
        set: {
          reason,
          blockedBy: input.blockedBy,
          blockedAt,
        },
      })
      .run();

    const guildRow = this.client.db
      .select({ name: guilds.name })
      .from(guilds)
      .where(eq(guilds.id, input.guildId))
      .get();

    return {
      guildId: input.guildId,
      guildName: guildRow?.name ?? null,
      reason,
      blockedBy: input.blockedBy,
      blockedAt,
    };
  }

  async unblockGuild(guildId: string): Promise<boolean> {
    const res = this.client.db
      .delete(guildBlocklist)
      .where(eq(guildBlocklist.guildId, guildId))
      .run();
    return res.changes > 0;
  }

  async listBlockedGuilds(): Promise<BlockedGuildEntry[]> {
    const rows = this.client.db
      .select({
        guildId: guildBlocklist.guildId,
        guildName: guilds.name,
        reason: guildBlocklist.reason,
        blockedBy: guildBlocklist.blockedBy,
        blockedAt: guildBlocklist.blockedAt,
      })
      .from(guildBlocklist)
      .leftJoin(guilds, eq(guildBlocklist.guildId, guilds.id))
      .orderBy(desc(guildBlocklist.blockedAt))
      .all();

    return rows.map((r) => ({
      guildId: r.guildId,
      guildName: r.guildName ?? null,
      reason: r.reason ?? null,
      blockedBy: r.blockedBy,
      blockedAt: r.blockedAt,
    }));
  }

  async listAdminGuilds(now: Date = new Date()): Promise<AdminGuildEntry[]> {
    const startDay = toDayBucket(addDaysUtc(now, -29));
    const endDay = toDayBucket(now);

    const guildRows = this.client.db.select().from(guilds).all();
    const blockRows = this.client.db.select().from(guildBlocklist).all();
    const blockMap = new Map(blockRows.map((b) => [b.guildId, b]));

    const activityRows = this.client.db
      .select({
        guildId: dailyActivity.guildId,
        messages: sql<number>`COALESCE(SUM(${dailyActivity.messageCount}), 0)`,
        voiceMinutes: sql<number>`COALESCE(SUM(${dailyActivity.voiceMinutes}), 0)`,
      })
      .from(dailyActivity)
      .where(and(gte(dailyActivity.dayBucket, startDay), lte(dailyActivity.dayBucket, endDay)))
      .groupBy(dailyActivity.guildId)
      .all();
    const activityMap = new Map(
      activityRows.map((a) => [
        a.guildId,
        { messages: Number(a.messages), voiceMinutes: Number(a.voiceMinutes) },
      ]),
    );

    return guildRows
      .map((g): AdminGuildEntry => {
        const block = blockMap.get(g.id);
        const act = activityMap.get(g.id);
        return {
          id: g.id,
          name: g.name,
          icon: g.icon,
          memberCount: g.memberCount,
          locale: g.locale === 'cs' ? 'cs' : 'en',
          botPresent: g.botPresent === 1,
          leaveRequestedAt: g.leaveRequestedAt ?? null,
          blocked: Boolean(block),
          blockReason: block?.reason ?? null,
          blockedAt: block?.blockedAt ?? null,
          messages30d: act?.messages ?? 0,
          voiceMinutes30d: act?.voiceMinutes ?? 0,
          joinedAt: g.joinedAt,
          updatedAt: g.updatedAt,
        };
      })
      .sort((a, b) => {
        if (b.botPresent !== a.botPresent) return Number(b.botPresent) - Number(a.botPresent);
        if (a.blocked !== b.blocked) return Number(a.blocked) - Number(b.blocked);
        if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
        return a.name.localeCompare(b.name);
      });
  }

  async createWebSession(input: {
    id: string;
    userId: string;
    payload: string;
    expiresAt: number;
    createdAt?: number;
  }): Promise<void> {
    const createdAt = input.createdAt ?? Date.now();
    this.client.db
      .insert(webSessions)
      .values({
        id: input.id,
        userId: input.userId,
        payload: input.payload,
        expiresAt: input.expiresAt,
        createdAt,
      })
      .onConflictDoUpdate({
        target: webSessions.id,
        set: {
          userId: input.userId,
          payload: input.payload,
          expiresAt: input.expiresAt,
          createdAt,
        },
      })
      .run();

    this.client.db
      .delete(webSessions)
      .where(lt(webSessions.expiresAt, createdAt))
      .run();
  }

  async getWebSession(
    id: string,
    nowMs: number = Date.now(),
  ): Promise<WebSessionRecord | null> {
    const row = this.client.db
      .select()
      .from(webSessions)
      .where(eq(webSessions.id, id))
      .get();

    if (!row) return null;
    if (row.expiresAt <= nowMs) {
      this.client.db.delete(webSessions).where(eq(webSessions.id, id)).run();
      return null;
    }

    return row;
  }

  async deleteWebSession(id: string): Promise<void> {
    this.client.db.delete(webSessions).where(eq(webSessions.id, id)).run();
  }

  async pruneExpiredWebSessions(nowMs: number = Date.now()): Promise<number> {
    const res = this.client.db
      .delete(webSessions)
      .where(lte(webSessions.expiresAt, nowMs))
      .run();
    return Number(res.changes ?? 0);
  }
}
