import type { StatsRepository } from '@candystats/db';
import type {
  ActivityPoint,
  ChannelStatsEntry,
  CompactionRunRecord,
  GuildOverviewStats,
  GuildRecord,
  HeatmapCell,
  LeaderboardResult,
  MemberGrowthPoint,
  TimeRange,
  UserGuildStats,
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
  sortBy: 'messages' | 'voice';
  channelType: 'all' | 'text' | 'voice';
  personal: {
    stats: UserGuildStats | null;
    series: ActivityPoint[];
    topChannels: ChannelStatsEntry[];
  };
  server: {
    overview: GuildOverviewStats;
    series: ActivityPoint[];
    heatmap: HeatmapCell[];
    leaderboard: LeaderboardResult;
    channels: ChannelStatsEntry[];
    growth: MemberGrowthPoint[];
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

export async function loadDashboardPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  range?: TimeRange;
  sortBy?: 'messages' | 'voice';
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

  const guild = await repo.getGuildById(guildId);
  if (!guild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }

  const [personalStats, personalSeries, personalChannels] = await Promise.all([
    repo.getUserGuildStats(guildId, session.user.id, range, now),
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
        series: personalSeries,
        topChannels: personalChannels,
      },
      server: null,
    };
  }

  const [overview, series, heatmap, leaderboard, channels, growth, compactionRuns] =
    await Promise.all([
      repo.getGuildOverview(guildId, range, now),
      repo.getGuildActivitySeries(guildId, range, now),
      repo.getGuildHourlyHeatmap(guildId, 30, now),
      repo.getGuildLeaderboard(guildId, { sortBy, range, limit: 50, now }),
      repo.getGuildChannelBreakdown(guildId, { range, type: channelType, limit: 20, now }),
      repo.getMemberGrowthSeries(guildId, range, now),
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
      series: personalSeries,
      topChannels: personalChannels,
    },
    server: {
      overview,
      series,
      heatmap,
      leaderboard,
      channels,
      growth,
      compactionRuns,
    },
  };
}
