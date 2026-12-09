export type Locale = 'en' | 'cs';

export interface GuildRecord {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number;
  locale: Locale;
  joinedAt: number;
  updatedAt: number;
}

export interface UserRecord {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  isBot: boolean;
  updatedAt: number;
}

export interface ChannelRecord {
  id: string;
  guildId: string;
  name: string;
  type: number;
  parentId: string | null;
  deleted: boolean;
  updatedAt: number;
}

export interface GuildOverviewStats {
  guildId: string;
  range: import('./time.js').TimeRange;
  totalMessages: number;
  totalWords: number;
  totalAttachments: number;
  totalReactions: number;
  totalVoiceMinutes: number;
  activeUsers: number;
  activeChannels: number;
  avgMessagesPerDay: number;
  avgVoiceMinutesPerDay: number;
}

export interface ActivityPoint {
  bucket: string;
  messages: number;
  words: number;
  attachments: number;
  reactions: number;
  voiceMinutes: number;
}

export interface HeatmapCell {
  /** UTC day of week: 0 (Sunday) .. 6 (Saturday). */
  dayOfWeek: number;
  /** UTC hour: 0 .. 23. */
  hour: number;
  messages: number;
  voiceMinutes: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  messageCount: number;
  wordCount: number;
  attachmentCount: number;
  reactionCount: number;
  voiceMinutes: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
}

export type LeaderboardSortBy = 'messages' | 'voice' | 'reactions';

export interface LeaderboardResult {
  guildId: string;
  sortBy: LeaderboardSortBy;
  range: import('./time.js').TimeRange;
  totalCount: number;
  entries: LeaderboardEntry[];
}

export interface ChannelStatsEntry {
  channelId: string;
  name: string;
  type: number;
  deleted: boolean;
  messageCount: number;
  wordCount: number;
  attachmentCount: number;
  reactionCount: number;
  voiceMinutes: number;
  sharePercent: number;
}

export interface UserGuildStats {
  guildId: string;
  userId: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  range: import('./time.js').TimeRange;
  messageCount: number;
  wordCount: number;
  attachmentCount: number;
  reactionGivenCount: number;
  voiceMinutes: number;
  voiceSessionCount: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  messageRank: number | null;
  voiceRank: number | null;
  totalRankedUsers: number;
  favoriteTextChannel: ChannelStatsEntry | null;
  favoriteVoiceChannel: ChannelStatsEntry | null;
  lastMessageAt: number | null;
  lastVoiceAt: number | null;
}

export interface MemberGrowthPoint {
  day: string;
  joins: number;
  leaves: number;
  net: number;
}

export interface CompactionPolicy {
  hourlyRetentionDays: number;
  dailyRetentionDays: number;
}

export interface CompactionResult {
  ranAt: number;
  hourlyCutoff: string;
  dailyCutoff: string;
  hourlyRowsPruned: number;
  dailyRowsCompacted: number;
  monthlyRowsUpserted: number;
  durationMs: number;
}

export interface CompactionRunRecord extends CompactionResult {
  id: number;
}

export interface ChannelDetailStats {
  guildId: string;
  channel: ChannelRecord;
  range: import('./time.js').TimeRange;
  totalMessages: number;
  totalWords: number;
  totalAttachments: number;
  totalReactions: number;
  totalVoiceMinutes: number;
  activeUsers: number;
  avgMessagesPerDay: number;
  avgVoiceMinutesPerDay: number;
  shareOfGuildMessages: number;
  shareOfGuildVoice: number;
}

export interface UserChannelStats {
  guildId: string;
  userId: string;
  channel: ChannelRecord;
  range: import('./time.js').TimeRange;
  messageCount: number;
  wordCount: number;
  attachmentCount: number;
  reactionCount: number;
  voiceMinutes: number;
  activeDays: number;
}
