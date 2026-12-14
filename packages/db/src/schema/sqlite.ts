import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const guilds = sqliteTable('guilds', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  icon: text('icon'),
  memberCount: integer('member_count').notNull().default(0),
  locale: text('locale').notNull().default('en'),
  botPresent: integer('bot_present').notNull().default(1),
  leaveRequestedAt: integer('leave_requested_at'),
  joinedAt: integer('joined_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull(),
  globalName: text('global_name'),
  avatar: text('avatar'),
  isBot: integer('is_bot').notNull().default(0),
  updatedAt: integer('updated_at').notNull(),
});

export const channels = sqliteTable(
  'channels',
  {
    id: text('id').primaryKey(),
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: integer('type').notNull().default(0),
    parentId: text('parent_id'),
    deleted: integer('deleted').notNull().default(0),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('channels_guild_idx').on(table.guildId)],
);

export const guildMembers = sqliteTable(
  'guild_members',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageCount: integer('message_count').notNull().default(0),
    wordCount: integer('word_count').notNull().default(0),
    attachmentCount: integer('attachment_count').notNull().default(0),
    reactionGivenCount: integer('reaction_given_count').notNull().default(0),
    voiceMinutes: integer('voice_minutes').notNull().default(0),
    voiceSessionCount: integer('voice_session_count').notNull().default(0),
    activeDays: integer('active_days').notNull().default(0),
    currentStreak: integer('current_streak').notNull().default(0),
    longestStreak: integer('longest_streak').notNull().default(0),
    lastActiveDay: text('last_active_day'),
    lastMessageAt: integer('last_message_at'),
    lastVoiceAt: integer('last_voice_at'),
    firstSeenAt: integer('first_seen_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId] }),
    index('guild_members_msg_idx').on(table.guildId, table.messageCount),
    index('guild_members_voice_idx').on(table.guildId, table.voiceMinutes),
  ],
);

export const channelTotals = sqliteTable(
  'channel_totals',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    messageCount: integer('message_count').notNull().default(0),
    wordCount: integer('word_count').notNull().default(0),
    attachmentCount: integer('attachment_count').notNull().default(0),
    voiceMinutes: integer('voice_minutes').notNull().default(0),
    lastActivityAt: integer('last_activity_at'),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.channelId] })],
);

export const hourlyActivity = sqliteTable(
  'hourly_activity',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    hourBucket: text('hour_bucket').notNull(),
    messageCount: integer('message_count').notNull().default(0),
    wordCount: integer('word_count').notNull().default(0),
    attachmentCount: integer('attachment_count').notNull().default(0),
    reactionCount: integer('reaction_count').notNull().default(0),
    voiceMinutes: integer('voice_minutes').notNull().default(0),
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

export const dailyActivity = sqliteTable(
  'daily_activity',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    dayBucket: text('day_bucket').notNull(),
    messageCount: integer('message_count').notNull().default(0),
    wordCount: integer('word_count').notNull().default(0),
    attachmentCount: integer('attachment_count').notNull().default(0),
    reactionCount: integer('reaction_count').notNull().default(0),
    voiceMinutes: integer('voice_minutes').notNull().default(0),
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

export const monthlyGuildStats = sqliteTable(
  'monthly_guild_stats',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    monthBucket: text('month_bucket').notNull(),
    messageCount: integer('message_count').notNull().default(0),
    wordCount: integer('word_count').notNull().default(0),
    attachmentCount: integer('attachment_count').notNull().default(0),
    reactionCount: integer('reaction_count').notNull().default(0),
    voiceMinutes: integer('voice_minutes').notNull().default(0),
    activeUsers: integer('active_users').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.monthBucket] })],
);

export const monthlyUserStats = sqliteTable(
  'monthly_user_stats',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    monthBucket: text('month_bucket').notNull(),
    messageCount: integer('message_count').notNull().default(0),
    wordCount: integer('word_count').notNull().default(0),
    attachmentCount: integer('attachment_count').notNull().default(0),
    reactionCount: integer('reaction_count').notNull().default(0),
    voiceMinutes: integer('voice_minutes').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId, table.monthBucket] }),
    index('monthly_user_guild_month_idx').on(table.guildId, table.monthBucket),
  ],
);

export const activeVoiceSessions = sqliteTable(
  'active_voice_sessions',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    joinedAt: integer('joined_at').notNull(),
    lastFlushedAt: integer('last_flushed_at').notNull(),
    isMuted: integer('is_muted').notNull().default(0),
    isDeafened: integer('is_deafened').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.userId] })],
);

export const memberEvents = sqliteTable(
  'member_events',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    dayBucket: text('day_bucket').notNull(),
    joins: integer('joins').notNull().default(0),
    leaves: integer('leaves').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.dayBucket] })],
);

export const compactionRuns = sqliteTable('compaction_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ranAt: integer('ran_at').notNull(),
  hourlyCutoff: text('hourly_cutoff').notNull(),
  dailyCutoff: text('daily_cutoff').notNull(),
  hourlyRowsPruned: integer('hourly_rows_pruned').notNull(),
  dailyRowsCompacted: integer('daily_rows_compacted').notNull(),
  monthlyRowsUpserted: integer('monthly_rows_upserted').notNull(),
  durationMs: integer('duration_ms').notNull(),
});

export const guildInvites = sqliteTable(
  'guild_invites',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    inviterId: text('inviter_id').references(() => users.id, { onDelete: 'set null' }),
    channelId: text('channel_id').references(() => channels.id, { onDelete: 'set null' }),
    uses: integer('uses').notNull().default(0),
    maxUses: integer('max_uses').notNull().default(0),
    temporary: integer('temporary').notNull().default(0),
    deleted: integer('deleted').notNull().default(0),
    createdAt: integer('created_at'),
    expiresAt: integer('expires_at'),
    lastUsedAt: integer('last_used_at'),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.code] }),
    index('guild_invites_uses_idx').on(table.guildId, table.uses),
    index('guild_invites_inviter_idx').on(table.guildId, table.inviterId),
  ],
);

export const inviteJoins = sqliteTable(
  'invite_joins',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    inviteCode: text('invite_code').notNull(),
    inviterId: text('inviter_id').references(() => users.id, { onDelete: 'set null' }),
    joinedAt: integer('joined_at').notNull(),
    dayBucket: text('day_bucket').notNull(),
  },
  (table) => [
    index('invite_joins_guild_day_idx').on(table.guildId, table.dayBucket),
    index('invite_joins_code_idx').on(table.guildId, table.inviteCode),
    index('invite_joins_inviter_idx').on(table.guildId, table.inviterId),
  ],
);

export const guildRoles = sqliteTable(
  'guild_roles',
  {
    id: text('id').primaryKey(),
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: integer('color').notNull().default(0),
    position: integer('position').notNull().default(0),
    managed: integer('managed').notNull().default(0),
    deleted: integer('deleted').notNull().default(0),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('guild_roles_guild_idx').on(table.guildId)],
);

export const guildSettings = sqliteTable('guild_settings', {
  guildId: text('guild_id')
    .primaryKey()
    .references(() => guilds.id, { onDelete: 'cascade' }),
  trackMessages: integer('track_messages').notNull().default(1),
  trackVoice: integer('track_voice').notNull().default(1),
  trackReactions: integer('track_reactions').notNull().default(1),
  trackInvites: integer('track_invites').notNull().default(1),
  ignoreAfkVoice: integer('ignore_afk_voice').notNull().default(1),
  updatedAt: integer('updated_at').notNull(),
});

export const guildIgnoredChannels = sqliteTable(
  'guild_ignored_channels',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    channelId: text('channel_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.channelId] }),
    index('guild_ignored_channels_guild_idx').on(table.guildId),
  ],
);

export const guildIgnoredRoles = sqliteTable(
  'guild_ignored_roles',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    roleId: text('role_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.roleId] }),
    index('guild_ignored_roles_guild_idx').on(table.guildId),
  ],
);

export const guildAdminRoles = sqliteTable(
  'guild_admin_roles',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    roleId: text('role_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.roleId] }),
    index('guild_admin_roles_guild_idx').on(table.guildId),
  ],
);

export const dailyEmojiReactions = sqliteTable(
  'daily_emoji_reactions',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channelId: text('channel_id')
      .notNull()
      .references(() => channels.id, { onDelete: 'cascade' }),
    dayBucket: text('day_bucket').notNull(),
    emojiKey: text('emoji_key').notNull(),
    emojiName: text('emoji_name').notNull(),
    emojiId: text('emoji_id'),
    animated: integer('animated').notNull().default(0),
    count: integer('count').notNull().default(0),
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

export const monthlyEmojiReactions = sqliteTable(
  'monthly_emoji_reactions',
  {
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    monthBucket: text('month_bucket').notNull(),
    emojiKey: text('emoji_key').notNull(),
    emojiName: text('emoji_name').notNull(),
    emojiId: text('emoji_id'),
    animated: integer('animated').notNull().default(0),
    count: integer('count').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.monthBucket, table.emojiKey] }),
    index('monthly_emoji_guild_idx').on(table.guildId, table.monthBucket),
  ],
);

export const guildBlocklist = sqliteTable('guild_blocklist', {
  guildId: text('guild_id').primaryKey(),
  reason: text('reason'),
  blockedBy: text('blocked_by').notNull(),
  blockedAt: integer('blocked_at').notNull(),
});

export const webSessions = sqliteTable(
  'web_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    payload: text('payload').notNull(),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('web_sessions_user_idx').on(table.userId),
    index('web_sessions_expires_idx').on(table.expiresAt),
  ],
);
