import type { StatsRepository } from '@candystats/db';
import { formatTimeRangeFilename, type LeaderboardSortBy, type TimeRange } from '@candystats/shared';
import { AccessError, type MemberRolesResolver, resolveGuildAccess } from './rbac.js';
import type { UserSession } from './session.js';

export type ExportDataset = 'leaderboard' | 'channels' | 'activity' | 'invites' | 'personal';
export type ExportFormat = 'csv' | 'json';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}\r\n`;
}

export function parseExportDataset(raw: string | null | undefined): ExportDataset {
  if (
    raw === 'leaderboard' ||
    raw === 'channels' ||
    raw === 'activity' ||
    raw === 'invites' ||
    raw === 'personal'
  ) {
    return raw;
  }
  return 'leaderboard';
}

export function parseExportFormat(raw: string | null | undefined): ExportFormat {
  return raw === 'json' ? 'json' : 'csv';
}

export async function buildExportResponse(options: {
  repo: StatsRepository;
  session: UserSession;
  guildId: string;
  dataset: ExportDataset;
  format: ExportFormat;
  range: TimeRange;
  sortBy?: LeaderboardSortBy;
  channelType?: 'all' | 'text' | 'voice';
  now?: Date;
  resolveMemberRoleIds?: MemberRolesResolver;
}): Promise<{ contentType: string; filename: string; body: string }> {
  const {
    repo,
    session,
    guildId,
    dataset,
    format,
    range,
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

  const guild = await repo.getGuildById(guildId);
  if (!guild) {
    throw new AccessError(404, 'This server is not tracked by CandyStats.');
  }

  if (dataset !== 'personal') {
    const access = await resolveGuildAccess({
      repo,
      session,
      sessionGuild,
      resolveMemberRoleIds,
    });
    if (!access.canViewServer) {
      throw new AccessError(403, 'Only server administrators can export server-wide datasets.');
    }
  }

  const filename = `candystats-${guildId}-${dataset}-${formatTimeRangeFilename(range)}.${format}`;

  if (dataset === 'leaderboard') {
    const result = await repo.getGuildLeaderboard(guildId, {
      sortBy,
      range,
      limit: 100,
      now,
    });

    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename,
        body: JSON.stringify({ guildName: guild.name, dataset, ...result }, null, 2),
      };
    }

    const csv = toCsv(
      [
        'rank',
        'user_id',
        'username',
        'global_name',
        'messages',
        'words',
        'attachments',
        'reactions',
        'voice_minutes',
        'active_days',
        'current_streak',
        'longest_streak',
      ],
      result.entries.map((e) => [
        e.rank,
        e.userId,
        e.username,
        e.globalName ?? '',
        e.messageCount,
        e.wordCount,
        e.attachmentCount,
        e.reactionCount,
        e.voiceMinutes,
        e.activeDays,
        e.currentStreak,
        e.longestStreak,
      ]),
    );
    return { contentType: 'text/csv; charset=utf-8', filename, body: csv };
  }

  if (dataset === 'channels') {
    const entries = await repo.getGuildChannelBreakdown(guildId, {
      range,
      type: channelType,
      limit: 100,
      now,
    });

    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename,
        body: JSON.stringify({ guildId, guildName: guild.name, dataset, range, entries }, null, 2),
      };
    }

    const csv = toCsv(
      [
        'channel_id',
        'name',
        'type',
        'deleted',
        'messages',
        'words',
        'attachments',
        'reactions',
        'voice_minutes',
        'share_percent',
      ],
      entries.map((c) => [
        c.channelId,
        c.name,
        c.type,
        c.deleted,
        c.messageCount,
        c.wordCount,
        c.attachmentCount,
        c.reactionCount,
        c.voiceMinutes,
        c.sharePercent,
      ]),
    );
    return { contentType: 'text/csv; charset=utf-8', filename, body: csv };
  }

  if (dataset === 'activity') {
    const series = await repo.getGuildActivitySeries(guildId, range, now);
    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename,
        body: JSON.stringify({ guildId, guildName: guild.name, dataset, range, series }, null, 2),
      };
    }

    const csv = toCsv(
      ['bucket', 'messages', 'words', 'attachments', 'reactions', 'voice_minutes'],
      series.map((p) => [
        p.bucket,
        p.messages,
        p.words,
        p.attachments,
        p.reactions,
        p.voiceMinutes,
      ]),
    );
    return { contentType: 'text/csv; charset=utf-8', filename, body: csv };
  }

  if (dataset === 'invites') {
    const summary = await repo.getGuildInviteSummary(guildId, range, now);
    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename,
        body: JSON.stringify({ guildName: guild.name, dataset, ...summary }, null, 2),
      };
    }

    const csv = toCsv(
      [
        'code',
        'inviter_id',
        'inviter_username',
        'channel_id',
        'channel_name',
        'joins_in_range',
        'total_uses',
        'max_uses',
        'temporary',
        'deleted',
        'last_used_at',
      ],
      summary.invites.map((i) => [
        i.code,
        i.inviterId ?? '',
        i.inviterUsername ?? '',
        i.channelId ?? '',
        i.channelName ?? '',
        i.joinsInRange,
        i.uses,
        i.maxUses,
        i.temporary,
        i.deleted,
        i.lastUsedAt ? new Date(i.lastUsedAt).toISOString() : '',
      ]),
    );
    return { contentType: 'text/csv; charset=utf-8', filename, body: csv };
  }

  // Personal dataset (allowed for both Member & Admin for their own userId)
  const [stats, series, topChannels] = await Promise.all([
    repo.getUserGuildStats(guildId, session.user.id, range, now),
    repo.getUserActivitySeries(guildId, session.user.id, range, now),
    repo.getUserTopChannels(guildId, session.user.id, range, 25, now),
  ]);

  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename,
      body: JSON.stringify(
        {
          guildId,
          guildName: guild.name,
          userId: session.user.id,
          dataset,
          range,
          stats,
          series,
          topChannels,
        },
        null,
        2,
      ),
    };
  }

  const csv = toCsv(
    ['bucket', 'messages', 'words', 'attachments', 'reactions', 'voice_minutes'],
    series.map((p) => [
      p.bucket,
      p.messages,
      p.words,
      p.attachments,
      p.reactions,
      p.voiceMinutes,
    ]),
  );
  return { contentType: 'text/csv; charset=utf-8', filename, body: csv };
}
