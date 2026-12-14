import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { buildExportResponse } from '@/lib/export';
import {
  AccessError,
  loadChannelDetailPayload,
  loadDashboardPayload,
  loadGuildSettingsPayload,
  loadUserDetailPayload,
  saveGuildSettingsPayload,
} from '@/lib/rbac';
import type { UserSession } from '@/lib/session';

describe('Web Settings RBAC & Validation', () => {
  let dbClient: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');

  const session: UserSession = {
    user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
    guilds: [
      { id: 'g1', name: 'Admin Guild', icon: null, owner: true, permissions: '8', isAdmin: true },
      { id: 'g2', name: 'Member Guild', icon: null, owner: false, permissions: '0', isAdmin: false },
    ],
    isDemo: true,
    exp: Date.now() + 60_000,
  };

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    repo = new StatsRepository(dbClient);

    await repo.upsertGuild({ id: 'g1', name: 'Admin Guild', memberCount: 50, locale: 'en' });
    await repo.upsertGuild({ id: 'g2', name: 'Member Guild', memberCount: 30, locale: 'cs' });
    await repo.upsertChannel({ id: '300000000000000101', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertRole({ id: '400000000000000101', guildId: 'g1', name: 'Bots', managed: true });
  });

  afterEach(() => {
    dbClient.close();
  });

  it('allows admins to load and update settings including ignored channels and roles', async () => {
    const initial = await loadGuildSettingsPayload({ repo, session, guildId: 'g1' });
    expect(initial.channels).toHaveLength(1);
    expect(initial.roles).toHaveLength(1);
    expect(initial.settings.trackMessages).toBe(true);

    const updated = await saveGuildSettingsPayload({
      repo,
      session,
      guildId: 'g1',
      input: {
        locale: 'cs',
        trackMessages: false,
        trackReactions: false,
        ignoredChannelIds: ['300000000000000101'],
        ignoredRoleIds: ['400000000000000101'],
        adminRoleIds: ['400000000000000202'],
      },
      now: now.getTime(),
    });

    expect(updated.settings.locale).toBe('cs');
    expect(updated.settings.trackMessages).toBe(false);
    expect(updated.settings.trackReactions).toBe(false);
    expect(updated.settings.ignoredChannelIds).toEqual(['300000000000000101']);
    expect(updated.settings.ignoredRoleIds).toEqual(['400000000000000101']);
    expect(updated.settings.adminRoleIds).toEqual(['400000000000000202']);

    const dash = await loadDashboardPayload({ repo, session, guildId: 'g1', range: '7d', now });
    expect(dash.settingsPayload?.settings.locale).toBe('cs');
    expect(dash.settingsPayload?.settings.ignoredChannelIds).toEqual(['300000000000000101']);
    expect(dash.settingsPayload?.settings.adminRoleIds).toEqual(['400000000000000202']);
  });

  it('blocks non-admin members from loading or saving guild settings', async () => {
    const memberDash = await loadDashboardPayload({ repo, session, guildId: 'g2', range: '7d', now });
    expect(memberDash.role).toBe('member');
    expect(memberDash.settingsPayload).toBeNull();

    await expect(loadGuildSettingsPayload({ repo, session, guildId: 'g2' })).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(
      saveGuildSettingsPayload({ repo, session, guildId: 'g2', input: { trackMessages: false } }),
    ).rejects.toBeInstanceOf(AccessError);
  });

  it('rejects malformed settings payloads with HTTP 400 AccessError', async () => {
    await expect(
      saveGuildSettingsPayload({
        repo,
        session,
        guildId: 'g1',
        input: { ignoredChannelIds: ['not-a-snowflake'] },
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      saveGuildSettingsPayload({
        repo,
        session,
        guildId: 'g1',
        input: { locale: 'de' },
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      saveGuildSettingsPayload({
        repo,
        session,
        guildId: 'g1',
        input: { trackVoice: 'yes' },
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      saveGuildSettingsPayload({
        repo,
        session,
        guildId: 'g1',
        input: { adminRoleIds: ['bad-id'] },
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('grants server stats & exports to members holding a configured admin role without exposing settings', async () => {
    const delegatedRoleId = '400000000000000999';
    await repo.upsertUser({ id: 'u-member', username: 'helper', globalName: 'Helper' });
    await repo.upsertUser({ id: 'u-other', username: 'other', globalName: 'Other' });
    await repo.upsertChannel({ id: '300000000000000202', guildId: 'g2', name: 'chat', type: 0 });
    await repo.recordMessage({
      guildId: 'g2',
      userId: 'u-other',
      channelId: '300000000000000202',
      wordCount: 6,
      timestamp: now.getTime(),
    });

    const g2AdminSession: UserSession = {
      user: { id: 'u-owner', username: 'owner', globalName: 'Owner', avatar: null },
      guilds: [{ id: 'g2', name: 'Member Guild', icon: null, owner: true, permissions: '8', isAdmin: true }],
      isDemo: false,
      exp: Date.now() + 60_000,
    };
    await saveGuildSettingsPayload({
      repo,
      session: g2AdminSession,
      guildId: 'g2',
      input: { adminRoleIds: [delegatedRoleId] },
      now: now.getTime(),
    });

    const memberSession: UserSession = {
      user: { id: 'u-member', username: 'helper', globalName: 'Helper', avatar: null },
      guilds: [{ id: 'g2', name: 'Member Guild', icon: null, owner: false, permissions: '2048', isAdmin: false }],
      isDemo: false,
      exp: Date.now() + 60_000,
    };

    const withoutRole = async () => [];
    const withRole = async () => [delegatedRoleId];

    // Without matching role: stays member
    const plainDash = await loadDashboardPayload({
      repo,
      session: memberSession,
      guildId: 'g2',
      range: '7d',
      now,
      resolveMemberRoleIds: withoutRole,
    });
    expect(plainDash.role).toBe('member');
    expect(plainDash.server).toBeNull();
    expect(plainDash.settingsPayload).toBeNull();

    await expect(
      loadUserDetailPayload({
        repo,
        session: memberSession,
        guildId: 'g2',
        userId: 'u-other',
        range: '7d',
        now,
        resolveMemberRoleIds: withoutRole,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      buildExportResponse({
        repo,
        session: memberSession,
        guildId: 'g2',
        dataset: 'leaderboard',
        format: 'json',
        range: '7d',
        now,
        resolveMemberRoleIds: withoutRole,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // With configured admin role: full server stats & exports, but settings stay restricted
    const delegatedDash = await loadDashboardPayload({
      repo,
      session: memberSession,
      guildId: 'g2',
      range: '7d',
      now,
      resolveMemberRoleIds: withRole,
    });
    expect(delegatedDash.role).toBe('admin');
    expect(delegatedDash.server?.overview.totalMessages).toBe(1);
    expect(delegatedDash.settingsPayload).toBeNull();

    const delegatedUserDetail = await loadUserDetailPayload({
      repo,
      session: memberSession,
      guildId: 'g2',
      userId: 'u-other',
      range: '7d',
      now,
      resolveMemberRoleIds: withRole,
    });
    expect(delegatedUserDetail.role).toBe('admin');
    expect(delegatedUserDetail.userStats.messageCount).toBe(1);

    const delegatedChannelDetail = await loadChannelDetailPayload({
      repo,
      session: memberSession,
      guildId: 'g2',
      channelId: '300000000000000202',
      range: '7d',
      now,
      resolveMemberRoleIds: withRole,
    });
    expect(delegatedChannelDetail.role).toBe('admin');
    expect(delegatedChannelDetail.server?.details.totalMessages).toBe(1);

    const exported = await buildExportResponse({
      repo,
      session: memberSession,
      guildId: 'g2',
      dataset: 'leaderboard',
      format: 'json',
      range: '7d',
      now,
      resolveMemberRoleIds: withRole,
    });
    expect(exported.body).toContain('u-other');

    // Settings endpoints still reject delegated non-Discord-admin users
    await expect(
      loadGuildSettingsPayload({ repo, session: memberSession, guildId: 'g2' }),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      saveGuildSettingsPayload({
        repo,
        session: memberSession,
        guildId: 'g2',
        input: { adminRoleIds: [] },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
