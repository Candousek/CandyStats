import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { buildExportResponse } from '@/lib/export';
import {
  loadChannelDetailPayload,
  loadDashboardPayload,
  loadUserDetailPayload,
  parseRangeParam,
} from '@/lib/rbac';
import type { UserSession } from '@/lib/session';

describe('Custom Date Range Support', () => {
  let dbClient: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');

  const session: UserSession = {
    user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
    guilds: [
      { id: 'g1', name: 'Admin Guild', icon: null, owner: true, permissions: '8', isAdmin: true },
    ],
    isDemo: true,
    exp: Date.now() + 60_000,
  };

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    repo = new StatsRepository(dbClient);

    await repo.upsertGuild({ id: 'g1', name: 'Admin Guild', memberCount: 50 });
    await repo.upsertUser({ id: 'u1', username: 'vojta', globalName: 'Vojta' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });

    const prevTs = new Date('2026-11-20T12:00:00.000Z').getTime(); // prev 7d: 2026-11-18..2026-11-24
    const inCustomTs = new Date('2026-11-27T12:00:00.000Z').getTime(); // custom: 2026-11-25..2026-12-01
    const afterTs = new Date('2026-12-08T12:00:00.000Z').getTime(); // outside custom window

    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 5, timestamp: prevTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 5, timestamp: inCustomTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 5, timestamp: inCustomTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 9, timestamp: afterTs });
  });

  afterEach(() => {
    dbClient.close();
  });

  it('parses custom ranges from range or from/to query params and rejects invalid dates', () => {
    expect(parseRangeParam('custom:2026-11-25:2026-12-01')).toBe('custom:2026-11-25:2026-12-01');
    expect(parseRangeParam(null, '30d', '2026-11-25', '2026-12-01')).toBe(
      'custom:2026-11-25:2026-12-01',
    );
    expect(parseRangeParam('custom:2026-12-01:2026-11-25', '30d')).toBe('30d');
    expect(parseRangeParam('custom:2026-02-30:2026-03-05', '30d')).toBe('30d');
    expect(parseRangeParam(null, '30d', '2024-01-01', '2026-12-01')).toBe('30d');
  });

  it('loads dashboard, user, channel payloads and sanitized exports for a custom date range', async () => {
    const customRange = 'custom:2026-11-25:2026-12-01' as const;

    const dash = await loadDashboardPayload({ repo, session, guildId: 'g1', range: customRange, now });
    expect(dash.range).toBe(customRange);
    expect(dash.server?.overview.totalMessages).toBe(2);
    expect(dash.server?.deltas?.messages).toEqual({ current: 2, previous: 1, percent: 100 });
    expect(dash.server?.series).toHaveLength(7);
    expect(dash.server?.series[0]?.bucket).toBe('2026-11-25');
    expect(dash.server?.series[6]?.bucket).toBe('2026-12-01');
    expect(dash.personal.series).toHaveLength(7);

    const userDetail = await loadUserDetailPayload({
      repo,
      session,
      guildId: 'g1',
      userId: 'u1',
      range: customRange,
      now,
    });
    expect(userDetail.userStats.messageCount).toBe(2);
    expect(userDetail.series).toHaveLength(7);

    const channelDetail = await loadChannelDetailPayload({
      repo,
      session,
      guildId: 'g1',
      channelId: 'c1',
      range: customRange,
      now,
    });
    expect(channelDetail.server?.details.totalMessages).toBe(2);
    expect(channelDetail.server?.series).toHaveLength(7);

    const exported = await buildExportResponse({
      repo,
      session,
      guildId: 'g1',
      dataset: 'activity',
      format: 'csv',
      range: customRange,
      now,
    });
    expect(exported.filename).toBe('candystats-g1-activity-2026-11-25_to_2026-12-01.csv');
    expect(exported.filename).not.toContain(':');
    expect(exported.body).toContain('2026-11-25');
    expect(exported.body).toContain('2026-12-01');
    expect(exported.body).not.toContain('2026-12-08');
  });
});
