import type { StatsRepository } from '@candystats/db';
import type {
  ActivityPoint,
  ChannelDetailDeltas,
  ChannelDetailStats,
  ChannelRecord,
  ChannelStatsEntry,
  CompactionRunRecord,
  GuildChannelOption,
  GuildInviteSummary,
  GuildOverviewDeltas,
  GuildOverviewStats,
  GuildRecord,
  GuildRoleEntry,
  GuildSettings,
  HeatmapCell,
  LeaderboardResult,
  LeaderboardSortBy,
  MemberGrowthPoint,
  TimeRange,
  TopEmojiEntry,
  UpdateGuildSettingsInput,
  UserChannelStats,
  UserGuildStats,
  UserStatsDeltas,
} from '@candystats/shared';
import {
  isCustomTimeRange,
  isPresetTimeRange,
  parseCustomTimeRange,
} from '@candystats/shared';
import { fetchGuildMemberRoleIds } from './discord-oauth.js';
import type { SessionGuild, UserSession } from './session.js';

export type MemberRolesResolver = (guildId: string, userId: string) => Promise<string[]>;

export interface GuildAccessLevel {
  canViewServer: boolean;
  canManageSettings: boolean;
}

export async function resolveGuildAccess(options: {
  repo: StatsRepository;
  session: UserSession;
  sessionGuild: SessionGuild;
  resolveMemberRoleIds?: MemberRolesResolver;
}): Promise<GuildAccessLevel> {
  const { repo, session, sessionGuild, resolveMemberRoleIds } = options;
  if (sessionGuild.isAdmin) {
    return { canViewServer: true, canManageSettings: true };
  }

  const adminRoleIds = await repo.getGuildAdminRoleIds(sessionGuild.id);
  if (adminRoleIds.length === 0) {
    return { canViewServer: false, canManageSettings: false };
  }

  const memberRoles = await (resolveMemberRoleIds ?? fetchGuildMemberRoleIds)(
    sessionGuild.id,
    session.user.id,
  );
  const hasAdminRole = memberRoles.some((id) => adminRoleIds.includes(id));
  return { canViewServer: hasAdminRole, canManageSettings: false };
}

export class AccessError extends Error {
  constructor(
    public readonly statusCode: 400 | 401 | 403 | 404,
    message: string,
  ) {
    super(message);
    this.name = 'AccessError';
  }
}

export interface GuildSettingsPayload {
  settings: GuildSettings;
  channels: GuildChannelOption[];
  roles: GuildRoleEntry[];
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
    topEmojis: TopEmojiEntry[];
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
    topEmojis: TopEmojiEntry[];
    compactionRuns: CompactionRunRecord[];
  } | null;
  settingsPayload: GuildSettingsPayload | null;
}

export function parseRangeParam(
  raw: string | null | undefined,
  fallback: TimeRange = '30d',
  from?: string | null,
  to?: string | null,
): TimeRange {
  if (from && to) {
    const candidate = `custom:${from.trim()}:${to.trim()}`;
    if (parseCustomTimeRange(candidate)) {
      return candidate as TimeRange;
    }
  }
  if (raw) {
    const trimmed = raw.trim();
    if (isPresetTimeRange(trimmed) || isCustomTimeRange(trimmed)) {
      return trimmed;
    }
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
  resolveMemberRoleIds?: MemberRolesResolver;
}): Promise<DashboardPayload> {
  const {
    repo,
    session,
    guildId,
    range = '30d',
    sortBy = 'messages',
    channelType = 'all',
    now = new Date(),
    resolveMemberRoleIds,
  } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild) {
    throw new AccessError(403, 'You do not have access to this server.');
  }

  if (await repo.isGuildBlocked(guildId)) {
    throw new AccessError(403, 'This server has been disabled by the bot administrator.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }
  const guild: GuildRecord = {
    ...dbGuild,
    icon: dbGuild.icon ?? sessionGuild.icon,
  };

  const access = await resolveGuildAccess({
    repo,
    session,
    sessionGuild,
    resolveMemberRoleIds,
  });

  const [personalStats, personalDeltas, personalSeries, personalChannels, personalEmojis] = await Promise.all([
    repo.getUserGuildStats(guildId, session.user.id, range, now),
    repo.getUserGuildDeltas(guildId, session.user.id, range, now),
    repo.getUserActivitySeries(guildId, session.user.id, range, now),
    repo.getUserTopChannels(guildId, session.user.id, range, 10, now),
    repo.getUserTopEmojis(guildId, session.user.id, range, 10, now),
  ]);

  if (!access.canViewServer) {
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
        topEmojis: personalEmojis,
      },
      server: null,
      settingsPayload: null,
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
    topEmojis,
    compactionRuns,
    settingsPayload,
  ] = await Promise.all([
    repo.getGuildOverview(guildId, range, now),
    repo.getGuildOverviewDeltas(guildId, range, now),
    repo.getGuildActivitySeries(guildId, range, now),
    repo.getGuildHourlyHeatmap(guildId, 30, now),
    repo.getGuildLeaderboard(guildId, { sortBy, range, limit: 50, now }),
    repo.getGuildChannelBreakdown(guildId, { range, type: channelType, limit: 20, now }),
    repo.getMemberGrowthSeries(guildId, range, now),
    repo.getGuildInviteSummary(guildId, range, now),
    repo.getGuildTopEmojis(guildId, range, 12, now),
    repo.getRecentCompactionRuns(5),
    access.canManageSettings
      ? Promise.all([
          repo.getGuildSettings(guildId),
          repo.getGuildChannels(guildId),
          repo.getGuildRoles(guildId),
        ]).then(([settings, guildChannels, guildRoles]) => ({
          settings,
          channels: guildChannels,
          roles: guildRoles,
        }))
      : Promise.resolve(null),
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
      topEmojis: personalEmojis,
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
      topEmojis,
      compactionRuns,
    },
    settingsPayload,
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
  topEmojis: TopEmojiEntry[];
}

export async function loadUserDetailPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  userId: string;
  range?: TimeRange;
  now?: Date;
  resolveMemberRoleIds?: MemberRolesResolver;
}): Promise<UserDetailPayload> {
  const {
    repo,
    session,
    guildId,
    userId,
    range = '30d',
    now = new Date(),
    resolveMemberRoleIds,
  } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild) {
    throw new AccessError(403, 'You do not have access to this server.');
  }

  if (await repo.isGuildBlocked(guildId)) {
    throw new AccessError(403, 'This server has been disabled by the bot administrator.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }
  const guild: GuildRecord = {
    ...dbGuild,
    icon: dbGuild.icon ?? sessionGuild.icon,
  };

  const access = await resolveGuildAccess({
    repo,
    session,
    sessionGuild,
    resolveMemberRoleIds,
  });

  if (!access.canViewServer && userId !== session.user.id) {
    throw new AccessError(403, 'You can only view your own statistics on this server.');
  }

  const [userStats, deltas, series, topChannels, topEmojis] = await Promise.all([
    repo.getUserGuildStats(guildId, userId, range, now),
    repo.getUserGuildDeltas(guildId, userId, range, now),
    repo.getUserActivitySeries(guildId, userId, range, now),
    repo.getUserTopChannels(guildId, userId, range, 15, now),
    repo.getUserTopEmojis(guildId, userId, range, 10, now),
  ]);

  if (!userStats) {
    throw new AccessError(404, 'User statistics were not found on this server.');
  }

  return {
    role: access.canViewServer ? 'admin' : 'member',
    guild,
    range,
    userStats,
    deltas,
    series,
    topChannels,
    topEmojis,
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
    topEmojis: TopEmojiEntry[];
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
  resolveMemberRoleIds?: MemberRolesResolver;
}): Promise<ChannelDetailPayload> {
  const {
    repo,
    session,
    guildId,
    channelId,
    range = '30d',
    sortBy = 'messages',
    now = new Date(),
    resolveMemberRoleIds,
  } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild) {
    throw new AccessError(403, 'You do not have access to this server.');
  }

  if (await repo.isGuildBlocked(guildId)) {
    throw new AccessError(403, 'This server has been disabled by the bot administrator.');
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

  const access = await resolveGuildAccess({
    repo,
    session,
    sessionGuild,
    resolveMemberRoleIds,
  });

  const [personalStats, personalSeries] = await Promise.all([
    repo.getUserChannelStats(guildId, session.user.id, channelId, range, now),
    repo.getUserChannelActivitySeries(guildId, session.user.id, channelId, range, now),
  ]);

  if (!access.canViewServer) {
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

  const [details, deltas, series, heatmap, topUsers, topEmojis] = await Promise.all([
    repo.getChannelDetails(guildId, channelId, range, now),
    repo.getChannelDetailsDeltas(guildId, channelId, range, now),
    repo.getChannelActivitySeries(guildId, channelId, range, now),
    repo.getChannelHourlyHeatmap(guildId, channelId, 30, now),
    repo.getChannelTopUsers(guildId, channelId, { sortBy, range, limit: 50, now }),
    repo.getChannelTopEmojis(guildId, channelId, range, 10, now),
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
      topEmojis,
    },
  };
}

const SNOWFLAKE_RE = /^\d{5,32}$/;

function validateSnowflakeList(raw: unknown, field: string): string[] {
  if (!Array.isArray(raw)) {
    throw new AccessError(400, `${field} must be an array of Discord IDs.`);
  }
  if (raw.length > 200) {
    throw new AccessError(400, `${field} cannot exceed 200 entries.`);
  }
  const normalized: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      throw new AccessError(400, `${field} entries must be strings.`);
    }
    const trimmed = item.trim();
    if (!SNOWFLAKE_RE.test(trimmed)) {
      throw new AccessError(400, `Invalid Discord ID in ${field}: "${trimmed}".`);
    }
    if (!normalized.includes(trimmed)) {
      normalized.push(trimmed);
    }
  }
  return normalized;
}

export function validateGuildSettingsPatch(raw: unknown): UpdateGuildSettingsInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AccessError(400, 'Settings payload must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const patch: UpdateGuildSettingsInput = {};

  if (obj.locale !== undefined) {
    if (obj.locale !== 'en' && obj.locale !== 'cs') {
      throw new AccessError(400, 'locale must be "en" or "cs".');
    }
    patch.locale = obj.locale;
  }

  const boolFields = [
    'trackMessages',
    'trackVoice',
    'trackReactions',
    'trackInvites',
    'ignoreAfkVoice',
  ] as const;

  for (const key of boolFields) {
    if (obj[key] !== undefined) {
      if (typeof obj[key] !== 'boolean') {
        throw new AccessError(400, `${key} must be a boolean.`);
      }
      patch[key] = obj[key];
    }
  }

  if (obj.ignoredChannelIds !== undefined) {
    patch.ignoredChannelIds = validateSnowflakeList(obj.ignoredChannelIds, 'ignoredChannelIds');
  }

  if (obj.ignoredRoleIds !== undefined) {
    patch.ignoredRoleIds = validateSnowflakeList(obj.ignoredRoleIds, 'ignoredRoleIds');
  }

  if (obj.adminRoleIds !== undefined) {
    patch.adminRoleIds = validateSnowflakeList(obj.adminRoleIds, 'adminRoleIds');
  }

  return patch;
}

export async function loadGuildSettingsPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
}): Promise<GuildSettingsPayload> {
  const { repo, session, guildId } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild || !sessionGuild.isAdmin) {
    throw new AccessError(403, 'Only server administrators can manage server settings.');
  }

  if (await repo.isGuildBlocked(guildId)) {
    throw new AccessError(403, 'This server has been disabled by the bot administrator.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }

  const [settings, channels, roles] = await Promise.all([
    repo.getGuildSettings(guildId),
    repo.getGuildChannels(guildId),
    repo.getGuildRoles(guildId),
  ]);

  return { settings, channels, roles };
}

export async function saveGuildSettingsPayload(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  input: unknown;
  now?: number;
}): Promise<GuildSettingsPayload> {
  const { repo, session, guildId, input, now } = options;

  const sessionGuild = session.guilds.find((g) => g.id === guildId);
  if (!sessionGuild || !sessionGuild.isAdmin) {
    throw new AccessError(403, 'Only server administrators can manage server settings.');
  }

  if (await repo.isGuildBlocked(guildId)) {
    throw new AccessError(403, 'This server has been disabled by the bot administrator.');
  }

  const dbGuild = await repo.getGuildById(guildId);
  if (!dbGuild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }

  const patch = validateGuildSettingsPatch(input);
  const settings = await repo.updateGuildSettings(guildId, patch, now);
  const [channels, roles] = await Promise.all([
    repo.getGuildChannels(guildId),
    repo.getGuildRoles(guildId),
  ]);

  return { settings, channels, roles };
}
