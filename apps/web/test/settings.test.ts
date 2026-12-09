import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import {
  AccessError,
  loadDashboardPayload,
  loadGuildSettingsPayload,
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
      },
      now: now.getTime(),
    });

    expect(updated.settings.locale).toBe('cs');
    expect(updated.settings.trackMessages).toBe(false);
    expect(updated.settings.trackReactions).toBe(false);
    expect(updated.settings.ignoredChannelIds).toEqual(['300000000000000101']);
    expect(updated.settings.ignoredRoleIds).toEqual(['400000000000000101']);

    const dash = await loadDashboardPayload({ repo, session, guildId: 'g1', range: '7d', now });
    expect(dash.settingsPayload?.settings.locale).toBe('cs');
    expect(dash.settingsPayload?.settings.ignoredChannelIds).toEqual(['300000000000000101']);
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
  });
});
