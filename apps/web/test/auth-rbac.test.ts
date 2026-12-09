import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import {
  getInitials,
  resolveGuildIconUrl,
  resolveUserAvatarUrl,
} from '@/lib/discord-assets';
import {
  AccessError,
  loadChannelDetailPayload,
  loadDashboardPayload,
  loadUserDetailPayload,
  parseSortByParam,
} from '@/lib/rbac';
import {
  type UserSession,
  hasAdminPermission,
  signSession,
  verifySession,
} from '@/lib/session';

describe('Web Auth & RBAC', () => {
  let dbClient: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    repo = new StatsRepository(dbClient);

    await repo.upsertGuild({ id: 'g1', name: 'Admin Guild', memberCount: 50 });
    await repo.upsertGuild({ id: 'g2', name: 'Member Guild', memberCount: 30 });
    await repo.upsertUser({ id: 'u1', username: 'vojta', globalName: 'Vojta' });
    await repo.upsertUser({ id: 'u2', username: 'klara', globalName: 'Klára' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertChannel({ id: 'c2', guildId: 'g2', name: 'chat', type: 0 });

    const ts = now.getTime();
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 5, timestamp: ts });
    await repo.recordMessage({ guildId: 'g1', userId: 'u2', channelId: 'c1', wordCount: 8, timestamp: ts });
    await repo.recordMessage({ guildId: 'g2', userId: 'u1', channelId: 'c2', wordCount: 4, timestamp: ts });
    await repo.recordMessage({ guildId: 'g2', userId: 'u2', channelId: 'c2', wordCount: 9, timestamp: ts });
  });

  afterEach(() => {
    dbClient.close();
  });

  it('signs, verifies, and rejects tampered or expired session tokens', () => {
    const secret = 'test-secret-with-enough-length-32chars';
    const token = signSession(
      {
        user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
        guilds: [{ id: 'g1', name: 'Admin Guild', icon: null, owner: true, permissions: '8', isAdmin: true }],
        isDemo: true,
      },
      secret,
      1000,
    );

    const verified = verifySession(token, secret, 1100);
    expect(verified?.user.id).toBe('u1');
    expect(verified?.guilds[0]?.isAdmin).toBe(true);

    // Tampered token fails
    const [payload, sig] = token.split('.');
    expect(verifySession(`${payload}.invalid-${sig}`, secret, 1100)).toBeNull();

    // Expired token fails
    expect(verifySession(token, secret, 1000 + 60 * 60 * 24 * 8)).toBeNull();
  });

  it('evaluates Discord admin & ManageGuild permission bits accurately', () => {
    expect(hasAdminPermission('0', true)).toBe(true);
    expect(hasAdminPermission('8', false)).toBe(true); // Administrator
    expect(hasAdminPermission('32', false)).toBe(true); // ManageGuild
    expect(hasAdminPermission('2048', false)).toBe(false); // SendMessages only
    expect(hasAdminPermission('invalid', false)).toBe(false);
  });

  it('enforces Admin vs Member data isolation and rejects unauthorized guilds', async () => {
    const session: UserSession = {
      user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
      guilds: [
        { id: 'g1', name: 'Admin Guild', icon: null, owner: true, permissions: '8', isAdmin: true },
        { id: 'g2', name: 'Member Guild', icon: null, owner: false, permissions: '2048', isAdmin: false },
        { id: 'g-untracked', name: 'Untracked', icon: null, owner: true, permissions: '8', isAdmin: true },
      ],
      isDemo: false,
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    const adminPayload = await loadDashboardPayload({
      repo,
      session,
      guildId: 'g1',
      range: '30d',
      now,
    });
    expect(adminPayload.role).toBe('admin');
    expect(adminPayload.server).not.toBeNull();
    expect(adminPayload.server?.overview.totalMessages).toBe(2);
    expect(adminPayload.personal.stats?.messageCount).toBe(1);

    const memberPayload = await loadDashboardPayload({
      repo,
      session,
      guildId: 'g2',
      range: '30d',
      now,
    });
    expect(memberPayload.role).toBe('member');
    expect(memberPayload.server).toBeNull();
    expect(memberPayload.personal.stats?.messageCount).toBe(1);

    await expect(
      loadDashboardPayload({ repo, session, guildId: 'g-other', now }),
    ).rejects.toMatchObject({ statusCode: 403 } satisfies Partial<AccessError>);

    await expect(
      loadDashboardPayload({ repo, session, guildId: 'g-untracked', now }),
    ).rejects.toMatchObject({ statusCode: 404 } satisfies Partial<AccessError>);
  });

  it('enforces RBAC on user detail and channel detail views', async () => {
    const session: UserSession = {
      user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
      guilds: [
        { id: 'g1', name: 'Admin Guild', icon: null, owner: true, permissions: '8', isAdmin: true },
        { id: 'g2', name: 'Member Guild', icon: null, owner: false, permissions: '2048', isAdmin: false },
      ],
      isDemo: false,
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    // Admin can view another user's profile on g1
    const adminUserView = await loadUserDetailPayload({
      repo,
      session,
      guildId: 'g1',
      userId: 'u2',
      range: '30d',
      now,
    });
    expect(adminUserView.userStats.userId).toBe('u2');
    expect(adminUserView.userStats.messageCount).toBe(1);

    // Member can view self on g2, but is blocked (403) from viewing another user
    const memberSelfView = await loadUserDetailPayload({
      repo,
      session,
      guildId: 'g2',
      userId: 'u1',
      range: '30d',
      now,
    });
    expect(memberSelfView.userStats.userId).toBe('u1');

    await expect(
      loadUserDetailPayload({ repo, session, guildId: 'g2', userId: 'u2', range: '30d', now }),
    ).rejects.toMatchObject({ statusCode: 403 } satisfies Partial<AccessError>);

    // Admin channel detail includes server totals + contributors; Member sees only personal stats
    const adminChannelView = await loadChannelDetailPayload({
      repo,
      session,
      guildId: 'g1',
      channelId: 'c1',
      range: '30d',
      now,
    });
    expect(adminChannelView.role).toBe('admin');
    expect(adminChannelView.server?.details.totalMessages).toBe(2);
    expect(adminChannelView.server?.topUsers.entries).toHaveLength(2);

    const memberChannelView = await loadChannelDetailPayload({
      repo,
      session,
      guildId: 'g2',
      channelId: 'c2',
      range: '30d',
      now,
    });
    expect(memberChannelView.role).toBe('member');
    expect(memberChannelView.server).toBeNull();
    expect(memberChannelView.personal.stats?.messageCount).toBe(1);

    await expect(
      loadChannelDetailPayload({ repo, session, guildId: 'g1', channelId: 'missing', now }),
    ).rejects.toMatchObject({ statusCode: 404 } satisfies Partial<AccessError>);
  });

  it('resolves Discord CDN and local icon/avatar URLs and initials', () => {
    expect(resolveGuildIconUrl('123', null)).toBeNull();
    expect(resolveGuildIconUrl('123', '/guild-icons/candy-dev.svg')).toBe(
      '/guild-icons/candy-dev.svg',
    );
    expect(resolveGuildIconUrl('123', 'abc999')).toBe(
      'https://cdn.discordapp.com/icons/123/abc999.webp?size=128',
    );
    expect(resolveGuildIconUrl('123', 'a_anim123')).toBe(
      'https://cdn.discordapp.com/icons/123/a_anim123.gif?size=128',
    );
    expect(resolveUserAvatarUrl('456', 'avhash')).toBe(
      'https://cdn.discordapp.com/avatars/456/avhash.webp?size=128',
    );
    expect(getInitials('Candy Dev Community')).toBe('CD');
    expect(getInitials('Vojta')).toBe('VO');
    expect(parseSortByParam('reactions')).toBe('reactions');
    expect(parseSortByParam('voice')).toBe('voice');
    expect(parseSortByParam('invalid')).toBe('messages');
  });
});
