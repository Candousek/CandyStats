import {
  bigint,
  index,
  int,
  mediumtext,
  mysqlTable,
  primaryKey,
  varchar,
} from 'drizzle-orm/mysql-core';

export const guilds = mysqlTable('guilds', {
  id: varchar('id', { length: 32 }).primaryKey(),
  name: varchar('name', { length: 128 }).notNull(),
  icon: varchar('icon', { length: 128 }),
  memberCount: int('member_count').notNull().default(0),
  locale: varchar('locale', { length: 8 }).notNull().default('en'),
  botPresent: int('bot_present').notNull().default(1),
  leaveRequestedAt: bigint('leave_requested_at', { mode: 'number' }),
  joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const users = mysqlTable('users', {
  id: varchar('id', { length: 32 }).primaryKey(),
  username: varchar('username', { length: 64 }).notNull(),
  globalName: varchar('global_name', { length: 64 }),
  avatar: varchar('avatar', { length: 128 }),
  isBot: int('is_bot').notNull().default(0),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const channels = mysqlTable(
  'channels',
  {
    id: varchar('id', { length: 32 }).primaryKey(),
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    type: int('type').notNull().default(0),
    parentId: varchar('parent_id', { length: 32 }),
    deleted: int('deleted').notNull().default(0),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('channels_guild_idx').on(table.guildId)],
);

export const guildMembers = mysqlTable(
  'guild_members',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageCount: int('message_count').notNull().default(0),
    wordCount: int('word_count').notNull().default(0),
    attachmentCount: int('attachment_count').notNull().default(0),
    reactionGivenCount: int('reaction_given_count').notNull().default(0),
    voiceMinutes: int('voice_minutes').notNull().default(0),
    voiceSessionCount: int('voice_session_count').notNull().default(0),
    activeDays: int('active_days').notNull().default(0),
    currentStreak: int('current_streak').notNull().default(0),
    longestStreak: int('longest_streak').notNull().default(0),
    lastActiveDay: varchar('last_active_day', { length: 10 }),
    lastMessageAt: bigint('last_message_at', { mode: 'number' }),
    lastVoiceAt: bigint('last_voice_at', { mode: 'number' }),
    firstSeenAt: bigint('first_seen_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId] }),
    index('guild_members_msg_idx').on(table.guildId, table.messageCount),
    index('guild_members_voice_idx').on(table.guildId, table.voiceMinutes),
  ],
);

export const channelTotals = mysqlTable(
  'channel_totals',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    channelId: varchar('channel_id', { length: 32 })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    messageCount: int('message_count').notNull().default(0),
    wordCount: int('word_count').notNull().default(0),
    attachmentCount: int('attachment_count').notNull().default(0),
    voiceMinutes: int('voice_minutes').notNull().default(0),
    lastActivityAt: bigint('last_activity_at', { mode: 'number' }),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.channelId] })],
);

export const hourlyActivity = mysqlTable(
  'hourly_activity',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: varchar('channel_id', { length: 32 })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    hourBucket: varchar('hour_bucket', { length: 13 }).notNull(),
    messageCount: int('message_count').notNull().default(0),
    wordCount: int('word_count').notNull().default(0),
    attachmentCount: int('attachment_count').notNull().default(0),
    reactionCount: int('reaction_count').notNull().default(0),
    voiceMinutes: int('voice_minutes').notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [table.guildId, table.userId, table.channelId, table.hourBucket],
    }),
    index('hourly_guild_bucket_idx').on(table.guildId, table.hourBucket),
    index('hourly_user_bucket_idx').on(table.guildId, table.userId, table.hourBucket),
    index('hourly_bucket_idx').on(table.hourBucket),
  ],
);

export const dailyActivity = mysqlTable(
  'daily_activity',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: varchar('channel_id', { length: 32 })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    dayBucket: varchar('day_bucket', { length: 10 }).notNull(),
    messageCount: int('message_count').notNull().default(0),
    wordCount: int('word_count').notNull().default(0),
    attachmentCount: int('attachment_count').notNull().default(0),
    reactionCount: int('reaction_count').notNull().default(0),
    voiceMinutes: int('voice_minutes').notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [table.guildId, table.userId, table.channelId, table.dayBucket],
    }),
    index('daily_guild_bucket_idx').on(table.guildId, table.dayBucket),
    index('daily_user_bucket_idx').on(table.guildId, table.userId, table.dayBucket),
    index('daily_bucket_idx').on(table.dayBucket),
  ],
);

export const monthlyGuildStats = mysqlTable(
  'monthly_guild_stats',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    monthBucket: varchar('month_bucket', { length: 7 }).notNull(),
    messageCount: int('message_count').notNull().default(0),
    wordCount: int('word_count').notNull().default(0),
    attachmentCount: int('attachment_count').notNull().default(0),
    reactionCount: int('reaction_count').notNull().default(0),
    voiceMinutes: int('voice_minutes').notNull().default(0),
    activeUsers: int('active_users').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.monthBucket] })],
);

export const monthlyUserStats = mysqlTable(
  'monthly_user_stats',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    monthBucket: varchar('month_bucket', { length: 7 }).notNull(),
    messageCount: int('message_count').notNull().default(0),
    wordCount: int('word_count').notNull().default(0),
    attachmentCount: int('attachment_count').notNull().default(0),
    reactionCount: int('reaction_count').notNull().default(0),
    voiceMinutes: int('voice_minutes').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId, table.monthBucket] }),
    index('monthly_user_guild_month_idx').on(table.guildId, table.monthBucket),
  ],
);

export const activeVoiceSessions = mysqlTable(
  'active_voice_sessions',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: varchar('channel_id', { length: 32 })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
    lastFlushedAt: bigint('last_flushed_at', { mode: 'number' }).notNull(),
    isMuted: int('is_muted').notNull().default(0),
    isDeafened: int('is_deafened').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.userId] })],
);

export const memberEvents = mysqlTable(
  'member_events',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    dayBucket: varchar('day_bucket', { length: 10 }).notNull(),
    joins: int('joins').notNull().default(0),
    leaves: int('leaves').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.dayBucket] })],
);

export const compactionRuns = mysqlTable('compaction_runs', {
  id: int('id').primaryKey().autoincrement(),
  ranAt: bigint('ran_at', { mode: 'number' }).notNull(),
  hourlyCutoff: varchar('hourly_cutoff', { length: 13 }).notNull(),
  dailyCutoff: varchar('daily_cutoff', { length: 10 }).notNull(),
  hourlyRowsPruned: int('hourly_rows_pruned').notNull(),
  dailyRowsCompacted: int('daily_rows_compacted').notNull(),
  monthlyRowsUpserted: int('monthly_rows_upserted').notNull(),
  durationMs: int('duration_ms').notNull(),
});

export const guildInvites = mysqlTable(
  'guild_invites',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 64 }).notNull(),
    inviterId: varchar('inviter_id', { length: 32 }).references(() => users.id, {
      onDelete: 'set null',
    }),
    channelId: varchar('channel_id', { length: 32 }).references(() => channels.id, {
      onDelete: 'set null',
    }),
    uses: int('uses').notNull().default(0),
    maxUses: int('max_uses').notNull().default(0),
    temporary: int('temporary').notNull().default(0),
    deleted: int('deleted').notNull().default(0),
    createdAt: bigint('created_at', { mode: 'number' }),
    expiresAt: bigint('expires_at', { mode: 'number' }),
    lastUsedAt: bigint('last_used_at', { mode: 'number' }),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.code] }),
    index('guild_invites_uses_idx').on(table.guildId, table.uses),
    index('guild_invites_inviter_idx').on(table.guildId, table.inviterId),
  ],
);

export const inviteJoins = mysqlTable(
  'invite_joins',
  {
    id: int('id').primaryKey().autoincrement(),
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    inviteCode: varchar('invite_code', { length: 64 }).notNull(),
    inviterId: varchar('inviter_id', { length: 32 }).references(() => users.id, {
      onDelete: 'set null',
    }),
    joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
    dayBucket: varchar('day_bucket', { length: 10 }).notNull(),
  },
  (table) => [
    index('invite_joins_guild_day_idx').on(table.guildId, table.dayBucket),
    index('invite_joins_code_idx').on(table.guildId, table.inviteCode),
    index('invite_joins_inviter_idx').on(table.guildId, table.inviterId),
  ],
);

export const guildRoles = mysqlTable(
  'guild_roles',
  {
    id: varchar('id', { length: 32 }).primaryKey(),
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    color: int('color').notNull().default(0),
    position: int('position').notNull().default(0),
    managed: int('managed').notNull().default(0),
    deleted: int('deleted').notNull().default(0),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('guild_roles_guild_idx').on(table.guildId)],
);

export const guildSettings = mysqlTable('guild_settings', {
  guildId: varchar('guild_id', { length: 32 })
    .primaryKey()
    .references(() => guilds.id, { onDelete: 'cascade' }),
  trackMessages: int('track_messages').notNull().default(1),
  trackVoice: int('track_voice').notNull().default(1),
  trackReactions: int('track_reactions').notNull().default(1),
  trackInvites: int('track_invites').notNull().default(1),
  ignoreAfkVoice: int('ignore_afk_voice').notNull().default(1),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
});

export const guildIgnoredChannels = mysqlTable(
  'guild_ignored_channels',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    channelId: varchar('channel_id', { length: 32 }).notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.channelId] }),
    index('guild_ignored_channels_guild_idx').on(table.guildId),
  ],
);

export const guildIgnoredRoles = mysqlTable(
  'guild_ignored_roles',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    roleId: varchar('role_id', { length: 32 }).notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.roleId] }),
    index('guild_ignored_roles_guild_idx').on(table.guildId),
  ],
);

export const guildAdminRoles = mysqlTable(
  'guild_admin_roles',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    roleId: varchar('role_id', { length: 32 }).notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.roleId] }),
    index('guild_admin_roles_guild_idx').on(table.guildId),
  ],
);

export const dailyEmojiReactions = mysqlTable(
  'daily_emoji_reactions',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 32 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: varchar('channel_id', { length: 32 })
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    dayBucket: varchar('day_bucket', { length: 10 }).notNull(),
    emojiKey: varchar('emoji_key', { length: 128 }).notNull(),
    emojiName: varchar('emoji_name', { length: 128 }).notNull(),
    emojiId: varchar('emoji_id', { length: 32 }),
    animated: int('animated').notNull().default(0),
    count: int('count').notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [table.guildId, table.userId, table.channelId, table.dayBucket, table.emojiKey],
    }),
    index('daily_emoji_guild_day_idx').on(table.guildId, table.dayBucket),
    index('daily_emoji_user_day_idx').on(table.guildId, table.userId, table.dayBucket),
    index('daily_emoji_channel_day_idx').on(table.guildId, table.channelId, table.dayBucket),
  ],
);

export const monthlyEmojiReactions = mysqlTable(
  'monthly_emoji_reactions',
  {
    guildId: varchar('guild_id', { length: 32 })
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    monthBucket: varchar('month_bucket', { length: 7 }).notNull(),
    emojiKey: varchar('emoji_key', { length: 128 }).notNull(),
    emojiName: varchar('emoji_name', { length: 128 }).notNull(),
    emojiId: varchar('emoji_id', { length: 32 }),
    animated: int('animated').notNull().default(0),
    count: int('count').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.monthBucket, table.emojiKey] }),
    index('monthly_emoji_guild_idx').on(table.guildId, table.monthBucket),
  ],
);

export const guildBlocklist = mysqlTable('guild_blocklist', {
  guildId: varchar('guild_id', { length: 32 }).primaryKey(),
  reason: varchar('reason', { length: 255 }),
  blockedBy: varchar('blocked_by', { length: 32 }).notNull(),
  blockedAt: bigint('blocked_at', { mode: 'number' }).notNull(),
});

export const webSessions = mysqlTable(
  'web_sessions',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: varchar('user_id', { length: 32 }).notNull(),
    payload: mediumtext('payload').notNull(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('web_sessions_user_idx').on(table.userId),
    index('web_sessions_expires_idx').on(table.expiresAt),
  ],
);
