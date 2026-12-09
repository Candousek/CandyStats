import type { StatsRepository } from '@candystats/db';
import type {
  ActivityPoint,
  ChannelDetailDeltas,
  ChannelDetailStats,
  ChannelRecord,
  ChannelStatsEntry,
  CompactionRunRecord,
  GuildInviteSummary,
  GuildOverviewDeltas,
  GuildOverviewStats,
  GuildRecord,
  HeatmapCell,
  LeaderboardResult,
  LeaderboardSortBy,
  MemberGrowthPoint,
  TimeRange,
  UserChannelStats,
  UserGuildStats,
  UserStatsDeltas,
} from '@candystats/shared';
import type { UserSession } from './session.js';

export class AccessError extends Error {
  constructor(
    public readonly statusCode: 401 | 403 | 404,
    message: string,
  ) {
    super(message);
    this.name = 'AccessError';
  }
}

export interface DashboardPayload {
  role: 'admin' | 'member';
  guild: GuildRecord;
  range: TimeRange;
  sortBy: LeaderboardSortBy;
  channelType: 'all' | 'text' | 'voice';
  personal: {
    stats: UserGuildStats | null;
    deltas: UserStatsDeltas | null;
    series: ActivityPoint[];
    topChannels: ChannelStatsEntry[];
  };
  server: {
    overview: GuildOverviewStats;
    deltas: GuildOverviewDeltas | null;
    series: ActivityPoint[];
    heatmap: HeatmapCell[];
    leaderboard: LeaderboardResult;
    channels: ChannelStatsEntry[];
    growth: MemberGrowthPoint[];
    invites: GuildInviteSummary;
    compactionRuns: CompactionRunRecord[];
  } | null;
}

const VALID_RANGES = new Set<TimeRange>(['7d', '30d', '90d', '1y', 'all']);

export function parseRangeParam(raw: string | null | undefined, fallback: TimeRange = '30d'): TimeRange {
  if (raw && VALID_RANGES.has(raw as TimeRange)) {
    return raw as TimeRange;
  }
  return fallback;
}

export function parseSortByParam(
  raw: string | null | undefined,
  fallback: LeaderboardSortBy = 'messages',
): LeaderboardSortBy {
  if (raw === 'messages' || raw === 'voice' || raw === 'reactions') {
    return raw;
  }
  return fallback;
}

export async function loadDashboardPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  range?: TimeRange;
  sortBy?: LeaderboardSortBy;
  channelType?: 'all' | 'text' | 'voice';
  now?: Date;
}): Promise<DashboardPayload> {
  const {
    repo,
    session,
    guildId,
    range = '30d',
    sortBy = 'messages',
    channelType = 'all',
    now = new Date(),
  } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild) {
    throw new AccessError(403, 'You do not have access to this server.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }
  const guild: GuildRecord = {
    ...dbGuild,
    icon: dbGuild.icon ?? sessionGuild.icon,
  };

  const [personalStats, personalDeltas, personalSeries, personalChannels] = await Promise.all([
    repo.getUserGuildStats(guildId, session.user.id, range, now),
    repo.getUserGuildDeltas(guildId, session.user.id, range, now),
    repo.getUserActivitySeries(guildId, session.user.id, range, now),
    repo.getUserTopChannels(guildId, session.user.id, range, 10, now),
  ]);

  if (!sessionGuild.isAdmin) {
    return {
      role: 'member',
      guild,
      range,
      sortBy,
      channelType,
      personal: {
        stats: personalStats,
        deltas: personalDeltas,
        series: personalSeries,
        topChannels: personalChannels,
      },
      server: null,
    };
  }

  const [
    overview,
    deltas,
    series,
    heatmap,
    leaderboard,
    channels,
    growth,
    invites,
    compactionRuns,
  ] = await Promise.all([
    repo.getGuildOverview(guildId, range, now),
    repo.getGuildOverviewDeltas(guildId, range, now),
    repo.getGuildActivitySeries(guildId, range, now),
    repo.getGuildHourlyHeatmap(guildId, 30, now),
    repo.getGuildLeaderboard(guildId, { sortBy, range, limit: 50, now }),
    repo.getGuildChannelBreakdown(guildId, { range, type: channelType, limit: 20, now }),
    repo.getMemberGrowthSeries(guildId, range, now),
    repo.getGuildInviteSummary(guildId, range, now),
    repo.getRecentCompactionRuns(5),
  ]);

  return {
    role: 'admin',
    guild,
    range,
    sortBy,
    channelType,
    personal: {
      stats: personalStats,
      deltas: personalDeltas,
      series: personalSeries,
      topChannels: personalChannels,
    },
    server: {
      overview,
      deltas,
      series,
      heatmap,
      leaderboard,
      channels,
      growth,
      invites,
      compactionRuns,
    },
  };
}

export interface UserDetailPayload {
  role: 'admin' | 'member';
  guild: GuildRecord;
  range: TimeRange;
  userStats: UserGuildStats;
  deltas: UserStatsDeltas | null;
  series: ActivityPoint[];
  topChannels: ChannelStatsEntry[];
}

export async function loadUserDetailPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  userId: string;
  range?: TimeRange;
  now?: Date;
}): Promise<UserDetailPayload> {
  const { repo, session, guildId, userId, range = '30d', now = new Date() } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild) {
    throw new AccessError(403, 'You do not have access to this server.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }
  const guild: GuildRecord = {
    ...dbGuild,
    icon: dbGuild.icon ?? sessionGuild.icon,
  };

  if (!sessionGuild.isAdmin && userId !== session.user.id) {
    throw new AccessError(403, 'You can only view your own statistics on this server.');
  }

  const [userStats, deltas, series, topChannels] = await Promise.all([
    repo.getUserGuildStats(guildId, userId, range, now),
    repo.getUserGuildDeltas(guildId, userId, range, now),
    repo.getUserActivitySeries(guildId, userId, range, now),
    repo.getUserTopChannels(guildId, userId, range, 15, now),
  ]);

  if (!userStats) {
    throw new AccessError(404, 'User statistics were not found on this server.');
  }

  return {
    role: sessionGuild.isAdmin ? 'admin' : 'member',
    guild,
    range,
    userStats,
    deltas,
    series,
    topChannels,
  };
}

export interface ChannelDetailPayload {
  role: 'admin' | 'member';
  guild: GuildRecord;
  channel: ChannelRecord;
  range: TimeRange;
  sortBy: LeaderboardSortBy;
  personal: {
    stats: UserChannelStats | null;
    series: ActivityPoint[];
  };
  server: {
    details: ChannelDetailStats;
    deltas: ChannelDetailDeltas | null;
    series: ActivityPoint[];
    heatmap: HeatmapCell[];
    topUsers: LeaderboardResult;
  } | null;
}

export async function loadChannelDetailPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  channelId: string;
  range?: TimeRange;
  sortBy?: LeaderboardSortBy;
  now?: Date;
}): Promise<ChannelDetailPayload> {
  const {
    repo,
    session,
    guildId,
    channelId,
    range = '30d',
    sortBy = 'messages',
    now = new Date(),
  } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild) {
    throw new AccessError(403, 'You do not have access to this server.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }
  const guild: GuildRecord = {
    ...dbGuild,
    icon: dbGuild.icon ?? sessionGuild.icon,
  };

  const channel = await repo.getChannelById(guildId, channelId);
  if (!channel) {
    throw new AccessError(404, 'Channel not found on this server.');
  }

  const [personalStats, personalSeries] = await Promise.all([
    repo.getUserChannelStats(guildId, session.user.id, channelId, range, now),
    repo.getUserChannelActivitySeries(guildId, session.user.id, channelId, range, now),
  ]);

  if (!sessionGuild.isAdmin) {
    return {
      role: 'member',
      guild,
      channel,
      range,
      sortBy,
      personal: {
        stats: personalStats,
        series: personalSeries,
      },
      server: null,
    };
  }

  const [details, deltas, series, heatmap, topUsers] = await Promise.all([
    repo.getChannelDetails(guildId, channelId, range, now),
    repo.getChannelDetailsDeltas(guildId, channelId, range, now),
    repo.getChannelActivitySeries(guildId, channelId, range, now),
    repo.getChannelHourlyHeatmap(guildId, channelId, 30, now),
    repo.getChannelTopUsers(guildId, channelId, { sortBy, range, limit: 50, now }),
  ]);

  if (!details) {
    throw new AccessError(404, 'Channel not found on this server.');
  }

  return {
    role: 'admin',
    guild,
    channel,
    range,
    sortBy,
    personal: {
      stats: personalStats,
      series: personalSeries,
    },
    server: {
      details,
      deltas,
      series,
      heatmap,
      topUsers,
    },
  };
}
