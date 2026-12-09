import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import {
  blockGuildAsAdmin,
  disconnectGuildAsAdmin,
  loadBotAdminOverview,
  unblockGuildAsAdmin,
} from '@/lib/bot-admin';
import { normalizeGaMeasurementId } from '@/components/google-analytics';
import { loadDashboardPayload } from '@/lib/rbac';
import { isBotAdmin, type UserSession } from '@/lib/session';

describe('Bot Administrator Panel & Google Analytics Helper', () => {
  let dbClient: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');
  const origOwnerId = process.env.BOT_OWNER_ID;
  const origOwnerIds = process.env.BOT_OWNER_IDS;
  const origDiscordToken = process.env.DISCORD_TOKEN;

  const G1 = '100000000000000001';
  const G2 = '100000000000000002';

  const ownerSession: UserSession = {
    user: { id: '900000000000000001', username: 'owner', globalName: 'Bot Owner', avatar: null },
    guilds: [
      { id: G1, name: 'Guild One', icon: null, owner: true, permissions: '8', isAdmin: true },
    ],
    isDemo: false,
    exp: Date.now() + 60_000,
  };

  const guildAdminOnlySession: UserSession = {
    user: { id: '800000000000000002', username: 'mod', globalName: 'Guild Admin', avatar: null },
    guilds: [
      { id: G1, name: 'Guild One', icon: null, owner: true, permissions: '8', isAdmin: true },
    ],
    isDemo: false,
    exp: Date.now() + 60_000,
  };

  const demoAdminSession: UserSession = {
    user: { id: '200000000000000001', username: 'vojta', globalName: 'Vojta', avatar: null },
    guilds: [
      { id: G1, name: 'Guild One', icon: null, owner: true, permissions: '8', isAdmin: true },
    ],
    isDemo: true,
    exp: Date.now() + 60_000,
  };

  const demoMemberSession: UserSession = {
    user: { id: '200000000000000001', username: 'vojta', globalName: 'Vojta', avatar: null },
    guilds: [
      { id: G1, name: 'Guild One', icon: null, owner: false, permissions: '0', isAdmin: false },
    ],
    isDemo: true,
    exp: Date.now() + 60_000,
  };

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    repo = new StatsRepository(dbClient);

    await repo.upsertGuild({ id: G1, name: 'Guild One', memberCount: 80 });
    await repo.upsertGuild({ id: G2, name: 'Guild Two', memberCount: 40 });
    await repo.upsertUser({ id: 'u1', username: 'alice' });
    await repo.upsertChannel({ id: 'c1', guildId: G1, name: 'general', type: 0 });
    await repo.recordMessage({
      guildId: G1,
      userId: 'u1',
      channelId: 'c1',
      wordCount: 5,
      timestamp: now.getTime(),
    });
  });

  afterEach(() => {
    dbClient.close();
    if (origOwnerId === undefined) delete process.env.BOT_OWNER_ID;
    else process.env.BOT_OWNER_ID = origOwnerId;
    if (origOwnerIds === undefined) delete process.env.BOT_OWNER_IDS;
    else process.env.BOT_OWNER_IDS = origOwnerIds;
    if (origDiscordToken === undefined) delete process.env.DISCORD_TOKEN;
    else process.env.DISCORD_TOKEN = origDiscordToken;
  });

  it('authorizes strictly configured bot owners and demo admin only', () => {
    delete process.env.BOT_OWNER_ID;
    delete process.env.BOT_OWNER_IDS;

    expect(isBotAdmin(demoAdminSession)).toBe(true);
    expect(isBotAdmin(demoMemberSession)).toBe(false);
    expect(isBotAdmin(ownerSession)).toBe(false);
    expect(isBotAdmin(guildAdminOnlySession)).toBe(false);

    process.env.BOT_OWNER_ID = ownerSession.user.id;
    expect(isBotAdmin(ownerSession)).toBe(true);
    expect(isBotAdmin(guildAdminOnlySession)).toBe(false);
    expect(isBotAdmin(demoAdminSession)).toBe(false);
  });

  it('lists all guilds, disconnects guilds, manages blocklist, and blocks dashboard access', async () => {
    process.env.BOT_OWNER_ID = ownerSession.user.id;
    delete process.env.DISCORD_TOKEN;

    await expect(loadBotAdminOverview({ repo, session: guildAdminOnlySession })).rejects.toMatchObject({
      statusCode: 403,
    });

    const initial = await loadBotAdminOverview({ repo, session: ownerSession, now });
    expect(initial.guilds).toHaveLength(2);
    expect(initial.guilds.find((g) => g.id === G1)?.messages30d).toBe(1);

    await expect(
      blockGuildAsAdmin({ repo, session: ownerSession, guildId: 'bad-id' }),
    ).rejects.toMatchObject({ statusCode: 400 });

    // Queued leave when Discord REST call cannot leave
    const queued = await disconnectGuildAsAdmin({
      repo,
      session: ownerSession,
      guildId: G2,
      leaveFn: vi.fn(async () => ({ leftViaDiscord: false })),
      now: now.getTime(),
    });
    expect(queued.mode).toBe('queued');
    expect(queued.overview.guilds.find((g) => g.id === G2)?.leaveRequestedAt).not.toBeNull();

    // Direct Discord REST leave updates botPresent immediately
    const direct = await disconnectGuildAsAdmin({
      repo,
      session: ownerSession,
      guildId: G2,
      leaveFn: vi.fn(async () => ({ leftViaDiscord: true, status: 204 })),
      now: now.getTime(),
    });
    expect(direct.mode).toBe('discord');
    expect(direct.overview.guilds.find((g) => g.id === G2)?.botPresent).toBe(false);

    // Blocking a guild removes dashboard access with 403
    const blocked = await blockGuildAsAdmin({
      repo,
      session: ownerSession,
      guildId: G1,
      reason: 'Abuse',
      disconnectNow: true,
      leaveFn: vi.fn(async () => ({ leftViaDiscord: true, status: 204 })),
      now: now.getTime(),
    });
    expect(blocked.entry.reason).toBe('Abuse');
    expect(blocked.overview.blocklist).toHaveLength(1);

    await expect(
      loadDashboardPayload({ repo, session: ownerSession, guildId: G1, range: '30d', now }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Proactive unknown guild ID block
    await blockGuildAsAdmin({
      repo,
      session: ownerSession,
      guildId: '999999999999999999',
      reason: 'Proactive',
      disconnectNow: false,
      now: now.getTime(),
    });
    expect(await repo.isGuildBlocked('999999999999999999')).toBe(true);

    // Unblocking restores dashboard access
    const unblocked = await unblockGuildAsAdmin({ repo, session: ownerSession, guildId: G1 });
    expect(unblocked.removed).toBe(true);

    const dash = await loadDashboardPayload({
      repo,
      session: ownerSession,
      guildId: G1,
      range: '30d',
      now,
    });
    expect(dash.guild.id).toBe(G1);
  });

  it('validates Google Analytics 4 measurement IDs safely', () => {
    expect(normalizeGaMeasurementId(undefined)).toBeNull();
    expect(normalizeGaMeasurementId('   ')).toBeNull();
    expect(normalizeGaMeasurementId("G-123456';alert(1)//")).toBeNull();
    expect(normalizeGaMeasurementId('UA-12345-1')).toBeNull();
    expect(normalizeGaMeasurementId(' g-abc1234567 ')).toBe('G-ABC1234567');
  });
});
