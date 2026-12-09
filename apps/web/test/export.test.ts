import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { buildExportResponse, escapeCsvCell, toCsv } from '@/lib/export';
import { AccessError } from '@/lib/rbac';
import type { UserSession } from '@/lib/session';

describe('Web CSV/JSON Export & RBAC', () => {
  let dbClient: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    repo = new StatsRepository(dbClient);

    await repo.upsertGuild({ id: 'g1', name: 'Export Guild', memberCount: 25 });
    await repo.upsertUser({ id: 'u1', username: 'vojta', globalName: 'Vojta' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 5,
      timestamp: now.getTime(),
    });
    await repo.recordInviteJoin({
      guildId: 'g1',
      userId: 'u1',
      inviteCode: 'candydev',
      inviterId: 'u1',
      channelId: 'c1',
      uses: 3,
      timestamp: now.getTime(),
    });
  });

  afterEach(() => {
    dbClient.close();
  });

  it('escapes CSV delimiters and neutralizes spreadsheet formula injection', () => {
    expect(escapeCsvCell('hello, world')).toBe('"hello, world"');
    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('+1+2')).toBe("'+1+2");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    const csv = toCsv(['name', 'count'], [['=evil', 42]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=evil,42");
  });

  it('allows Admins to export server datasets and restricts Members to personal dataset', async () => {
    const adminSession: UserSession = {
      user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
      guilds: [{ id: 'g1', name: 'Export Guild', icon: null, owner: true, permissions: '8', isAdmin: true }],
      isDemo: false,
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    const invitesCsv = await buildExportResponse({
      repo,
      session: adminSession,
      guildId: 'g1',
      dataset: 'invites',
      format: 'csv',
      range: '30d',
      now,
    });
    expect(invitesCsv.contentType).toContain('text/csv');
    expect(invitesCsv.body).toContain('candydev');

    const memberSession: UserSession = {
      user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
      guilds: [{ id: 'g1', name: 'Export Guild', icon: null, owner: false, permissions: '0', isAdmin: false }],
      isDemo: false,
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    await expect(
      buildExportResponse({
        repo,
        session: memberSession,
        guildId: 'g1',
        dataset: 'invites',
        format: 'csv',
        range: '30d',
        now,
      }),
    ).rejects.toMatchObject({ statusCode: 403 } satisfies Partial<AccessError>);

    const personalJson = await buildExportResponse({
      repo,
      session: memberSession,
      guildId: 'g1',
      dataset: 'personal',
      format: 'json',
      range: '7d',
      now,
    });
    expect(personalJson.contentType).toContain('application/json');
    expect(JSON.parse(personalJson.body).stats.messageCount).toBe(1);
  });
});
